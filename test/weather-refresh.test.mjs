import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';

const dataDirectory = await mkdtemp(join(tmpdir(), 'home-chime-weather-'));
process.env.HOME_CHIME_DATA_DIR = dataDirectory;
const { getWeather } = await import('../lib/weather.mjs');
after(() => rm(dataDirectory, { recursive: true, force: true }));

const payload = {
  current: { temperature_2m: 40, apparent_temperature: 35, relative_humidity_2m: 50, weather_code: 0, is_day: 1, wind_speed_10m: 5 },
  daily: { time: ['2026-12-24'], weather_code: [0], temperature_2m_max: [45], temperature_2m_min: [30], precipitation_probability_max: [0], wind_speed_10m_max: [8], uv_index_max: [2], sunrise: ['2026-12-24T07:19'], sunset: ['2026-12-24T16:36'] }
};

test('weather requests are shared, and an outage is retried once a minute', async () => {
  const start = Date.now();
  let calls = 0;
  let online = false;
  const fetcher = async () => {
    calls += 1;
    if (!online) throw new Error('offline');
    return new Response(JSON.stringify(payload));
  };
  await assert.rejects(getWeather({ fetcher, now: start }), /offline/);
  await assert.rejects(getWeather({ fetcher, now: start + 30_000 }), /offline/);
  assert.equal(calls, 1);

  online = true;
  const later = start + 61_000;
  const results = await Promise.all([getWeather({ fetcher, now: later }), getWeather({ fetcher, now: later })]);
  assert.deepEqual(results.map(({ temperature }) => temperature), [40, 40]);
  assert.equal(calls, 2);

  online = false;
  const stale = await getWeather({ fetcher, now: later + 20 * 60_000 });
  assert.equal(stale.stale, true);
  assert.equal(stale.temperature, 40);
});
