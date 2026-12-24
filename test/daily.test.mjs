import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createDailyQuestion } from '../lib/daily.mjs';
import { QUESTIONS } from '../lib/questions.mjs';

const now = new Date('2026-12-24T17:00:00Z');
const answerWith = (value) => new Response(JSON.stringify({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }] }));

async function inDirectory(run) {
  const dataDirectory = await mkdtemp(join(tmpdir(), 'home-chime-daily-'));
  try { await run(dataDirectory); } finally { await rm(dataDirectory, { recursive: true, force: true }); }
}

test('one question is written a day and survives a restart', () => inDirectory(async (dataDirectory) => {
  const requests = [];
  const written = { question: 'Which planet spins on its side?', answer: 'Uranus, tilted by about 98 degrees.' };
  const fetcher = async (_url, options) => { requests.push(JSON.parse(options.body)); return answerWith(written); };
  const daily = createDailyQuestion({ dataDirectory, apiKey: 'test-key', fetcher });
  assert.equal(daily.current(now), undefined);
  await Promise.all([daily.refresh(now), daily.refresh(now)]);
  assert.deepEqual(daily.current(now), written);

  const restarted = createDailyQuestion({ dataDirectory, apiKey: 'test-key', fetcher });
  await restarted.refresh(now);
  assert.deepEqual(restarted.current(now), written);
  assert.equal(requests.length, 1);

  const tomorrow = new Date(now.getTime() + 24 * 60 * 60_000);
  assert.equal(restarted.current(tomorrow), undefined);
  await restarted.refresh(tomorrow);
  assert.match(JSON.stringify(requests[1]), /spins on its side/, 'recent questions are sent so they are not repeated');
}));

test('the built-in list steps in without a key or when the model fails', () => inDirectory(async (dataDirectory) => {
  const error = console.error;
  console.error = () => {};
  try {
    const daily = createDailyQuestion({ dataDirectory, apiKey: 'test-key', fetcher: async () => new Response('{}', { status: 500 }) });
    await daily.refresh(now);
    assert.ok(QUESTIONS.some(({ question }) => question === daily.current(now).question));
  } finally { console.error = error; }
}));

test('every built-in question fits the display', () => {
  assert.equal(new Set(QUESTIONS.map(({ question }) => question)).size, QUESTIONS.length);
  for (const { question, answer } of QUESTIONS) assert.ok(question.length <= 110 && answer.length <= 130, question);
});
