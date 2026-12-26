import { dateValue, dayLabel, defaultTimes, nextOccurrence, readTimes, shiftEnd, timeValue } from './admin-dates.js';

const $ = (selector) => document.querySelector(selector);
const eventDialog = $('#event-dialog');
const memberDialog = $('#member-dialog');
const memberColors = ['#4f7cac', '#e08a5b', '#6fb58b', '#b78ad6', '#e0b84f', '#d9728a', '#5bb8c4'];
const time = new Intl.DateTimeFormat('en-US', { timeStyle: 'short' });
const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' });

let members = [];
let events = [];
let settings = {};
let shownMember = '';
let lastMember = '';
let editingEvent;
let editingMember;
let previousStart;
let interruptedDialog;
let toastTimer;

function element(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

const button = (textContent, onclick, className = 'text-button') => element('button', { type: 'button', className, textContent, onclick });

function dot(color) {
  const node = element('span', { className: 'dot', ariaHidden: 'true' });
  node.style.background = color ?? '#8bb7ff';
  return node;
}

function toast(text) {
  clearTimeout(toastTimer);
  $('#toast').textContent = text;
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 6000);
}

function setView(view) {
  for (const name of ['login', 'setup', 'admin']) $(`#${name}-view`).classList.toggle('hidden', name !== view);
}

async function request(path, method = 'GET', body) {
  let response;
  try {
    response = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  } catch { throw new Error('Home Chime did not answer. Check that it is running.'); }
  const result = await response.json();
  if (response.status === 401 && path !== '/api/admin/login') askToSignIn();
  if (!response.ok) throw new Error(result.error ?? 'Something went wrong.');
  return result;
}

// Restarting the app ends the session. What was being typed stays in the
// dialog, which opens again after signing in.
function askToSignIn() {
  interruptedDialog = [eventDialog, memberDialog].find((dialog) => dialog.open) ?? interruptedDialog;
  interruptedDialog?.close();
  setView('login');
  $('#login-message').textContent = 'Please sign in again.';
  $('#password').focus();
}

/* Events */

const isAway = (event) => event.location.trim().toLowerCase() !== 'home';

function leaveText(event) {
  if (!isAway(event)) return '';
  const drive = event.latestDriveMinutes ?? event.initialDriveMinutes;
  return drive ? `Leave ${drive + settings.travelBufferMinutes} min before (${drive} min drive)` : 'No driving time yet';
}

function eventRow({ event, startsAt, endsAt, past }) {
  const actions = element('div', { className: 'actions' }, button('Edit', () => openEvent(event)));
  if (isAway(event) && !past) actions.append(button('Check traffic', (click) => checkTraffic(event, click.currentTarget)));
  actions.append(button('Remove', () => removeEvent(event)));
  const details = [event.memberName ?? 'Family', event.location, leaveText(event)].filter(Boolean).join(' · ');
  return element('li', {},
    dot(event.color),
    element('div', { className: 'when' },
      element('strong', { textContent: dayLabel(startsAt) }),
      element('span', { textContent: `${time.format(startsAt)} – ${time.format(endsAt)}` })),
    element('div', { className: 'what' },
      element('strong', { textContent: event.title }),
      ...(event.recurrence === 'weekly' ? [element('span', { className: 'tag', textContent: 'Every week' })] : []),
      element('small', { textContent: details })),
    actions);
}

function renderEvents() {
  const shown = events
    .filter((event) => !shownMember || String(event.familyMemberId) === shownMember)
    .map((event) => ({ event, ...nextOccurrence(event) }))
    .sort((left, right) => left.startsAt - right.startsAt);
  const upcoming = shown.filter(({ past }) => !past);
  const past = shown.filter((item) => item.past).reverse();
  $('#event-list').replaceChildren(...upcoming.map(eventRow));
  if (!upcoming.length) $('#event-list').append(element('li', { className: 'empty', textContent: members.length ? 'Nothing coming up.' : 'Add a person first, then their events.' }));
  $('#past-events').classList.toggle('hidden', !past.length);
  $('#past-events summary').textContent = `Past events (${past.length})`;
  $('#past-list').replaceChildren(...past.map(eventRow));
}

function renderFilter() {
  if (!members.some((member) => String(member.id) === shownMember)) shownMember = '';
  const chip = (value, label, color) => {
    const node = button('', () => { shownMember = value; renderFilter(); renderEvents(); }, 'chip');
    node.ariaPressed = String(shownMember === value);
    node.append(...(color ? [dot(color)] : []), label);
    return node;
  };
  $('#event-filter').classList.toggle('hidden', members.length < 2);
  $('#event-filter').replaceChildren(chip('', 'Everyone'), ...members.map((member) => chip(String(member.id), member.name, member.color)));
}

async function loadEvents() {
  ({ events } = await request('/api/admin/events'));
  renderEvents();
}

function showOvernight() {
  const [start, end] = [$('#event-time').value, $('#event-end-time').value];
  $('#event-overnight').classList.toggle('hidden', !start || !end || end >= start);
}

function openEvent(event) {
  editingEvent = event;
  const { startsAt, endsAt } = event ? nextOccurrence(event) : defaultTimes();
  const chosen = String(event?.familyMemberId ?? (shownMember || lastMember || (members.length === 1 ? members[0].id : '')));
  $('#event-members').replaceChildren(...members.map((member) => element('label', { className: 'chip' },
    element('input', { type: 'radio', name: 'event-member', value: member.id, required: true, checked: String(member.id) === chosen }), dot(member.color), member.name)));
  $('#known-locations').replaceChildren(...[...new Set(events.filter(isAway).map(({ location }) => location))].map((value) => element('option', { value })));
  $('#event-title').value = event?.title ?? '';
  $('#event-date').value = dateValue(startsAt);
  $('#event-time').value = previousStart = timeValue(startsAt);
  $('#event-end-time').value = timeValue(endsAt);
  $('#event-location').value = event && isAway(event) ? event.location : '';
  $('#event-weekly').checked = event?.recurrence === 'weekly';
  $('#event-message').textContent = '';
  $('#event-dialog-title').textContent = event ? 'Edit event' : 'Add event';
  $('#event-submit').textContent = event ? 'Save' : 'Add event';
  showOvernight();
  eventDialog.showModal();
  $('#event-title').focus();
}

async function checkTraffic(event, control) {
  control.disabled = true;
  control.textContent = 'Checking…';
  try {
    const { durationMinutes, leaveMinutesBefore } = await request(`/api/admin/events/${event.id}/travel`, 'POST');
    toast(`${event.title}: ${durationMinutes} min drive now, leave ${leaveMinutesBefore} min before.`);
    await loadEvents();
  } catch (error) {
    toast(error.message);
    control.disabled = false;
    control.textContent = 'Check traffic';
  }
}

async function removeEvent(event) {
  const question = event.recurrence === 'weekly' ? `Remove ${event.title} from every week?` : `Remove ${event.title}?`;
  if (!window.confirm(question)) return;
  try {
    await request(`/api/admin/events/${event.id}`, 'DELETE');
    toast(`${event.title} was removed.`);
    await loadEvents();
  } catch (error) { toast(error.message); }
}

// Saving can wait for a driving time, so a second press must not save twice.
function onSubmit(form, message, save) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    message.textContent = '';
    try { await save(); } catch (error) { message.textContent = error.message; }
    submit.disabled = false;
  });
}

onSubmit($('#event-form'), $('#event-message'), async () => {
  const { startsAt, endsAt } = readTimes($('#event-date').value, $('#event-time').value, $('#event-end-time').value);
  const familyMemberId = Number($('#event-form').elements['event-member']?.value);
  const recurrence = $('#event-weekly').checked ? 'weekly' : 'none';
  const { event, travel } = await request(editingEvent ? `/api/admin/events/${editingEvent.id}` : '/api/admin/events', editingEvent ? 'PUT' : 'POST', {
    title: $('#event-title').value,
    familyMemberId,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    location: $('#event-location').value,
    recurrence,
    recurrenceUntil: recurrence === 'weekly' ? editingEvent?.recurrenceUntil : null
  });
  lastMember = String(familyMemberId);
  if (shownMember && shownMember !== lastMember) shownMember = '';
  eventDialog.close();
  toast(`${event.title} was ${editingEvent ? 'saved' : 'added'}.${travel?.error ? ` No driving time: ${travel.error}` : ''}`);
  renderFilter();
  await loadEvents();
});

$('#event-add').addEventListener('click', () => (members.length ? openEvent() : openMember()));
$('#event-time').addEventListener('change', () => {
  const start = $('#event-time').value;
  if (!start) return;
  if ($('#event-end-time').value) $('#event-end-time').value = shiftEnd(previousStart, start, $('#event-end-time').value);
  previousStart = start;
  showOvernight();
});
$('#event-end-time').addEventListener('change', showOvernight);

/* Family */

function birthdayText(birthday) {
  if (!birthday) return 'No birthday';
  const [month, day] = birthday.split('-').map(Number);
  return `${monthName.format(new Date(2000, month - 1, 1))} ${day}`;
}

function renderFamily() {
  $('#family-list').replaceChildren(...members.map((member) => element('li', {},
    dot(member.color),
    element('div', {}, element('strong', { textContent: member.name }), element('small', { textContent: birthdayText(member.birthday) })),
    element('div', { className: 'actions' }, button('Edit', () => openMember(member)), button('Remove', () => removeMember(member))))));
  if (!members.length) $('#family-list').append(element('li', { className: 'empty', textContent: 'Add the first person who uses Home Chime.' }));
  $('#event-add').textContent = members.length ? 'Add event' : 'Add person';
  renderFilter();
}

function fillDays() {
  const chosen = $('#member-day').value;
  const month = Number($('#member-month').value);
  const count = month ? new Date(2000, month, 0).getDate() : 0;
  $('#member-day').disabled = !month;
  $('#member-day').replaceChildren(new Option('Day', ''), ...Array.from({ length: count }, (_, index) => new Option(index + 1, String(index + 1).padStart(2, '0'))));
  $('#member-day').value = Number(chosen) <= count ? chosen : '';
  $('#member-day').required = Boolean(month);
}

function openMember(member) {
  editingMember = member;
  const [month, day] = (member?.birthday ?? '-').split('-');
  $('#member-name').value = member?.name ?? '';
  $('#member-month').value = month;
  fillDays();
  $('#member-day').value = day;
  $('#member-color').value = member?.color ?? memberColors.find((color) => !members.some((other) => other.color.toLowerCase() === color)) ?? memberColors[0];
  $('#member-message').textContent = '';
  $('#member-dialog-title').textContent = member ? 'Edit person' : 'Add person';
  $('#member-submit').textContent = member ? 'Save' : 'Add person';
  memberDialog.showModal();
  $('#member-name').focus();
}

const eventCount = (count) => (count === 1 ? '1 event' : `${count} events`);

async function removeMember(member) {
  try {
    // Another device may have added events since this page was opened.
    await loadEvents();
    const count = events.filter((event) => event.familyMemberId === member.id).length;
    const question = count ? `Remove ${member.name} and their ${eventCount(count)}, past ones included?` : `Remove ${member.name}?`;
    if (!window.confirm(`${question} This cannot be undone.`)) return;
    const { deletedEvents } = await request(`/api/admin/family/${member.id}`, 'DELETE');
    toast(`${member.name}${deletedEvents ? ` and ${eventCount(deletedEvents)} were` : ' was'} removed.`);
    await loadAdmin();
  } catch (error) { toast(error.message); }
}

onSubmit($('#member-form'), $('#member-message'), async () => {
  const month = $('#member-month').value;
  const { member } = await request(editingMember ? `/api/admin/family/${editingMember.id}` : '/api/admin/family', editingMember ? 'PUT' : 'POST', {
    name: $('#member-name').value,
    birthday: month ? `${month}-${$('#member-day').value}` : '',
    color: $('#member-color').value
  });
  memberDialog.close();
  toast(`${member.name} was ${editingMember ? 'saved' : 'added'}.`);
  // Events show the name and color too.
  await loadAdmin();
});

$('#member-month').append(new Option('Month', ''), ...Array.from({ length: 12 }, (_, index) => new Option(monthName.format(new Date(2000, index, 1)), String(index + 1).padStart(2, '0'))));
$('#member-month').addEventListener('change', fillDays);
$('#member-add').addEventListener('click', () => openMember());

/* Settings */

$('#settings-form').addEventListener('change', async () => {
  const message = $('#settings-message');
  message.textContent = 'Saving…';
  try {
    ({ settings } = await request('/api/admin/settings', 'PUT', {
      weatherRefreshMinutes: Number($('#weather-refresh').value),
      homeAddress: $('#home-address').value,
      travelBufferMinutes: Number($('#travel-buffer').value)
    }));
    message.textContent = 'Saved.';
    renderEvents();
  } catch (error) { message.textContent = `Not saved. ${error.message}`; }
});
$('#settings-form').addEventListener('submit', (event) => event.preventDefault());

/* Signing in */

async function loadAdmin() {
  const [family, saved, calendar] = await Promise.all([request('/api/admin/family'), request('/api/admin/settings'), request('/api/admin/events')]);
  members = family.members.filter((member) => member.active);
  settings = saved.settings;
  events = calendar.events;
  renderFamily();
  renderEvents();
  $('#weather-refresh').value = String(settings.weatherRefreshMinutes);
  $('#home-address').value = settings.homeAddress;
  $('#travel-buffer').value = String(settings.travelBufferMinutes);
  setView('admin');
}

onSubmit($('#login-form'), $('#login-message'), async () => {
  await request('/api/admin/login', 'POST', { password: $('#password').value });
  $('#password').value = '';
  await loadAdmin();
  interruptedDialog?.querySelector('.error').replaceChildren();
  interruptedDialog?.showModal();
  interruptedDialog = undefined;
});

$('#logout').addEventListener('click', async () => {
  try {
    await request('/api/admin/logout', 'POST');
    setView('login');
  } catch (error) { toast(error.message); }
});

document.querySelectorAll('[data-close]').forEach((control) => control.addEventListener('click', () => control.closest('dialog').close()));

async function boot() {
  const session = await request('/api/admin/session');
  if (!session.configured) return setView('setup');
  if (session.authenticated) return loadAdmin();
  setView('login');
  $('#password').focus();
}

boot().catch((error) => { setView('login'); $('#login-message').textContent = error.message; });
