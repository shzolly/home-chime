// Dates for the admin forms and list, in the time zone of the browser.

const pad = (value) => String(value).padStart(2, '0');
const hour = 60 * 60_000;

export const dateValue = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const timeValue = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** A new event starts at the next full hour and lasts one hour. */
export function defaultTimes(now = new Date()) {
  const startsAt = new Date(now);
  startsAt.setHours(startsAt.getHours() + 1, 0, 0, 0);
  return { startsAt, endsAt: new Date(startsAt.getTime() + hour) };
}

/** The dates behind the form fields. An end before the start is on the next day. */
export function readTimes(date, start, end) {
  const startsAt = new Date(`${date}T${start}`);
  const endsAt = new Date(`${date}T${end}`);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) throw new Error('Choose a date, a start time and an end time.');
  if (start === end) throw new Error('The end time must differ from the start time.');
  if (end < start) endsAt.setDate(endsAt.getDate() + 1);
  return { startsAt, endsAt };
}

/** Moves the end time along when the start time changes, keeping the length. */
export function shiftEnd(previousStart, nextStart, end) {
  const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const moved = (minutes(end) + minutes(nextStart) - minutes(previousStart) + 2880) % 1440;
  return `${pad(Math.floor(moved / 60))}:${pad(moved % 60)}`;
}

/** When an event happens next, or last happened if it is over. */
export function nextOccurrence(event, now = new Date()) {
  const startsAt = new Date(event.startsAt);
  const length = event.endsAt ? new Date(event.endsAt) - startsAt : hour;
  const endsAt = () => new Date(startsAt.getTime() + length);
  if (event.recurrence === 'weekly') {
    const last = event.recurrenceUntil ? new Date(`${event.recurrenceUntil}T23:59:59.999Z`) : undefined;
    while (endsAt() < now) {
      const next = new Date(startsAt);
      next.setDate(next.getDate() + 7);
      if (last && next > last) break;
      startsAt.setTime(next.getTime());
    }
  }
  return { startsAt, endsAt: endsAt(), past: endsAt() < now };
}

/** "Today", "Tomorrow", "Wed, Dec 30", with the year when it is another one. */
export function dayLabel(date, now = new Date()) {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (dateValue(date) === dateValue(now)) return 'Today';
  if (dateValue(date) === dateValue(tomorrow)) return 'Tomorrow';
  const year = date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' };
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...year }).format(date);
}
