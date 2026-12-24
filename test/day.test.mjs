import assert from 'node:assert/strict';
import test from 'node:test';
import { planDays } from '../lib/day.mjs';
import { eventTip, precipitationNotice } from '../lib/tips.mjs';

const now = new Date('2026-12-24T17:00:00Z'); // noon at home
const add = (id, startsAt, endsAt, extra = {}) => ({ id, title: `Event ${id}`, startsAt, endsAt, location: 'Home', recurrence: 'none', ...extra });
const hour = (time, extra = {}) => ({ time, temperature: 60, precipitation: 0, wind: 5, visual: 'sun', ...extra });

test('today keeps finished events, and tomorrow is separate', () => {
  const days = planDays([
    add(1, '2026-12-24T13:00:00Z', '2026-12-24T14:00:00Z'),
    add(2, '2026-12-25T04:30:00Z', '2026-12-25T06:00:00Z'), // 11:30 PM tonight
    add(3, '2026-12-25T15:00:00Z', '2026-12-25T16:00:00Z'),
    add(4, '2026-12-26T15:00:00Z', '2026-12-26T16:00:00Z'),
    add(5, '2026-12-17T20:00:00Z', '2026-12-17T21:00:00Z', { recurrence: 'weekly' }),
    add(6, '2026-12-24T03:00:00Z', '2026-12-24T06:30:00Z') // over since 1:30 AM
  ], { now });
  assert.deepEqual(days.today.map(({ id }) => id), [1, 5, 2]);
  assert.deepEqual(days.tomorrow.map(({ id }) => id), [3]);
});

test('only an event with a known drive says when to leave', () => {
  const start = ['2026-12-24T21:00:00Z', '2026-12-24T22:00:00Z'];
  const { today } = planDays([
    add(1, ...start, { location: 'Field', initialDriveMinutes: 30, latestDriveMinutes: 20 }),
    add(2, ...start, { location: 'Field' }),
    add(3, ...start)
  ], { now, bufferMinutes: 5, hourly: [hour('2026-12-24T16:00', { temperature: 36 })] });
  assert.deepEqual(today.map(({ leaveAt }) => leaveAt), ['2026-12-24T20:35:00.000Z', undefined, undefined]);
  assert.deepEqual(today.map(({ tip }) => tip), ['36°F by then · Bring gloves', '36°F by then · Bring gloves', undefined]);
});

test('tips follow the forecast for the hour of the event', () => {
  const tip = (extra) => eventTip('2026-12-24T21:30:00Z', [hour('2026-12-24T16:00', extra)]);
  assert.equal(tip({}), undefined);
  assert.equal(tip({ visual: 'rain', precipitation: 20 }), undefined);
  assert.match(tip({ visual: 'rain', precipitation: 80 }), /rain jacket/);
  assert.match(tip({ visual: 'snow', precipitation: 80, temperature: 30 }), /30°F · Wear boots/);
  assert.match(tip({ temperature: 91 }), /extra water/);
  assert.equal(eventTip('2026-12-24T21:30:00Z', []), undefined);
});

test('rain that starts within three hours is announced while it is dry', () => {
  const hourly = [hour('2026-12-24T14:00', { visual: 'rain', precipitation: 80 })];
  assert.equal(precipitationNotice({ visual: 'cloud', hourly }, now), 'Rain at 2 PM · Take an umbrella');
  assert.equal(precipitationNotice({ visual: 'rain', hourly }, now), undefined);
  assert.equal(precipitationNotice({ visual: 'cloud', hourly }, new Date('2026-12-24T15:00:00Z')), undefined);
  assert.equal(precipitationNotice(null, now), undefined);
});
