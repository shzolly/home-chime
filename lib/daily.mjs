import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUESTIONS } from './questions.mjs';
import { askForJson, cleanLine } from './responses.mjs';
import { localClock } from './solar.mjs';

const appRoot = fileURLToPath(new URL('..', import.meta.url));
const rememberedQuestions = 30;

const kinds = ['a surprising science fact', 'a clever riddle', 'a logic or number puzzle', 'geography', 'space', 'the animal world', 'how an everyday thing works', 'well-known history', 'sports science', 'words and language'];

const instructions = `You write one question a day for a home dashboard. The readers are bright and curious. They see the question in the morning and the answer in the evening.
- Make it intriguing enough to think about during the day, and solvable or guessable.
- Use only well-established facts that you are certain of. Avoid records, statistics and news that may change.
- Not childish, and nothing frightening, political, religious or about brands.
- Make it clearly different from the recent questions.
- Write plain English. "question" is at most 80 characters. "answer" is at most 100 characters and adds one short reason when useful.`;

const schema = {
  type: 'object',
  properties: { question: { type: 'string' }, answer: { type: 'string' } },
  required: ['question', 'answer'],
  additionalProperties: false
};

const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

export function createDailyQuestion({
  dataDirectory = join(process.env.HOME_CHIME_DATA_DIR ?? appRoot, 'data'),
  apiKey = process.env.OPENAI_API_KEY,
  fetcher = fetch,
  random = Math.random
} = {}) {
  const path = join(dataDirectory, 'daily-question.json');
  let saved;
  let inFlight;

  async function load() {
    try { saved ??= JSON.parse(await readFile(path, 'utf8')); } catch { saved ??= {}; }
    return saved;
  }

  async function create(date, recent) {
    if (apiKey) {
      try {
        const idea = await askForJson({ name: 'daily_question', schema, instructions, input: { kind: pick(kinds, random), recentQuestions: recent }, apiKey, fetcher });
        const question = cleanLine(idea.question, { minimum: 10, maximum: 110 });
        const answer = cleanLine(idea.answer, { minimum: 1, maximum: 130 });
        if (question && answer) return { question, answer };
        throw new Error('the text model returned an unusable question');
      } catch (error) {
        console.error(`Daily question failed, using the built-in list: ${error.message ?? error}`);
      }
    }
    const fresh = QUESTIONS.filter(({ question }) => !recent.includes(question));
    return pick(fresh.length ? fresh : QUESTIONS, random);
  }

  /** Prepare today's question. It is created once a day and survives a restart. */
  async function refresh(now = new Date()) {
    const { date } = localClock(now);
    const current = await load();
    if (current.date === date) return;
    inFlight ??= (async () => {
      const recent = Array.isArray(current.recent) ? current.recent : [];
      const { question, answer } = await create(date, recent);
      saved = { date, question, answer, recent: [...recent, question].slice(-rememberedQuestions) };
      await mkdir(dirname(path), { recursive: true });
      await writeFile(`${path}.tmp`, JSON.stringify(saved));
      await rename(`${path}.tmp`, path);
    })().finally(() => { inFlight = undefined; });
    await inFlight;
  }

  /** Today's question if it is ready. Never waits for the text model. */
  function current(now = new Date()) {
    return saved?.date === localClock(now).date ? { question: saved.question, answer: saved.answer } : undefined;
  }

  return { refresh, current };
}
