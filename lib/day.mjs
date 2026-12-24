import { expandRecurringEvents, toDashboardEvents } from './events.mjs';
import { localClock, nextLocalDate } from './solar.mjs';
import { eventTip } from './tips.mjs';

const isAway = (event) => String(event.location ?? 'Home').trim().toLowerCase() !== 'home';

/**
 * Everything on today's and tomorrow's calendar, including what is already
 * over, so the dashboard can draw the whole day and knows a free day from a
 * finished one. Events with a known drive also say when to leave.
 */
export function planDays(events, { now = new Date(), bufferMinutes = 5, hourly = [] } = {}) {
  const { date: today, minutes } = localClock(now);
  const tomorrow = nextLocalDate(today);
  const startOfDay = new Date(now.getTime() - minutes * 60_000 - (now.getTime() % 60_000));
  const days = { today: [], tomorrow: [] };
  for (const event of expandRecurringEvents(events, { now: startOfDay })) {
    const { date } = localClock(new Date(event.startsAt));
    // An event that began yesterday and is still running belongs to today.
    const day = date === tomorrow ? 'tomorrow' : date === today || (date < today && Date.parse(event.endsAt ?? 0) > now.getTime()) ? 'today' : undefined;
    if (!day) continue;
    const [view] = toDashboardEvents([event], { now: startOfDay });
    if (!view) continue;
    const drive = event.latestDriveMinutes ?? event.initialDriveMinutes;
    const leaveAt = isAway(event) && Number.isFinite(drive) ? new Date(Date.parse(event.startsAt) - (drive + bufferMinutes) * 60_000).toISOString() : undefined;
    days[day].push({
      id: view.id, title: view.title, color: view.color, time: view.time, startsAt: view.startsAt, endsAt: view.endsAt,
      leaveAt, tip: isAway(event) ? eventTip(view.startsAt, hourly) : undefined
    });
  }
  for (const list of Object.values(days)) list.sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt));
  return days;
}
