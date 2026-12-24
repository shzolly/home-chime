// Close-up subjects for the generated dashboard background. Optional fields
// limit when a subject may appear, so a random pick still suits the moment:
// seasons, phase ('day' or 'night') and weather (a visual from lib/weather.mjs).
export const CLOSEUP_SCENES = [
  // Rain, storm, snow and fog have subjects of their own.
  { subject: 'raindrops running down a window pane, with soft coloured lights blurred behind the glass', weather: ['rain', 'storm'] },
  { subject: 'round water beads resting on a broad green leaf after a shower', weather: ['rain', 'storm'], seasons: ['spring', 'summer', 'autumn'] },
  { subject: 'ripples from single raindrops in a dark puddle that holds one fallen leaf', weather: ['rain', 'storm'] },
  { subject: 'the wet curved edge of an open umbrella, beaded with rain', weather: ['rain', 'storm'] },
  { subject: 'a bare twig strung with hanging raindrops, each holding a tiny reflection', weather: ['rain', 'storm', 'fog'] },
  { subject: 'a snow-covered pine branch with a few red berries', weather: ['snow'] },
  { subject: 'large individual snowflakes caught on dark blue wool', weather: ['snow'] },
  { subject: 'fresh snow resting on a weathered wooden fence rail', weather: ['snow'] },
  { subject: 'fern-like frost crystals growing across a window corner', weather: ['snow'] },
  { subject: 'a spider web hung with fog droplets like tiny glass beads', weather: ['fog'] },
  { subject: 'soft moss and one small fern fading into mist', weather: ['fog'] },

  // Winter
  { subject: 'frosted evergreen needles with a single pine cone', seasons: ['winter'] },
  { subject: 'red winterberries with a thin rim of ice', seasons: ['winter'] },
  { subject: 'the peeling silver and copper bark of a birch', seasons: ['winter'], phase: 'day' },
  { subject: 'chunky knitted wool folds in deep teal', seasons: ['winter'] },
  { subject: 'clear icicles catching one glint of light', seasons: ['winter'] },
  { subject: 'dried orange slices and cinnamon sticks on dark wood', seasons: ['winter'] },
  { subject: 'a witch hazel twig with small golden ribbon petals', seasons: ['winter'], phase: 'day' },
  // Spring
  { subject: 'a cherry blossom twig with half-open buds', seasons: ['spring'] },
  { subject: 'a young fern frond uncurling', seasons: ['spring'] },
  { subject: 'the inside of a tulip, petals glowing like stained glass', seasons: ['spring'], phase: 'day' },
  { subject: 'a dandelion clock with a few seeds about to leave', seasons: ['spring', 'summer'] },
  { subject: 'magnolia petals with velvety buds', seasons: ['spring'] },
  { subject: 'violets growing through deep green moss', seasons: ['spring'] },
  // Summer
  { subject: 'the spiral heart of a sunflower with a few golden petals', seasons: ['summer'], phase: 'day' },
  { subject: 'a hydrangea cluster in blue and violet', seasons: ['summer'] },
  { subject: 'a lotus petal and a round leaf holding one water bead', seasons: ['summer'] },
  { subject: 'ripe blueberries with their pale bloom, on the branch', seasons: ['summer'], phase: 'day' },
  { subject: 'tall grass tips with a few fireflies glowing nearby', seasons: ['summer'], phase: 'night' },
  { subject: 'a spiral seashell half buried in dark wet sand', seasons: ['summer'] },
  // Autumn
  { subject: 'a scarlet maple leaf with light showing through its veins', seasons: ['autumn'] },
  { subject: 'golden ginkgo leaves overlapping like small fans', seasons: ['autumn'] },
  { subject: 'acorns with textured caps on dark oak leaves', seasons: ['autumn'] },
  { subject: 'the ribbed curve and curling stem of a pumpkin', seasons: ['autumn'] },
  { subject: 'osmanthus blossoms, tiny and golden, among dark leaves', seasons: ['autumn'] },
  { subject: 'feathery seed heads of silver grass', seasons: ['autumn'] },

  // Any season, by day
  { subject: 'a peacock feather eye with iridescent blue and green barbs', phase: 'day' },
  { subject: 'watercolour pencils, their coloured tips lined up', phase: 'day' },
  { subject: 'a succulent rosette with blush-coloured leaf edges', phase: 'day' },
  { subject: 'swirls of coloured glass inside a marble', phase: 'day' },
  { subject: 'soap bubbles with thin rainbow films', phase: 'day' },
  { subject: 'folded origami paper in jewel colours, showing crisp creases', phase: 'day' },
  { subject: 'a butterfly wing with fine powdery scales', phase: 'day', seasons: ['spring', 'summer', 'autumn'] },
  // Any season, by night
  { subject: 'the cratered edge of the moon, close enough to see shadows in the craters', phase: 'night' },
  { subject: 'a red paper lantern glowing from within, showing its ribs', phase: 'night' },
  { subject: 'a string of small warm glass bulbs with visible filaments', phase: 'night' },
  { subject: 'the brass gears of an old pocket watch in lamplight', phase: 'night' },
  { subject: 'a glass jar with a few warm fairy lights inside', phase: 'night' },
  { subject: 'a translucent jellyfish edge glowing softly in deep water', phase: 'night' },
  { subject: 'an amethyst geode with violet crystals catching lamplight', phase: 'night' }
];

// Small things to discover. They join a normal subject now and then.
export const SURPRISES = [
  { detail: 'a tiny ladybug walking along the edge of the subject', seasons: ['spring', 'summer', 'autumn'] },
  { detail: 'a very small snail peeking out from behind the subject', seasons: ['spring', 'summer', 'autumn'] },
  { detail: 'a tiny folded paper crane tucked beside the subject' },
  { detail: 'a thumb-sized toy astronaut exploring the subject like a new planet' },
  { detail: 'a miniature toy dinosaur half hidden behind the subject' },
  { detail: 'a tiny friendly tin robot looking up at the subject' },
  { detail: 'a miniature paper boat resting near the subject' },
  { detail: 'a tiny wooden door set into the subject, with warm light in its keyhole' },
  { detail: 'a miniature hot-air balloon the size of a berry floating next to the subject' }
];

const surpriseChance = 0.25;

export function seasonFor(now) {
  const month = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'numeric' }).format(now));
  return ['winter', 'spring', 'summer', 'autumn'][Math.floor((month % 12) / 3)];
}

const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
const inSeason = (entry, season) => !entry.seasons || entry.seasons.includes(season);

/**
 * Pick a random subject that suits the season, the half of the day and the
 * weather. Recently shown subjects are skipped while others remain.
 */
export function pickCloseup({ now = new Date(), phase = 'day', visual, recent = [], random = Math.random } = {}) {
  const season = seasonFor(now);
  const suitable = CLOSEUP_SCENES.filter((scene) => inSeason(scene, season) && (!scene.phase || scene.phase === phase));
  const forWeather = suitable.filter((scene) => scene.weather?.includes(visual));
  const pool = forWeather.length ? forWeather : suitable.filter((scene) => !scene.weather);
  // A short pool (such as fog) must be able to repeat, but never back to back.
  const skipped = new Set(recent.slice(-Math.min(recent.length, pool.length - 1)));
  const fresh = pool.filter((scene) => !skipped.has(scene.subject));
  const { subject } = pick(fresh.length ? fresh : pool, random);
  const surprise = random() < surpriseChance ? pick(SURPRISES.filter((entry) => inSeason(entry, season)), random).detail : undefined;
  return { subject, surprise };
}
