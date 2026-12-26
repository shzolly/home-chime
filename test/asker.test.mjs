import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createAsker, questionHour } from '../lib/asker.mjs';
import { QUESTIONS } from '../lib/questions.mjs';

const now = new Date('2026-12-24T17:20:00Z'); // 12:20 PM at home
const answerWith = (value) => new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] }));

async function inDirectory(run) {
  const dataDirectory = await mkdtemp(join(tmpdir(), 'home-chime-asker-'));
  try { await run(dataDirectory); } finally { await rm(dataDirectory, { recursive: true, force: true }); }
}

test('questions are asked on the hour from 7 AM to 8 PM', () => {
  const hour = (time) => questionHour(new Date(time));
  assert.equal(hour('2026-12-24T11:59:59Z'), undefined, '6:59 AM');
  assert.equal(hour('2026-12-24T12:00:00Z'), '2026-12-24T12:00:00.000Z', '7 AM');
  assert.equal(hour('2026-12-24T17:20:30Z'), '2026-12-24T17:00:00.000Z');
  assert.equal(hour('2026-12-25T01:59:59Z'), '2026-12-25T01:00:00.000Z', '8:59 PM');
  assert.equal(hour('2026-12-25T02:00:00Z'), undefined, '9 PM');
});

test('each question is written once, ahead of time, and survives a restart', () => inDirectory(async (dataDirectory) => {
  const requests = [];
  const fetcher = async (_url, options) => {
    requests.push(JSON.parse(JSON.parse(options.body).input));
    return answerWith({ question: `Which planet is number ${requests.length}?`, answer: 'Count from the Sun.' });
  };
  const options = { dataDirectory, apiKey: 'test-key', fetcher };
  const asker = createAsker(options);
  assert.deepEqual(asker.current(), []);
  await Promise.all([asker.refresh(now), asker.refresh(now)]);
  assert.deepEqual(asker.current(), [{ startsAt: '2026-12-24T17:00:00.000Z', question: 'Which planet is number 1?', answer: 'Count from the Sun.' }]);

  const restarted = createAsker(options);
  await restarted.refresh(now);
  assert.equal(requests.length, 1);
  await restarted.refresh(new Date('2026-12-24T17:56:00Z'));
  assert.deepEqual(restarted.current().map(({ startsAt }) => startsAt), ['2026-12-24T17:00:00.000Z', '2026-12-24T18:00:00.000Z']);
  assert.deepEqual(requests[1].recentLines, ['Which planet is number 1?']);
  assert.notEqual(requests[1].kind, requests[0].kind);

  await restarted.refresh(new Date('2026-12-25T03:00:00Z'));
  assert.equal(requests.length, 2, 'nothing is written at night');
}));

test('the built-in list steps in when the model fails, and does not repeat for days', () => inDirectory(async (dataDirectory) => {
  const error = console.error;
  console.error = () => {};
  try {
    const asker = createAsker({ dataDirectory, apiKey: 'test-key', fetcher: async () => answerWith({ question: 'A question without an answer?', answer: '' }) });
    const seen = [];
    for (let hour = 0; seen.length < 60; hour += 1) {
      const moment = new Date(now.getTime() + hour * 60 * 60_000);
      await asker.refresh(moment);
      const entry = asker.current().at(-1);
      if (entry.startsAt === questionHour(moment)) seen.push(entry.question);
    }
    assert.equal(new Set(seen).size, seen.length);
    assert.ok(seen.every((question) => QUESTIONS.some((entry) => entry.question === question)));
  } finally { console.error = error; }
}));

test('every built-in question fits the display', () => {
  assert.equal(new Set(QUESTIONS.map(({ question }) => question)).size, QUESTIONS.length);
  for (const { question, answer } of QUESTIONS) assert.ok(question.length <= 110 && answer.length <= 110, question);
});
