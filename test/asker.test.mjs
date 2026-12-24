import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createAsker, questionStart } from '../lib/asker.mjs';
import { QUESTIONS } from '../lib/questions.mjs';

const now = new Date('2026-12-24T17:20:00Z'); // 12:20 PM at home
const answerWith = (value) => new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] }));

async function inDirectory(run) {
  const dataDirectory = await mkdtemp(join(tmpdir(), 'home-chime-asker-'));
  try { await run(dataDirectory); } finally { await rm(dataDirectory, { recursive: true, force: true }); }
}

test('a question lasts two hours, and the last one stays overnight', () => {
  const start = (time) => questionStart(new Date(time));
  assert.equal(start('2026-12-24T17:20:30Z'), '2026-12-24T17:00:00.000Z');
  assert.equal(start('2026-12-24T18:59:59Z'), '2026-12-24T17:00:00.000Z');
  assert.equal(start('2026-12-24T19:00:00Z'), '2026-12-24T19:00:00.000Z');
  assert.equal(start('2026-12-25T01:00:00Z'), '2026-12-25T01:00:00.000Z', '8 PM');
  assert.equal(start('2026-12-25T10:59:00Z'), '2026-12-25T01:00:00.000Z', '5:59 AM');
  assert.equal(start('2026-12-25T11:00:00Z'), '2026-12-25T11:00:00.000Z', '6 AM');
});

test('each question is written once, ahead of time, and survives a restart', () => inDirectory(async (dataDirectory) => {
  const requests = [];
  const fetcher = async (_url, options) => {
    requests.push(JSON.parse(JSON.parse(options.body).input));
    return answerWith({ question: `Which planet is number ${requests.length}?`, answer: requests.length === 2 ? null : 'Count from the Sun.' });
  };
  const options = { dataDirectory, apiKey: 'test-key', fetcher };
  const asker = createAsker(options);
  assert.equal(asker.current(now), undefined);
  await Promise.all([asker.refresh(now), asker.refresh(now)]);
  assert.deepEqual(asker.current(now), { startsAt: '2026-12-24T17:00:00.000Z', question: 'Which planet is number 1?', answer: 'Count from the Sun.' });

  const restarted = createAsker(options);
  await restarted.refresh(now);
  assert.equal(restarted.current(now).question, 'Which planet is number 1?');
  assert.equal(requests.length, 1);

  const early = new Date('2026-12-24T18:56:00Z');
  const next = new Date('2026-12-24T19:00:00Z');
  await restarted.refresh(early);
  assert.equal(restarted.current(early).question, 'Which planet is number 1?');
  assert.equal(restarted.current(next).question, 'Which planet is number 2?');
  assert.equal(restarted.current(next).answer, undefined, 'some lines have no answer');
  assert.deepEqual(requests[1].recentLines, ['Which planet is number 1?']);
  assert.notEqual(requests[1].kind, requests[0].kind);
}));

test('the built-in list steps in when the model fails, without repeating itself', () => inDirectory(async (dataDirectory) => {
  const error = console.error;
  console.error = () => {};
  try {
    const asker = createAsker({ dataDirectory, apiKey: 'test-key', fetcher: async () => new Response('{}', { status: 500 }) });
    const seen = new Set();
    for (let step = 0; step < 30; step += 1) {
      const moment = new Date(now.getTime() + step * 2 * 60 * 60_000);
      await asker.refresh(moment);
      const { question } = asker.current(moment);
      assert.ok(QUESTIONS.some((entry) => entry.question === question));
      seen.add(question);
    }
    assert.ok(seen.size > 18, 'eight a day, none twice');
  } finally { console.error = error; }
}));

test('every built-in question fits the display', () => {
  assert.equal(new Set(QUESTIONS.map(({ question }) => question)).size, QUESTIONS.length);
  for (const { question, answer = '' } of QUESTIONS) assert.ok(question.length <= 110 && answer.length <= 130, question);
});
