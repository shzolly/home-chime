import { pickCloseup, seasonFor } from './closeups.mjs';

const endpoint = 'https://api.openai.com/v1/responses';

// A random theme for each picture keeps the model from settling on favourites.
const themes = [
  'plants and seeds', 'insects and animals', 'ice, water and glass', 'minerals and metals',
  'space and astronomy', 'the deep sea', 'music and instruments', 'sports equipment',
  'machines and electronics', 'science experiments', 'art materials', 'craft and textiles', 'food ingredients'
];

const instructions = `You are the art director for the background of a home dashboard whose viewers are of middle school age and older. Invent one subject for a photorealistic macro close-up photograph.
- Pick a texture, detail or phenomenon that looks striking and a little mysterious up close. It must exist in reality.
- Fit the theme, season, weather and time of day naturally. Nothing jarring, frightening or gloomy.
- Make it clearly different from the recent subjects.
- It must work as a single subject at the right edge of a dark, blurred picture: no landscapes, rooms, people, hands, text, logos or brands.
- Never cute, cartoon-like or toy-like.
- "subject" is one English phrase of 6 to 25 words, without a full stop.
- "surprise" is one tiny, clever, photorealistic detail to find on a second look, in 6 to 25 words, or null when none is requested.`;

const schema = {
  type: 'object',
  properties: { subject: { type: 'string' }, surprise: { type: ['string', 'null'] } },
  required: ['subject', 'surprise'],
  additionalProperties: false
};

function phrase(value) {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().replace(/\.+$/, '') : '';
  return text.length >= 10 && text.length <= 240 ? text : undefined;
}

function outputText(payload) {
  return payload.output
    ?.flatMap((item) => (item.type === 'message' ? item.content ?? [] : []))
    .filter((item) => item.type === 'output_text')
    .map((item) => item.text)
    .join('');
}

/**
 * Ask the text model for a new close-up idea. Only season, weather, holiday and
 * recent subjects are sent: no schedule, names or location. The built-in list
 * answers whenever the model can't.
 */
export async function directCloseup({ now = new Date(), phase = 'day', context = {}, recent = [], random = Math.random, apiKey, model = process.env.OPENAI_MODEL || 'gpt-6-luna', fetcher = fetch } = {}) {
  const fallback = pickCloseup({ now, phase, visual: context.weather?.visual, recent, random });
  if (!apiKey) return fallback;
  try {
    const response = await fetcher(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        instructions,
        input: JSON.stringify({
          theme: themes[Math.min(themes.length - 1, Math.floor(random() * themes.length))],
          season: seasonFor(now),
          timeOfDay: phase === 'night' ? 'evening and night' : 'daytime',
          weather: context.weather?.condition ?? 'unknown',
          occasion: context.occasion?.prompt ?? 'an ordinary day',
          recentSubjects: recent,
          surpriseRequested: Boolean(fallback.surprise)
        }),
        text: { format: { type: 'json_schema', name: 'closeup', strict: true, schema } },
        max_output_tokens: 1_500,
        store: false
      }),
      signal: AbortSignal.timeout(45_000)
    });
    if (!response.ok) throw new Error(`the text model returned ${response.status}`);
    const idea = JSON.parse(outputText(await response.json()));
    const subject = phrase(idea.subject);
    if (!subject) throw new Error('the text model returned no usable subject');
    return { subject, surprise: fallback.surprise ? phrase(idea.surprise) ?? fallback.surprise : undefined };
  } catch (error) {
    console.error(`Background idea failed, using the built-in list: ${error.message ?? error}`);
    return fallback;
  }
}
