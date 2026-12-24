import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { CLOSEUP_SCENES, pickCloseup, seasonFor } from '../lib/closeups.mjs';
import { backgroundScheduleSlot, createBackgroundService, scenePrompt, slotPhase } from '../lib/background.mjs';

test('asks for a drawn close-up that leaves a calm centre for white text', () => {
  const scene = { subject: 'a scarlet maple leaf', surprise: 'a tiny fossil' };
  const prompt = scenePrompt(new Date('2026-10-29T16:00:00.000Z'), { weather: { condition: 'Cloudy' } }, scene);
  assert.match(prompt, /drawn close-up illustration/);
  assert.match(prompt, /Subject: a scarlet maple leaf\./);
  assert.match(prompt, /Hidden surprise: a tiny fossil\./);
  assert.match(prompt, /whole centre of the image is calm and empty/);
  assert.match(prompt, /slight cartoon charm.*Never a photograph, photorealistic/);
  assert.match(prompt, /No wide view, landscape, horizon/);
  assert.match(prompt, /Current conditions: Cloudy\./);
  assert.match(prompt, /Date and seasonal setting: Thursday, October 29, 2026 — mid-autumn in Princeton Junction, New Jersey\./);
  assert.doesNotMatch(scenePrompt(new Date(), {}, { subject: 'moss' }), /Hidden surprise/);
});

test('random subjects always suit the season, half of the day and weather', () => {
  for (const month of ['01', '04', '07', '10']) for (const phase of ['day', 'night']) for (const visual of ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog']) {
    const now = new Date(`2026-${month}-15T17:00:00.000Z`);
    for (let step = 0; step < 20; step += 1) {
      const { subject } = pickCloseup({ now, phase, visual, random: () => step / 20 });
      const scene = CLOSEUP_SCENES.find((entry) => entry.subject === subject);
      assert.ok(!scene.seasons || scene.seasons.includes(seasonFor(now)), subject);
      assert.ok(!scene.phase || scene.phase === phase, subject);
      if (['rain', 'storm', 'snow', 'fog'].includes(visual)) assert.ok(scene.weather?.includes(visual), subject);
      else assert.equal(scene.weather, undefined, subject);
    }
  }
});

test('subjects vary and surprises stay occasional', () => {
  const now = new Date('2026-12-24T17:00:00.000Z');
  let recent = [];
  let surprises = 0;
  for (let index = 0; index < 400; index += 1) {
    const { subject, surprise } = pickCloseup({ now, visual: 'fog', recent });
    assert.notEqual(subject, recent.at(-1));
    recent = [...recent, subject].slice(-12);
    if (surprise) surprises += 1;
  }
  assert.ok(surprises > 50 && surprises < 160, `${surprises} surprises in 400 pictures`);
});

test('generates once per scheduled background slot', async () => {
  const dataDirectory = join(process.cwd(), 'data');
  await mkdir(dataDirectory, { recursive: true });
  const directory = await mkdtemp(join(dataDirectory, 'test-background-'));
  let calls = 0;
  const prompts = [];
  const service = createBackgroundService({
    dataDirectory: directory,
    apiKey: 'test-key',
    direct: async ({ now, phase, recent }) => pickCloseup({ now, phase, recent }),
    fetcher: async (url, options) => {
      calls += 1;
      prompts.push(JSON.parse(options.body).prompt);
      return new Response(JSON.stringify({ data: [{ b64_json: Buffer.from('webp-image').toString('base64') }] }), { status: 200 });
    }
  });
  try {
  const first = await service.get({ now: new Date('2026-10-27T12:00:00.000Z'), slot: '2026-10-27-sunrise' });
  const second = await service.get({ now: new Date('2026-10-27T12:30:00.000Z'), slot: '2026-10-27-sunrise' });
  await service.get({ now: new Date('2026-10-27T23:00:00.000Z'), slot: '2026-10-27-sunset' });
    assert.equal(first.image.toString(), 'webp-image');
    assert.equal(second.image.toString(), 'webp-image');
    assert.equal(calls, 2);
    const subjects = prompts.map((prompt) => prompt.match(/Subject: ([^.]+)\./)[1]);
    assert.notEqual(subjects[0], subjects[1]);
    assert.match(prompts[0], /gentle daylight/);
    assert.match(prompts[1], /evening, with a warm glow/);
    assert.equal((await service.status()).generatedAt, '2026-10-27T23:00:00.000Z');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('uses the current day’s sunrise and sunset as background slots', () => {
  const solar = { sunrise: '2026-10-27T07:28', sunset: '2026-10-27T18:07' };
  assert.equal(backgroundScheduleSlot(new Date('2026-10-27T10:00:00.000Z'), solar), '2026-10-26-sunset');
  assert.equal(backgroundScheduleSlot(new Date('2026-10-27T12:30:00.000Z'), solar), '2026-10-27-sunrise');
  assert.equal(backgroundScheduleSlot(new Date('2026-10-27T23:00:00.000Z'), solar), '2026-10-27-sunset');
});

test('an evening slot stays an evening picture after midnight', () => {
  assert.equal(slotPhase('2026-10-27-sunset'), 'night');
  assert.equal(slotPhase('2026-10-27-sunrise'), 'day');
});
