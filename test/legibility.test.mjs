import assert from 'node:assert/strict';
import test from 'node:test';
import { brightnessForPixels } from '../public/legibility.js';

const flat = (value, count = 100) => Array.from({ length: count }, () => [value, value, value, 255]).flat();

test('dark pictures keep their brightness and bright pictures are dimmed', () => {
  assert.equal(brightnessForPixels(flat(20)), 0.9);
  const middle = brightnessForPixels(flat(128));
  const white = brightnessForPixels(flat(255));
  assert.ok(white < middle && middle < 0.9, `${white} ${middle}`);
});

test('a bright patch counts even when the average is dark', () => {
  assert.ok(brightnessForPixels([...flat(10, 85), ...flat(250, 15)]) < 0.35);
});
