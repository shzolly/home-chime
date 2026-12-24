const alertWindowMilliseconds = 10 * 60_000;

export function selectDueReminders(events, { now = new Date() } = {}) {
  const currentTime = now.getTime();
  return events.filter((event) => {
    const startsAt = new Date(event.startsAt).getTime();
    const reminderAt = startsAt - event.reminderMinutes * 60_000;
    return currentTime >= reminderAt && currentTime < reminderAt + alertWindowMilliseconds;
  });
}

export function reminderKey(event) {
  return `${event.id}:${event.startsAt}`;
}

export function reminderSpeech(event, { now = new Date() } = {}) {
  const minutes = Math.round((new Date(event.startsAt).getTime() - now.getTime()) / 60_000);
  const location = event.location ?? 'Home';
  const place = location.trim().toLowerCase() === 'home' ? '' : ` at ${location}`;
  const timing = minutes > 0 ? `is coming up in ${minutes} minute${minutes === 1 ? '' : 's'}` : minutes === 0 ? 'is starting now' : 'has started';
  return `Reminder: ${event.memberName ?? 'Family'}, ${event.title} ${timing}${place}.`;
}
