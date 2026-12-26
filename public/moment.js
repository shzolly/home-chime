// What the display says at a given moment. No page access here, so the rules
// can be tested on their own.
const timeZone = 'America/New_York';
const clockFormat = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

const leaveNoticeMinutes = 25;
const leaveGraceMinutes = 3;
const startNoticeMinutes = 10;
const tipHours = 2.5;

/** Home time, whatever time zone the computer is set to. */
export function homeClock(instant) {
  const part = Object.fromEntries(clockFormat.formatToParts(instant).map(({ type, value }) => [type, value]));
  return { date: `${part.year}-${part.month}-${part.day}`, minutes: Number(part.hour) * 60 + Number(part.minute) + Number(part.second) / 60 };
}

/** Minutes of the day in "2026-12-24T07:19". */
export function minutesIn(value, fallback) {
  const match = /T(\d{2}):(\d{2})/.exec(value ?? '');
  return match ? Number(match[1]) * 60 + Number(match[2]) : fallback;
}

export function phaseAt(minutes) {
  if (minutes < 6 * 60 || minutes >= 21.5 * 60) return 'night';
  if (minutes < 9 * 60) return 'morning';
  return minutes < 17 * 60 ? 'day' : 'evening';
}

/** Which event needs everyone's attention right now, if any. */
export function departure(now, events = []) {
  const candidates = events
    .filter((event) => event.leaveAt && Date.parse(event.startsAt) > now)
    .map((event) => ({ event, minutes: (Date.parse(event.leaveAt) - now) / 60_000 }))
    .filter(({ minutes }) => minutes <= leaveNoticeMinutes && minutes > -leaveGraceMinutes);
  return candidates.sort((left, right) => left.minutes - right.minutes)[0];
}

function eventLine(event, time, more = 0) {
  return { kind: 'event', time, title: event.title, color: event.color, more: more ? `+${more} more` : '' };
}

/** The question of this hour, and the one of the hour before with its answer. */
export function quizFor(now, questions = []) {
  if (phaseAt(homeClock(now).minutes) === 'night') return {};
  const askedAt = (hoursAgo) => questions.find(({ startsAt }) => Math.floor((now - Date.parse(startsAt)) / 3_600_000) === hoursAgo);
  return { question: askedAt(0), solved: askedAt(1) };
}

/** The one line under the date, or undefined when there is nothing to say. */
export function lineFor(now, data = {}) {
  const { today = [], tomorrow = [], notice } = data;
  const phase = phaseAt(homeClock(now).minutes);
  const leaving = departure(now, today);
  if (leaving) {
    const minutes = Math.max(0, Math.ceil(leaving.minutes));
    return { kind: 'alert', title: minutes ? `Leave in ${minutes} min · ${leaving.event.title}` : `Time to go · ${leaving.event.title}`, tip: leaving.event.tip };
  }
  const upcoming = today.filter((event) => Date.parse(event.startsAt) > now);
  const [next] = upcoming;
  const wait = next ? (Date.parse(next.startsAt) - now) / 60_000 : Infinity;
  if (wait <= startNoticeMinutes) return { kind: 'alert', title: `${next.title} in ${Math.ceil(wait)} min`, tip: next.tip };
  if (phase === 'night') return undefined;

  if (next) return { ...eventLine(next, next.time, upcoming.length - 1), tip: (wait <= tipHours * 60 && next.tip) || notice };
  if (notice) return { kind: 'alert', title: notice };
  const running = today.find((event) => Date.parse(event.endsAt) > now);
  if (running) return eventLine(running, 'Now');
  if (phase === 'evening' && tomorrow.length) return eventLine(tomorrow[0], `Tomorrow ${tomorrow[0].time}`);
  return undefined;
}

export function dateLine(now, weather) {
  const morning = phaseAt(homeClock(now).minutes) === 'morning' && weather;
  const text = new Intl.DateTimeFormat('en-US', { timeZone, weekday: morning ? 'short' : 'long', month: morning ? 'short' : 'long', day: 'numeric' }).format(now);
  return morning ? `${text} · ${weather.temperature}°F ${weather.condition}` : text;
}
