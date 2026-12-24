import { sceneBrightness } from './legibility.js';
import { dateLine, departure, homeClock, lineFor, minutesIn, phaseAt } from './moment.js';
import { createScene } from './scene.js';

// "/?at=17:30&weather=snow" shows another time or weather, to preview the display.
const preview = new URLSearchParams(location.search);
const previewMinutes = minutesIn(`T${preview.get('at')}`);
const clockOffset = previewMinutes === undefined ? 0 : (previewMinutes - homeClock(Date.now()).minutes) * 60_000;
const currentTime = () => Date.now() + clockOffset;

const pictures = [...document.querySelectorAll('.picture')];
const dateElement = document.querySelector('#date');
const lineElement = document.querySelector('#line');
const tipElement = document.querySelector('#tip');
const scene = createScene(document.querySelector('#scene'));
let home = {};
let shownLine = '';
let shownPicture;
let pictureChange = Promise.resolve();
let generated;
let dashboardBuild;

function setText(element, text = '') {
  if (element.textContent !== text) element.textContent = text;
}

function showLine(line) {
  setText(tipElement, line?.tip);
  const key = JSON.stringify([line?.kind, line?.time, line?.title, line?.color, line?.more]);
  if (key === shownLine) return;
  const sameKind = lineElement.classList.contains('alert') && line?.kind === 'alert';
  shownLine = key;
  const parts = ['time', 'member', 'title', 'more'].filter((name) => (name === 'member' ? line?.color : line?.[name])).map((name) => {
    const span = document.createElement('span');
    span.className = name;
    if (name === 'member') span.style.setProperty('--member-color', line.color);
    else span.textContent = line[name];
    return span;
  });
  lineElement.className = line?.kind ?? '';
  lineElement.replaceChildren(...parts);
  // A countdown updates quietly; anything else slides in.
  if (parts.length && !sameKind) {
    void lineElement.offsetWidth;
    lineElement.classList.add('is-new');
  }
}

function update() {
  const now = currentTime();
  const { minutes } = homeClock(now);
  document.documentElement.dataset.phase = phaseAt(minutes);
  setText(dateElement, dateLine(now, home.weather));
  showLine(lineFor(now, home));
  scene.update({
    minutes,
    phase: phaseAt(minutes),
    visual: preview.get('weather') ?? home.weather?.visual,
    sunrise: minutesIn(home.sunrise, 7 * 60),
    sunset: minutesIn(home.sunset, 19 * 60),
    events: (home.today ?? []).map((event) => homeClock(Date.parse(event.startsAt)).minutes),
    leaveIn: departure(now, home.today)?.minutes
  });
  showPicture();
}

// Built-in pictures stand in until a generated one is ready.
function builtInPicture() {
  const { minutes } = homeClock(currentTime());
  const visual = preview.get('weather') ?? home.weather?.visual;
  const name = visual === 'snow' ? 'pine' : ['rain', 'storm'].includes(visual) ? 'glass' : { morning: 'leaf', day: 'flower', evening: 'lantern', night: 'moon' }[phaseAt(minutes)];
  return `/assets/scenes/${name}.jpg`;
}

function showPicture() {
  const url = generated?.url ?? builtInPicture();
  if (url === shownPicture) return;
  shownPicture = url;
  pictureChange = pictureChange.then(async () => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const [visible, hidden] = pictures[0].classList.contains('is-visible') ? pictures : [...pictures].reverse();
    hidden.style.backgroundImage = `url("${url}")`;
    hidden.style.setProperty('--scene-brightness', sceneBrightness(image));
    hidden.classList.add('is-visible');
    visible.classList.remove('is-visible');
    await new Promise((resolve) => setTimeout(resolve, 4_500));
    if (visible.dataset.release) URL.revokeObjectURL(visible.dataset.release);
    visible.dataset.release = '';
    visible.style.backgroundImage = '';
    hidden.dataset.release = url.startsWith('blob:') ? url : '';
  }).catch(() => { if (shownPicture === url) shownPicture = undefined; });
}

async function getJson(path) {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json();
}

async function syncHome() {
  home = await getJson('/api/home');
  update();
}

async function syncBackground() {
  const { background } = await getJson('/api/background/status');
  if (!background || background.generatedAt === generated?.at) return;
  const response = await fetch('/api/background', { cache: 'no-store' });
  if (response.status !== 200) return;
  generated = { at: response.headers.get('x-home-chime-background-generated-at'), url: URL.createObjectURL(await response.blob()) };
  update();
}

// A changed build means the server was updated: load the new page once.
async function syncBuild() {
  const { build } = await getJson('/api/theme');
  if (dashboardBuild && build !== dashboardBuild) location.reload();
  dashboardBuild ??= build;
}

// Keep showing the last known state while the local server restarts.
function every(milliseconds, task) {
  const run = () => task().catch(() => {});
  void run();
  setInterval(run, milliseconds);
}

update();
setInterval(update, 1_000);
every(60_000, syncHome);
every(60_000, syncBackground);
every(60_000, syncBuild);
