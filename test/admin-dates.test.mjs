import assert from 'node:assert/strict';
import test from 'node:test';
import { dateValue, dayLabel, defaultTimes, nextOccurrence, readTimes, shiftEnd, timeValue } from '../public/admin-dates.js';

test('a new event starts at the next full hour, also across midnight', () => {
  const { startsAt, endsAt } = defaultTimes(new Date(2026, 11, 31, 23, 8));
  assert.equal(`${dateValue(startsAt)} ${timeValue(startsAt)}`, '2027-01-01 00:00');
  assert.equal(timeValue(endsAt), '01:00');
});

test('an end before the start is on the next day', () => {
  const { startsAt, endsAt } = readTimes('2026-12-31', '21:00', '00:30');
  assert.equal(dateValue(startsAt), '2026-12-31');
  assert.equal(`${dateValue(endsAt)} ${timeValue(endsAt)}`, '2027-01-01 00:30');
  assert.throws(() => readTimes('2026-12-31', '21:00', '21:00'), /differ/);
  assert.throws(() => readTimes('', '21:00', '22:00'), /Choose a date/);
});

test('changing the start keeps the length', () => {
  assert.equal(shiftEnd('16:00', '17:30', '16:45'), '18:15');
  assert.equal(shiftEnd('16:00', '23:30', '17:00'), '00:30');
  assert.equal(shiftEnd('23:30', '16:00', '00:30'), '17:00');
});

test('a weekly event shows its next date at the same local time', () => {
  const event = { startsAt: new Date(2026, 1, 3, 16).toISOString(), endsAt: new Date(2026, 1, 3, 17).toISOString(), recurrence: 'weekly' };
  const { startsAt, endsAt, past } = nextOccurrence(event, new Date(2026, 11, 25, 9));
  assert.equal(`${dateValue(startsAt)} ${timeValue(startsAt)}–${timeValue(endsAt)}`, '2026-12-29 16:00–17:00');
  assert.equal(past, false);
  assert.equal(nextOccurrence({ ...event, recurrenceUntil: '2026-03-01' }, new Date(2026, 11, 25, 9)).past, true);
});

test('a finished event is past and one in progress is not', () => {
  const event = { startsAt: new Date(2026, 11, 25, 9).toISOString(), endsAt: new Date(2026, 11, 25, 10).toISOString(), recurrence: 'none' };
  assert.equal(nextOccurrence(event, new Date(2026, 11, 25, 9, 30)).past, false);
  assert.equal(nextOccurrence(event, new Date(2026, 11, 25, 11)).past, true);
});

test('days are named relative to today', () => {
  const now = new Date(2026, 11, 30, 20);
  assert.equal(dayLabel(new Date(2026, 11, 30, 21), now), 'Today');
  assert.equal(dayLabel(new Date(2026, 11, 31, 8), now), 'Tomorrow');
  assert.equal(dayLabel(new Date(2027, 0, 1, 8), now), 'Fri, Jan 1, 2027');
});
