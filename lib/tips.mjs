import { formatSolarTime, localClock } from './solar.mjs';

// These tips are plain rules over the hourly forecast, worked out on the Pi, so
// no text model needs to see the calendar.
const wet = new Set(['rain', 'storm', 'snow']);
const likely = (hour) => hour.precipitation === undefined || hour.precipitation >= 50;

function hourFor(instant, hourly) {
  const { date, minutes } = localClock(new Date(instant));
  const key = `${date}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:00`;
  return hourly.find((hour) => hour.time === key);
}

/** One short line about dressing for an event away from home, or undefined. */
export function eventTip(startsAt, hourly = []) {
  const hour = hourFor(startsAt, hourly);
  if (!hour) return undefined;
  if (hour.visual === 'storm' && likely(hour)) return 'Thunderstorms by then · Check if it is still on';
  if (hour.visual === 'snow' && likely(hour)) return `Snow, ${hour.temperature}°F · Wear boots and gloves`;
  if (hour.visual === 'rain' && likely(hour)) return 'Rain by then · Take a rain jacket';
  if (hour.temperature <= 40) return `${hour.temperature}°F by then · Bring gloves`;
  if (hour.temperature <= 52) return `${hour.temperature}°F by then · Take a warm jacket`;
  if (hour.temperature >= 88) return `${hour.temperature}°F by then · Bring extra water`;
  if (hour.wind >= 25) return 'Windy by then · Take a windbreaker';
  return undefined;
}

/** Rain or snow that starts within three hours while it is still dry. */
export function precipitationNotice(weather, now = new Date()) {
  if (!weather || wet.has(weather.visual)) return undefined;
  const local = localClock(now);
  const start = local.minutes / 60;
  for (const hour of weather.hourly ?? []) {
    if (!hour.time.startsWith(local.date)) continue;
    const at = Number(hour.time.slice(11, 13));
    if (at <= start || at > start + 3 || !wet.has(hour.visual) || hour.precipitation < 60) continue;
    const when = formatSolarTime(at * 60).replace(':00', '');
    return hour.visual === 'snow' ? `Snow at ${when} · Dress warmly` : `Rain at ${when} · Take an umbrella`;
  }
  return undefined;
}
