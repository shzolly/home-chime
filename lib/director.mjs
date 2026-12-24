import { pickCloseup, seasonFor } from './closeups.mjs';
import { askForJson, cleanLine } from './responses.mjs';

// A random theme for each picture keeps the model from settling on favourites.
const themes = [
  'plants and seeds', 'insects and animals', 'ice, water and glass', 'minerals and metals',
  'space and astronomy', 'the deep sea', 'music and instruments', 'sports equipment',
  'machines and electronics', 'science experiments', 'art materials', 'craft and textiles', 'food ingredients'
];

const instructions = `You are the art director for the background of a home dashboard in a clean, slightly cartoon-like illustration style. Invent one subject for a drawn close-up.
- Pick something real with a clear shape and cheerful colours that is recognized at a glance, such as dewy leaves, a sunflower, paper lanterns or the moon.
- Fit the theme, season, weather and time of day naturally. Nothing jarring, frightening or gloomy.
- Make it clearly different from the recent subjects.
- It must work when it only peeks in from the corners of a calm picture: no landscapes, rooms, people, hands, text, logos or brands.
- Charming, but not babyish: no faces on objects and no mascots.
- "subject" is one English phrase of 6 to 25 words, without a full stop.
- "surprise" is one tiny, clever detail to find on a second look, in 6 to 25 words, or null when none is requested.`;

const schema = {
  type: 'object',
  properties: { subject: { type: 'string' }, surprise: { type: ['string', 'null'] } },
  required: ['subject', 'surprise'],
  additionalProperties: false
};

const phrase = (value) => cleanLine(typeof value === 'string' ? value.trim().replace(/\.+$/, '') : value, { minimum: 10, maximum: 240 });

/**
 * Ask the text model for a new close-up idea. Only season, weather, holiday and
 * recent subjects are sent: no schedule, names or location. The built-in list
 * answers whenever the model can't.
 */
export async function directCloseup({ now = new Date(), phase = 'day', context = {}, recent = [], random = Math.random, apiKey, fetcher = fetch } = {}) {
  const fallback = pickCloseup({ now, phase, visual: context.weather?.visual, recent, random });
  if (!apiKey) return fallback;
  try {
    const idea = await askForJson({
      name: 'closeup',
      schema,
      instructions,
      input: {
        theme: themes[Math.min(themes.length - 1, Math.floor(random() * themes.length))],
        season: seasonFor(now),
        timeOfDay: phase === 'night' ? 'evening and night' : 'daytime',
        weather: context.weather?.condition ?? 'unknown',
        occasion: context.occasion?.prompt ?? 'an ordinary day',
        recentSubjects: recent,
        surpriseRequested: Boolean(fallback.surprise)
      },
      apiKey,
      fetcher
    });
    const subject = phrase(idea.subject);
    if (!subject) throw new Error('the text model returned no usable subject');
    return { subject, surprise: fallback.surprise ? phrase(idea.surprise) ?? fallback.surprise : undefined };
  } catch (error) {
    console.error(`Background idea failed, using the built-in list: ${error.message ?? error}`);
    return fallback;
  }
}
