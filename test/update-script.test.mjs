import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('the updater never starts a dashboard that was left stopped', async () => {
  const script = await readFile(new URL('../scripts/update.sh', import.meta.url), 'utf8');
  assert.match(script, /^systemctl try-restart /m);
  assert.doesNotMatch(script, /^\s*systemctl (re)?start /m);
});

test('the root-run updater never calls git as root', async () => {
  const script = await readFile(new URL('../scripts/update.sh', import.meta.url), 'utf8');
  const commands = script.split('\n').filter((line) => !line.trim().startsWith('#') && /\bgit (status|rev-parse|pull|fetch)\b/.test(line));
  assert.ok(commands.length >= 4);
  for (const command of commands) assert.match(command, /as_app_user git /);
});
