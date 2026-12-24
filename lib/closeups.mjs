// Close-up subjects for the generated dashboard background. Optional fields
// limit when a subject may appear, so a random pick still suits the moment:
// seasons, phase ('day' or 'night') and weather (a visual from lib/weather.mjs).
export const CLOSEUP_SCENES = [
  // Rain, storm, snow and fog have subjects of their own.
  { subject: 'raindrops running down a window pane, with soft coloured lights blurred behind the glass', weather: ['rain', 'storm'] },
  { subject: 'round water beads resting on a broad green leaf after a shower', weather: ['rain', 'storm'], seasons: ['spring', 'summer', 'autumn'] },
  { subject: 'ripples from single raindrops in a dark puddle that holds one fallen leaf', weather: ['rain', 'storm'] },
  { subject: 'rain beading on the dark paint and chrome of a parked car', weather: ['rain', 'storm'] },
  { subject: 'a bare twig strung with hanging raindrops, each holding a tiny reflection', weather: ['rain', 'storm', 'fog'] },
  { subject: 'a snow-covered pine branch with a few red berries', weather: ['snow'] },
  { subject: 'a single snowflake crystal in extreme macro on dark slate', weather: ['snow'] },
  { subject: 'fresh snow resting on a weathered wooden fence rail', weather: ['snow'] },
  { subject: 'fern-like frost crystals growing across a window corner', weather: ['snow'] },
  { subject: 'a spider web hung with fog droplets like tiny glass beads', weather: ['fog'] },
  { subject: 'soft moss and one small fern fading into mist', weather: ['fog'] },

  // Winter
  { subject: 'frosted evergreen needles with a single pine cone', seasons: ['winter'] },
  { subject: 'red winterberries with a thin rim of ice', seasons: ['winter'] },
  { subject: 'the peeling silver and copper bark of a birch', seasons: ['winter'], phase: 'day' },
  { subject: 'cracks and trapped air bubbles deep inside clear lake ice', seasons: ['winter'] },
  { subject: 'clear icicles catching one glint of light', seasons: ['winter'] },
  { subject: 'the sharpened steel edge of an ice skate on scratched ice', seasons: ['winter'] },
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
  { subject: 'the burnt-orange ribs and rough stem of a pumpkin in side light', seasons: ['autumn'] },
  { subject: 'osmanthus blossoms, tiny and golden, among dark leaves', seasons: ['autumn'] },
  { subject: 'feathery seed heads of silver grass', seasons: ['autumn'] },

  // Any season, by day
  { subject: 'a peacock feather eye with iridescent blue and green barbs', phase: 'day' },
  { subject: 'the coated front element of a camera lens with violet and green reflections', phase: 'day' },
  { subject: 'gold traces and tiny components on a dark circuit board', phase: 'day' },
  { subject: 'a cluster of deep blue fluorite crystals', phase: 'day' },
  { subject: 'iridescent metallic steps of a bismuth crystal', phase: 'day' },
  { subject: 'a swirl of ink spreading through dark water', phase: 'day' },
  { subject: 'the stitched seam of a worn leather basketball', phase: 'day' },
  { subject: 'a butterfly wing with fine powdery scales', phase: 'day', seasons: ['spring', 'summer', 'autumn'] },
  // Any season, by night
  { subject: 'the cratered edge of the moon, close enough to see shadows in the craters', phase: 'night' },
  { subject: 'the grooves of a vinyl record catching a thin arc of light', phase: 'night' },
  { subject: 'vibrating steel guitar strings over a dark fretboard', phase: 'night' },
  { subject: 'a vintage glass bulb with a glowing amber filament', phase: 'night' },
  { subject: 'the brass gears and ruby bearings of a mechanical watch', phase: 'night' },
  { subject: 'a translucent jellyfish edge glowing softly in deep water', phase: 'night' },
  { subject: 'an amethyst geode with violet crystals catching lamplight', phase: 'night' },
  { subject: 'backlit mechanical keyboard keys with blank keycaps', phase: 'night' },
  { subject: 'glossy ferrofluid rising into sharp black spikes with blue highlights', phase: 'night' }
];

// Details to discover on a second look: clever rather than cute.
export const SURPRISES = [
  { detail: 'a spiral galaxy visible inside one droplet, reflection, or facet' },
  { detail: 'a reflection that shows a mountain range at night, although nothing like it is in the scene' },
  { detail: 'a photorealistic astronaut, a few millimetres tall, standing on the subject as if it were a planet' },
  { detail: 'a tiny satellite drifting in the dark part next to the subject' },
  { detail: 'a miniature deep-sea submarine with one headlight on, passing behind the subject' },
  { detail: 'surface texture that forms a real star constellation when looked at closely' },
  { detail: 'one small part of the subject turning into precise clockwork' },
  { detail: 'a real jumping spider, tiny and sharp, looking straight at the lens', seasons: ['spring', 'summer', 'autumn'] },
  { detail: 'a small fossil ammonite embedded in the subject' }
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
