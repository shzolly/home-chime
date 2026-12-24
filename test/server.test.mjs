import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';

// The real server runs with every outbound request failing, as it would during
// an internet outage on a Pi that has no saved weather yet.
const offline = 'data:text/javascript,globalThis.fetch=async()=>{throw new Error("offline")}';
const port = 20_000 + (process.pid % 20_000);
const base = `http://127.0.0.1:${port}`;
let dataDirectory;
let server;
let cookie;

before(async () => {
  dataDirectory = await mkdtemp(join(tmpdir(), 'home-chime-server-'));
  const environment = { ...process.env, PORT: String(port), HOME_CHIME_DATA_DIR: dataDirectory, HOME_CHIME_ADMIN_PASSWORD: 'test-password' };
  delete environment.OPENAI_API_KEY;
  delete environment.GOOGLE_MAPS_API_KEY;
  server = spawn(process.execPath, ['--import', offline, fileURLToPath(new URL('../server.mjs', import.meta.url))], { env: environment, stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('exit', (code) => reject(new Error(`server exited with ${code}`)));
  });
  const login = await fetch(`${base}/api/admin/login`, { method: 'POST', body: JSON.stringify({ password: 'test-password' }) });
  cookie = login.headers.get('set-cookie').split(';')[0];
});

after(async () => {
  if (server?.exitCode === null) {
    const exited = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await exited;
  }
  await rm(dataDirectory, { recursive: true, force: true });
});

function admin(path, body) {
  return fetch(`${base}${path}`, { method: 'POST', headers: { cookie }, body: JSON.stringify(body) }).then((response) => response.json());
}

function rawStatus(path, headers = '') {
  return new Promise((resolve, reject) => {
    let reply = '';
    const socket = connect(port, '127.0.0.1', () => socket.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\n${headers}Connection: close\r\n\r\n`));
    socket.on('data', (chunk) => { reply += chunk; });
    socket.on('end', () => resolve(Number(reply.split(' ')[1])));
    socket.on('error', reject);
  });
}

test('malformed requests are answered without stopping the server', async () => {
  assert.equal(await rawStatus('/api/admin/session', 'Cookie: other=%\r\n'), 200);
  assert.equal(await rawStatus('//'), 404);
  assert.equal(await rawStatus('/', 'Cookie: %\r\n'), 200);
  assert.equal(server.exitCode, null);
});

test('the calendar and reminders keep working without weather', async () => {
  const { member } = await admin('/api/admin/family', { name: 'Tester', color: '#4f7cac' });
  const startsAt = new Date(Date.now() + 3 * 60_000).toISOString();
  const endsAt = new Date(Date.now() + 60 * 60_000).toISOString();
  const { event } = await admin('/api/admin/events', { title: 'Piano', familyMemberId: member.id, startsAt, endsAt, location: 'Home' });

  const response = await fetch(`${base}/api/home`);
  const home = await response.json();
  assert.equal(response.status, 200);
  assert.equal(home.weather, null);
  assert.deepEqual(home.events.map(({ title }) => title), ['Piano']);
  assert.deepEqual(home.settings, { calendarWindowHours: 12 }, 'the home address must not be public');

  const due = () => fetch(`${base}/api/reminders`).then((reply) => reply.json()).then(({ reminders }) => reminders);
  const [reminder] = await due();
  assert.equal(reminder.speech, 'Reminder: Tester, Piano is coming up in 3 minutes.');
  assert.equal((await due()).length, 1, 'reading a reminder must not use it up');

  const confirm = (body) => fetch(`${base}/api/reminders/delivered`, { method: 'POST', body: JSON.stringify(body) });
  assert.equal((await confirm({ id: 'nope' })).status, 400);
  assert.equal((await confirm({ id: event.id + 1, occurrenceStartsAt: startsAt })).status, 404);
  assert.equal((await confirm({ id: event.id, occurrenceStartsAt: reminder.occurrenceStartsAt })).status, 200);
  assert.equal((await due()).length, 0, 'a spoken reminder is not repeated');
});
