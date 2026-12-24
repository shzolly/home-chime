import assert from 'node:assert/strict';
import test from 'node:test';
import { CLOSEUP_SCENES } from '../lib/closeups.mjs';
import { directCloseup } from '../lib/director.mjs';

const now = new Date('2026-12-24T17:00:00.000Z');
const reply = (idea) => new Response(JSON.stringify({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(idea) }] }] }));
const builtIn = (idea) => CLOSEUP_SCENES.some((scene) => scene.subject === idea.subject);
const request = { now, apiKey: 'test-key', context: { weather: { condition: 'Snow', visual: 'snow', location: 'Secret Town' } }, recent: ['old gears'] };

test('uses the model idea and sends no location', async () => {
  let body;
  const idea = await directCloseup({ ...request, random: () => 0.1, fetcher: async (url, options) => { body = options.body; return reply({ subject: 'hoarfrost feathers on a steel cable.', surprise: 'a galaxy inside one ice crystal' }); } });
  assert.deepEqual(idea, { subject: 'hoarfrost feathers on a steel cable', surprise: 'a galaxy inside one ice crystal' });
  assert.match(body, /old gears/);
  assert.doesNotMatch(body, /Secret Town|Princeton/);
});

test('surprises stay occasional even when the model always offers one', async () => {
  const idea = await directCloseup({ ...request, random: () => 0.9, fetcher: async () => reply({ subject: 'hoarfrost feathers on a steel cable', surprise: 'a galaxy inside one ice crystal' }) });
  assert.equal(idea.surprise, undefined);
});

test('falls back to the built-in list when the model fails', async (context) => {
  context.mock.method(console, 'error', () => {});
  const failures = [async () => { throw new Error('offline'); }, async () => new Response('{}', { status: 429 }), async () => reply({ subject: '', surprise: null }), async () => new Response('{}')];
  for (const fetcher of failures) assert.ok(builtIn(await directCloseup({ ...request, fetcher })));
  assert.ok(builtIn(await directCloseup({ ...request, apiKey: undefined, fetcher: async () => assert.fail('must not call the model') })));
});
