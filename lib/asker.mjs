import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUESTIONS } from './questions.mjs';
import { askForJson, cleanLine } from './responses.mjs';
import { localClock } from './solar.mjs';

const appRoot = fileURLToPath(new URL('..', import.meta.url));
const minute = 60_000;
const rememberedQuestions = 40;
const rememberedKinds = 5;
// The next question is prepared early, so it is ready when its time comes.
const headStart = 5 * minute;

// Variety comes from here: the model never picks the kind itself.
const kinds = [
  'a short, clean joke, with the punchline as the answer',
  'a clever riddle',
  'a piece of life wisdom or a real proverb, with its origin or what it means as the answer',
  'an open question that makes people think and talk, with no answer',
  'a surprising science or nature fact, asked as a question',
  'how an everyday thing works',
  'a wordplay or a fun fact about words and languages',
  'history, inventions or geography',
  'space or the deep sea',
  'a small logic puzzle',
  'a practical life tip about learning, friendship, health or habits, with the reason as the answer',
  'a "would you rather" with two fun choices and no answer'
];

const instructions = `You write one short line for a home dashboard, of the kind given. The readers are bright and curious. They see "question" for an hour, and then "answer" with it for another hour.
- Make it witty, warm or intriguing. Not childish, and never preachy.
- Use only well-established facts and real proverbs that you are certain of. Do not attribute words to a person. Avoid records, statistics and news that may change.
- Nothing mean, frightening, political, religious or about brands.
- Make it clearly different from the recent lines.
- Write plain English. "question" is at most 80 characters. "answer" is at most 100 characters, or null when the kind has none.`;

const schema = {
  type: 'object',
  properties: { question: { type: 'string' }, answer: { type: ['string', 'null'] } },
  required: ['question', 'answer'],
  additionalProperties: false
};

const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/**
 * When the question on display at this moment began: every two hours from
 * 6 AM. The one from 8 PM stays until morning, as nobody reads it at night.
 */
export function questionStart(now) {
  const { minutes } = localClock(now);
  const evening = 20 * 60;
  const age = minutes < 6 * 60 ? minutes + 24 * 60 - evening : minutes >= evening ? minutes - evening : minutes % 120;
  return new Date(Math.floor(now.getTime() / minute) * minute - age * minute).toISOString();
}

export function createAsker({
  dataDirectory = join(process.env.HOME_CHIME_DATA_DIR ?? appRoot, 'data'),
  apiKey = process.env.OPENAI_API_KEY,
  fetcher = fetch,
  random = Math.random
} = {}) {
  const path = join(dataDirectory, 'questions.json');
  let saved;
  let inFlight;

  async function load() {
    try { saved ??= JSON.parse(await readFile(path, 'utf8')); } catch { /* The first run has no file. */ }
    saved ??= { questions: [], recent: [], kinds: [] };
    return saved;
  }

  async function create(recent, kind) {
    if (apiKey) {
      try {
        const idea = await askForJson({ name: 'dashboard_line', schema, instructions, input: { kind, recentLines: recent }, apiKey, fetcher });
        const question = cleanLine(idea.question, { minimum: 10, maximum: 110 });
        const answer = cleanLine(idea.answer, { minimum: 1, maximum: 130 });
        if (question && (answer || idea.answer === null)) return { question, answer };
        throw new Error('the text model returned an unusable question');
      } catch (error) {
        console.error(`New question failed, using the built-in list: ${error.message ?? error}`);
      }
    }
    const fresh = QUESTIONS.filter(({ question }) => !recent.includes(question));
    return pick(fresh.length ? fresh : QUESTIONS, random);
  }

  async function prepare(now) {
    const state = await load();
    for (const startsAt of new Set([questionStart(now), questionStart(new Date(now.getTime() + headStart))])) {
      if (state.questions.some((entry) => entry.startsAt === startsAt)) continue;
      const kind = pick(kinds.filter((entry) => !state.kinds.includes(entry)), random);
      const { question, answer } = await create(state.recent, kind);
      state.questions = [...state.questions, { startsAt, question, answer }].slice(-2);
      state.recent = [...state.recent, question].slice(-rememberedQuestions);
      state.kinds = [...state.kinds, kind].slice(-rememberedKinds);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(`${path}.tmp`, JSON.stringify(state));
      await rename(`${path}.tmp`, path);
    }
  }

  /** Prepare the question for now and, shortly before it is due, the next one. */
  async function refresh(now = new Date()) {
    inFlight ??= prepare(now).finally(() => { inFlight = undefined; });
    await inFlight;
  }

  /** The question for this moment if it is ready. Never waits for the text model. */
  function current(now = new Date()) {
    const startsAt = questionStart(now);
    return saved?.questions.find((entry) => entry.startsAt === startsAt);
  }

  return { refresh, current };
}
