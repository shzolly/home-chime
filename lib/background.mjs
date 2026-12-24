import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickCloseup } from './closeups.mjs';
import { directCloseup } from './director.mjs';
import { localClock, previousLocalDate, solarMinutes } from './solar.mjs';

const appRoot = fileURLToPath(new URL('..', import.meta.url));
const sceneVersion = 8;

const rememberedScenes = 12;

export function backgroundScheduleSlot(now, solar = {}) {
  const local = localClock(now);
  const dailySolar = Array.isArray(solar.forecast) ? solar.forecast.find((day) => day.date === local.date) ?? solar : solar;
  const dawn = solarMinutes(dailySolar.sunrise);
  const dusk = solarMinutes(dailySolar.sunset);
  if (!dawn || !dusk || dawn.date !== local.date || dusk.date !== local.date) return `${local.date}-${local.minutes < 12 * 60 ? 'sunrise' : 'sunset'}`;
  if (local.minutes < dawn.minutes) return `${previousLocalDate(local.date)}-sunset`;
  if (local.minutes < dusk.minutes) return `${local.date}-sunrise`;
  return `${local.date}-sunset`;
}

function dateAndSeasonContext(now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'
  }).formatToParts(now).filter((part) => part.type !== 'literal').map(({ type, value }) => [type, value]));
  const month = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric' }).format(now));
  const phase = {
    12: 'early winter', 1: 'mid-winter', 2: 'late winter',
    3: 'early spring', 4: 'mid-spring', 5: 'late spring',
    6: 'early summer', 7: 'mid-summer', 8: 'late summer',
    9: 'early autumn', 10: 'mid-autumn', 11: 'late autumn'
  }[month];
  return `Date and seasonal setting: ${parts.weekday}, ${parts.month} ${parts.day}, ${parts.year} — ${phase} in Princeton Junction, New Jersey. Let the season show only in light, colour, and texture.`;
}

// A picture stays up from sunrise to sunset or from sunset to sunrise, so its
// subject and light follow the slot instead of the minute it was generated.
export function slotPhase(slot) {
  return String(slot).endsWith('-sunset') ? 'night' : 'day';
}

export function scenePrompt(now, context = {}, scene = pickCloseup({ now }), phase = 'day') {
  const light = phase === 'night' ? 'evening, with a warm glow on the subject against deep indigo, plum or navy' : 'soft, gentle daylight against a deep blue, teal or green';
  const weather = context.weather?.condition ? context.weather.condition : 'calm seasonal atmosphere';
  const occasion = context.occasion?.prompt ?? 'an ordinary family day: calm, elegant, and restorative';
  const surprise = scene.surprise ? ` Hidden surprise: ${scene.surprise}. Draw it tiny and in the same style, so it is found on a second look.` : '';
  return `Create a drawn close-up illustration that serves as the quiet background of a family dashboard with white text. Subject: ${scene.subject}.${surprise} Style: a clean, polished digital illustration with a slight cartoon charm, like modern flat vector art: smooth simple shapes, crisp edges, soft gradients, a few fine details such as leaf veins or highlights, and rich, cheerful colour. Never a photograph, photorealistic, or 3D render, and never babyish: no faces on objects, mascots, or thick black outlines. Framing: a 16:9 screen will crop the top and bottom edges, so keep everything important away from them. The subject is large and close, and peeks in from the right and left corners, cropped by the frame. The whole centre of the image is calm and empty: one smooth, deep-toned gradient with only a few large, faint, translucent circles of light, and no bright spots or fine detail. Current conditions: ${weather}. Time and light: ${light}. ${dateAndSeasonContext(now)} Seasonal context: ${occasion}. Express it only through colour or one small detail. The background is a medium-dark, saturated colour so that white text in the centre is easy to read. No wide view, landscape, horizon, or skyline. No people, faces, hands, buildings, signage, logos, lettering, numbers, UI, borders, or frames.`;
}

export function createBackgroundService({
  dataDirectory = join(process.env.HOME_CHIME_DATA_DIR ?? appRoot, 'data'),
  apiKey = process.env.OPENAI_API_KEY,
  model = process.env.HOME_CHIME_BACKGROUND_MODEL ?? 'gpt-image-2.5-flare',
  fetcher = fetch,
  random = Math.random,
  direct = directCloseup
} = {}) {
  const imagePath = join(dataDirectory, 'dashboard-background.webp');
  const metadataPath = join(dataDirectory, 'dashboard-background.json');
  let cached;
  let inFlight;

  async function loadCache() {
    if (cached) return cached;
    try {
      const [image, metadata] = await Promise.all([readFile(imagePath), readFile(metadataPath, 'utf8').then(JSON.parse)]);
      if (metadata.sceneVersion !== sceneVersion) return undefined;
      cached = { image, generatedAt: metadata.generatedAt, slot: metadata.slot, recentScenes: metadata.recentScenes ?? [] };
      return cached;
    } catch { return undefined; }
  }

  async function persist(image, generatedAt, slot, recentScenes) {
    await mkdir(dirname(imagePath), { recursive: true });
    const imageTemporaryPath = `${imagePath}.tmp`;
    const metadataTemporaryPath = `${metadataPath}.tmp`;
    await writeFile(imageTemporaryPath, image);
    await writeFile(metadataTemporaryPath, JSON.stringify({ generatedAt, slot, sceneVersion, recentScenes }));
    await rename(imageTemporaryPath, imagePath);
    await rename(metadataTemporaryPath, metadataPath);
  }

  async function generate(now, context, slot) {
    if (!apiKey) return undefined;
    const phase = slotPhase(slot);
    const recent = cached?.recentScenes ?? [];
    const scene = await direct({ now, phase, context, recent, random, apiKey, fetcher });
    const response = await fetcher('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt: scenePrompt(now, context, scene, phase),
        size: '1536x1024',
        quality: 'low',
        output_format: 'webp',
        output_compression: 80,
        safety_identifier: createHash('sha256').update('home-chime-dashboard').digest('hex')
      })
    });
    if (!response.ok) throw new Error(`OpenAI image generation returned ${response.status}.`);
    const payload = await response.json();
    const encoded = payload.data?.[0]?.b64_json;
    if (!encoded) throw new Error('OpenAI image generation did not return an image.');
    const image = Buffer.from(encoded, 'base64');
    const generatedAt = now.toISOString();
    const recentScenes = [...recent, scene.subject].slice(-rememberedScenes);
    await persist(image, generatedAt, slot, recentScenes);
    cached = { image, generatedAt, slot, recentScenes };
    return cached;
  }

  async function get({ now = new Date(), context = {}, slot = backgroundScheduleSlot(now, context.weather) } = {}) {
    const existing = await loadCache();
    if (existing?.slot === slot) return existing;
    if (inFlight) return inFlight;
    inFlight = generate(now, context, slot).catch((error) => { if (existing) return existing; throw error; }).finally(() => { inFlight = undefined; });
    return inFlight;
  }

  async function status() {
    const existing = await loadCache();
    return existing ? { generatedAt: existing.generatedAt } : undefined;
  }

  return { get, status, scenePrompt };
}

const service = createBackgroundService();
export function getDashboardBackground(options) { return service.get(options); }
export function getDashboardBackgroundStatus() { return service.status(); }
