import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUESTIONS } from './questions.mjs';
import { askForJson, cleanLine } from './responses.mjs';
import { localClock } from './solar.mjs';

const appRoot = fileURLToPath(new URL('..', import.meta.url));
const minute = 60_000;
// Must stay below the length of the built-in list, so that something is left.
const rememberedQuestions = 70;
const rememberedKinds = 7;
const firstHour = 7;
const lastHour = 20;
// The next question is prepared early, so it is ready when its time comes.
const headStart = 5 * minute;

// Variety comes from here: the model never picks the kind itself.
const kinds = [
  'a short, clean joke, with the punchline as the answer',
  'a clever riddle',
  'a real proverb or saying to finish, with its ending and what it means as the answer',
  'a thought-provoking question, with a short perspective to talk about as the answer',
  'a surprising science or nature fact, asked as a question',
  'how an everyday thing works',
  'a wordplay or a fun fact about words and languages',
  'history, inventions or geography',
  'space or the deep sea',
  'a small logic puzzle',
  'a practical tip about learning, friendship, health or habits, asked as a question',
  'a surprising "which one" with two choices and one right answer'
];

const instructions = `You write one short question for a home dashboard, of the kind given. The readers are bright and curious. They see "question" for an hour, and then "answer" next to it for another hour.
- Make it witty, warm or intriguing. Not childish, and never preachy.
- Use only well-established facts and real proverbs that you are certain of. Do not attribute words to a person. Avoid records, statistics and news that may change.
- Nothing mean, frightening, political, religious or about brands.
- Make it clearly different from the recent lines.
- Write plain English. "question" is at most 80 characters. "answer" is at most 80 characters and never empty.`;

const schema = {
  type: 'object',
  properties: { question: { type: 'string' }, answer: { type: 'string' } },
  required: ['question', 'answer'],
  additionalProperties: false
};

const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/** The full hour a question belongs to, or undefined when none is asked. */
export function questionHour(now) {
  const hour = Math.floor(localClock(now).minutes / 60);
  return hour >= firstHour && hour <= lastHour ? new Date(Math.floor(now.getTime() / (60 * minute)) * 60 * minute).toISOString() : undefined;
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
    // Files from before the hourly questions can hold lines without an answer.
    saved.questions = saved.questions.filter(({ answer }) => answer);
    return saved;
  }

  async function create(recent, kind) {
    if (apiKey) {
      try {
        const idea = await askForJson({ name: 'dashboard_line', schema, instructions, input: { kind, recentLines: recent }, apiKey, fetcher });
        const question = cleanLine(idea.question, { minimum: 10, maximum: 110 });
        const answer = cleanLine(idea.answer, { minimum: 1, maximum: 110 });
        if (question && answer) return { question, answer };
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
    for (const startsAt of new Set([questionHour(now), questionHour(new Date(now.getTime() + headStart))])) {
      if (!startsAt || state.questions.some((entry) => entry.startsAt === startsAt)) continue;
      const kind = pick(kinds.filter((entry) => !state.kinds.includes(entry)), random);
      const { question, answer } = await create(state.recent, kind);
      state.questions = [...state.questions, { startsAt, question, answer }].slice(-3);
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

  /** The questions on display around now. Never waits for the text model. */
  function current() {
    return saved?.questions ?? [];
  }

  return { refresh, current };
}
