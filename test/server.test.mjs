import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createStore } from '../lib/store.mjs';

// The real server runs without weather, as it would during an outage on a Pi
// that has no saved forecast yet. Only the traffic service answers: 20 minutes.
const offline = `data:text/javascript,${encodeURIComponent(`globalThis.fetch = async (url) => {
  if (String(url).includes('routes.googleapis.com')) return new Response(JSON.stringify({ routes: [{ duration: '1200s' }] }));
  throw new Error('offline');
}`)}`;
const port = 20_000 + (process.pid % 20_000);
const base = `http://127.0.0.1:${port}`;
let dataDirectory;
let server;
let cookie;

before(async () => {
  dataDirectory = await mkdtemp(join(tmpdir(), 'home-chime-server-'));
  const environment = { ...process.env, PORT: String(port), HOME_CHIME_DATA_DIR: dataDirectory, HOME_CHIME_ADMIN_PASSWORD: 'test-password', GOOGLE_MAPS_API_KEY: 'test-key' };
  delete environment.OPENAI_API_KEY;

  const store = await createStore(join(dataDirectory, 'data', 'home-chime.sqlite'));
  const member = store.addFamily({ name: 'Driver', color: '#4f7cac' });
  store.addEvent({ familyMemberId: member.id, title: 'Soccer', startsAt: new Date(Date.now() + 60 * 60_000).toISOString(), location: 'Soccer field' });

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

test('the calendar keeps working without weather', async () => {
  const { member } = await admin('/api/admin/family', { name: 'Tester', color: '#4f7cac' });
  const startsAt = new Date(Date.now() + 3 * 60_000).toISOString();
  const endsAt = new Date(Date.now() + 60 * 60_000).toISOString();
  await admin('/api/admin/events', { title: 'Piano', familyMemberId: member.id, startsAt, endsAt, location: 'Home' });

  const response = await fetch(`${base}/api/home`);
  const home = await response.json();
  assert.equal(response.status, 200);
  assert.equal(home.weather, null);
  assert.deepEqual(home.events.map(({ title }) => title), ['Piano', 'Soccer']);
  assert.deepEqual(home.settings, { calendarWindowHours: 12 }, 'the home address must not be public');
});

test('live traffic sets when an event away from home starts to glow', async () => {
  let soccer;
  for (let attempt = 0; attempt < 40 && soccer?.reminderMinutes !== 25; attempt += 1) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, 50));
    const { events } = await fetch(`${base}/api/home`).then((response) => response.json());
    soccer = events.find(({ title }) => title === 'Soccer');
  }
  assert.equal(soccer.reminderMinutes, 25, '20 minutes of driving plus the 5 minute buffer');
});
