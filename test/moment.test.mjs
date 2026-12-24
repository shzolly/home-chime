import assert from 'node:assert/strict';
import test from 'node:test';
import { dateLine, departure, homeClock, lineFor, minutesIn, phaseAt } from '../public/moment.js';

const at = (time, day = '2026-12-24') => Date.parse(`${day}T${time}:00-05:00`);
const event = (title, start, end, extra = {}) => ({ title, color: '#4f7cac', time: start, startsAt: new Date(at(start)).toISOString(), endsAt: new Date(at(end)).toISOString(), ...extra });
const practice = event('Practice', '16:00', '17:00', { leaveAt: new Date(at('15:35')).toISOString(), tip: '36°F by then · Bring gloves' });
const piano = event('Piano', '18:00', '19:00');
const question = { question: 'Why is the sky blue?', answer: 'Air scatters blue light most.', startsAt: new Date(at('10:00')).toISOString() };

test('the display follows home time, not the computer', () => {
  assert.deepEqual(homeClock(at('07:30')), { date: '2026-12-24', minutes: 450 });
  assert.equal(minutesIn('2026-12-24T07:19'), 439);
  assert.equal(minutesIn(undefined, 420), 420);
  assert.deepEqual([5, 6, 9, 17, 21, 21.5].map((hour) => phaseAt(hour * 60)), ['night', 'morning', 'day', 'evening', 'evening', 'night']);
});

test('the next event is shown with how many follow, and its tip when it is near', () => {
  const today = [practice, piano];
  const early = lineFor(at('08:00'), { today });
  assert.deepEqual([early.kind, early.time, early.title, early.more, early.tip], ['event', '16:00', 'Practice', '+1 more', undefined]);
  assert.equal(lineFor(at('14:00'), { today }).tip, practice.tip);
  assert.equal(lineFor(at('17:10'), { today }).title, 'Piano');
  assert.equal(lineFor(at('17:10'), { today }).more, '');
});

test('leaving counts down, and gives way once the family has left', () => {
  const data = { today: [practice, piano] };
  assert.equal(departure(at('15:09'), data.today), undefined);
  assert.equal(lineFor(at('15:15'), data).title, 'Leave in 20 min · Practice');
  assert.equal(lineFor(at('15:35'), data).title, 'Time to go · Practice');
  assert.equal(lineFor(at('15:39'), data).kind, 'event');
  assert.equal(lineFor(at('16:05'), data).title, 'Piano');
});

test('events at home are announced ten minutes ahead, even at night', () => {
  assert.equal(lineFor(at('17:52'), { today: [piano] }).title, 'Piano in 8 min');
  const late = event('Eclipse', '23:00', '23:30');
  assert.equal(lineFor(at('22:55'), { today: [late] }).title, 'Eclipse in 5 min');
  assert.equal(lineFor(at('22:00'), { today: [late], question, notice: 'Snow at 11 PM' }), undefined);
});

test('a free day asks a question and answers it an hour later', () => {
  assert.deepEqual(lineFor(at('10:00'), { today: [], question }), { kind: 'quiz', title: question.question });
  assert.equal(lineFor(at('10:59'), { today: [], question }).title, question.question);
  assert.deepEqual(lineFor(at('11:00'), { today: [], question }), { kind: 'quiz', title: question.answer, tip: question.question });
  assert.equal(lineFor(at('11:30'), { today: [], question: { ...question, answer: undefined } }).title, question.question);
  assert.equal(lineFor(at('10:00'), { today: [], question, notice: 'Rain at 1 PM · Take an umbrella' }).kind, 'alert');
});

test('after the last event the evening looks ahead to tomorrow', () => {
  const tomorrow = [{ ...piano, time: '9:00 AM' }];
  assert.equal(lineFor(at('18:30'), { today: [piano], tomorrow }).time, 'Now');
  assert.equal(lineFor(at('19:30'), { today: [piano], tomorrow, question }).time, 'Tomorrow 9:00 AM');
  assert.equal(lineFor(at('19:30'), {}), undefined);
});

test('the date carries the weather only in the morning', () => {
  const weather = { temperature: 31, condition: 'Snow' };
  assert.equal(dateLine(at('07:00'), weather), 'Thu, Dec 24 · 31°F Snow');
  assert.equal(dateLine(at('07:00'), null), 'Thursday, December 24');
  assert.equal(dateLine(at('12:00'), weather), 'Thursday, December 24');
});
