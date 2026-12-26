// The moving parts of the display: clock, weather, day line, visitors
// and the car. Everything is drawn on one canvas at 30 frames a second at most,
// and slower while nothing moves, to go easy on a Raspberry Pi.
const turn = Math.PI * 2;
const random = Math.random;
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = (from, to, value) => { const k = clamp((value - from) / (to - from)); return k * k * (3 - 2 * k); };
const channels = (hex) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
const mix = (from, to, k) => channels(from).map((value, index) => value + (channels(to)[index] - value) * k);
const rgba = (color, alpha = 1) => `rgba(${color.map(Math.round).join()},${alpha})`;
const column = 3;

const ring = (x, y, radius) => Array.from({ length: 8 }, (_, index) => [x + radius * Math.cos(index * turn / 8), y + radius * Math.sin(index * turn / 8)]);

// Visitors are constellations: points, and the lines between them.
const constellations = {
  whale: { points: [[1.5, .1], [1.2, -.35], [.6, -.6], [-.1, -.55], [-.8, -.25], [-1.4, -.05], [-1.95, -.5], [-2.05, .1], [-.7, .2], [.1, .42], [.9, .45], [.2, .8], [.98, -.08], [.6, -1], [.4, -1.25], [.85, -1.25]], lines: [[0, 1, 2, 3, 4, 5, 6], [5, 7], [5, 8, 9, 10, 0], [9, 11, 10], [2, 13, 14], [13, 15]] },
  rocket: { points: [[1.7, 0], [1, -.36], [-.6, -.36], [-1.2, -.85], [-1, -.2], [-1, .2], [-1.2, .85], [-.6, .36], [1, .36], [.45, 0], [-1.6, 0], [-2.2, 0]], lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 0], [1, 8], [4, 10, 5], [10, 11]] },
  saucer: { points: [[-1.6, .1], [-.65, -.15], [-.4, -.65], [0, -.82], [.4, -.65], [.65, -.15], [1.6, .1], [.8, .42], [0, .5], [-.8, .42], [-.5, 1.2], [.5, 1.2]], lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0], [1, 5], [9, 10], [7, 11]] },
  dragon: { points: [[1.9, .05], [1.45, -.3], [1.1, -.05], [1.45, .22], [1.15, -.75], [.8, -.6], ...Array.from({ length: 9 }, (_, index) => [.7 - index * .38, 0]), [-2.8, -.35], [-2.75, .3], [2.35, -.25], [2.3, .4]], lines: [[0, 1, 2, 3, 0], [1, 4], [2, 5], [2, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], [14, 16], [0, 17], [0, 18]] },
  turtle: { points: [[-1, .2], [-.7, -.35], [0, -.6], [.7, -.35], [1, .2], [0, .3], [1.4, -.12], [1.75, -.2], [1.7, .12], [.95, .85], [-1.1, .75], [-1.35, .35], [-.3, -.1], [.3, -.1]], lines: [[0, 1, 2, 3, 4, 5, 0], [3, 6, 7, 8, 4], [4, 9, 5], [0, 10, 5], [0, 11], [1, 12, 13, 3], [12, 5, 13]] },
  dinosaur: { points: [[1.9, -.95], [1.5, -1.15], [1.25, -.9], [.8, -.2], [.1, -.45], [-.7, -.2], [-1.5, .2], [-2.3, .25], [-.75, .35], [-.8, .95], [-.4, .95], [-.3, .4], [.4, .4], [.45, .95], [.85, .95], [.9, .3]], lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 2], [2, 0]] },
  bicycle: { points: [...ring(-1, .35, .55), ...ring(1, .35, .55), [-1, .35], [1, .35], [-.05, .4], [-.4, -.45], [.68, -.45], [-.6, -.55], [-.2, -.55], [.6, -.75], [.95, -.8]], lines: [[0, 1, 2, 3, 4, 5, 6, 7, 0], [8, 9, 10, 11, 12, 13, 14, 15, 8], [16, 18, 19, 16], [18, 20, 19], [17, 20, 23, 24], [21, 22]] },
  plane: { points: [[1.8, -.1], [-1.5, -.8], [-.85, -.05], [-1.2, .75], [-.55, .25]], lines: [[0, 1, 2, 0, 3, 4, 0], [2, 4]] },
  balloon: { points: [[0, -1], [.6, -.8], [.85, -.3], [.6, .15], [.22, .5], [-.22, .5], [-.6, .15], [-.85, -.3], [-.6, -.8], [.2, .8], [.2, 1.1], [-.2, 1.1], [-.2, .8]], lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 0], [0, 4], [0, 5], [4, 9, 10, 11, 12, 5], [9, 12]] },
  butterfly: { points: [[0, -.35], [0, .5], [.35, -.8], [-.35, -.8], [1.05, -.95], [1.3, -.4], [.75, .05], [1, .6], [.45, .8], [-1.05, -.95], [-1.3, -.4], [-.75, .05], [-1, .6], [-.45, .8]], lines: [[0, 1], [2, 0, 3], [0, 4, 5, 6, 0], [6, 7, 8, 1], [0, 9, 10, 11, 0], [11, 12, 13, 1]] },
  fox: { points: [[1.95, -.2], [1.5, -.5], [1.4, -.95], [1.15, -.5], [.5, -.35], [-.6, -.35], [-1.3, -.75], [-2.2, -.5], [-1.4, -.25], [-.8, .15], [-1.3, .8], [-.45, .2], [.4, .2], [1.2, .75], [.9, .1], [1.35, 0]], lines: [[0, 1, 2, 3, 4, 5, 6, 7, 8, 5], [8, 9, 10, 11, 12, 13, 14, 15, 0], [3, 15]] },
  satellite: { points: [[-.35, -.35], [.35, -.35], [.35, .35], [-.35, .35], [.65, -.3], [1.25, -.3], [1.85, -.3], [1.85, .3], [1.25, .3], [.65, .3], [-.65, -.3], [-1.25, -.3], [-1.85, -.3], [-1.85, .3], [-1.25, .3], [-.65, .3], [.35, 0], [.65, 0], [-.35, 0], [-.65, 0], [0, -.35], [0, -.65], [-.35, -1], [.35, -1]], lines: [[0, 1, 2, 3, 0], [4, 5, 6, 7, 8, 9, 4], [5, 8], [10, 11, 12, 13, 14, 15, 10], [11, 14], [16, 17], [18, 19], [20, 21], [22, 21, 23, 22]] }
};

function layer(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return canvas;
}

export function createScene(canvas) {
  const g = canvas.getContext('2d');
  const stillness = matchMedia('(prefers-reduced-motion: reduce)');
  let state;
  let W = 0;
  let H = 0;
  let time = 0;
  let dim = 0;

  // ---- Clock. Its outline is measured so that snow and rain can land on it.
  let size = 0;
  let glyphs = [];
  let tops = [];
  let snow = [];
  let left = 0;
  let baseline = 0;
  let clockText = '';
  let clockColor = '';
  const font = () => `600 ${size}px Outfit, system-ui, sans-serif`;

  function textNow() {
    const minutes = Math.floor(state.minutes);
    return `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, '0')}`;
  }

  // The clock grows warmer as the time to leave comes closer.
  function colorNow() {
    const urgency = state.leaveIn === undefined ? 0 : Math.round(clamp(1 - state.leaveIn / 25) * 8) / 8;
    const base = `#${mix('#ffdc94', '#4a5478', Math.round(dim * 20) / 20).map((value) => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
    return rgba(mix(base, '#ff8f4a', urgency));
  }

  function buildClock(resized = false) {
    const text = textNow();
    const color = colorNow();
    if (!resized && text === clockText && color === clockColor) return;
    const before = glyphs;
    const changed = text !== clockText;
    size = Math.min(H * .39, W * .28);
    g.font = font();
    const widths = [...text].map((character) => g.measureText(character).width);
    const total = widths.reduce((sum, width) => sum + width, 0);
    // Characters are matched from the right: 9:59 and 10:00 share their minutes.
    const oldAt = (index) => before[index + before.length - text.length];
    if (changed && !resized) before.forEach((glyph, index) => { if (text[index + text.length - before.length] !== glyph.character) shed(glyph); });
    const oldLeft = left;
    const oldSnow = snow;
    left = (W - total) / 2;
    baseline = H * .435;
    let x = left;
    glyphs = [...text].map((character, index) => {
      const image = layer(widths[index] + size * .16, size * 1.3);
      const q = image.getContext('2d');
      q.font = font();
      q.shadowColor = 'rgba(0,0,0,.55)';
      q.shadowBlur = size * .05;
      q.shadowOffsetY = size * .012;
      q.fillStyle = color;
      q.fillText(character, size * .08, size);
      const old = oldAt(index);
      const hop = changed && !resized && old?.character !== character ? time + (text.length - index) * .05 : old?.hop ?? -9;
      const glyph = { character, image, x, width: widths[index], hop };
      x += widths[index];
      return glyph;
    });
    if (changed || resized) {
      measure(text, total);
      if (!resized) glyphs.forEach((glyph, index) => {
        const old = oldAt(index);
        if (old?.character !== glyph.character) return;
        for (let step = 0; step * column < glyph.width; step += 1) {
          const target = Math.round((glyph.x - left) / column) + step;
          if (target < snow.length) snow[target] = oldSnow[Math.round((old.x - oldLeft) / column) + step] ?? 0;
        }
      });
    }
    clockText = text;
    clockColor = color;
    canvas.setAttribute('aria-label', `Clock: ${text}`);
  }

  function measure(text, total) {
    const image = layer(total, size * 1.1);
    const q = image.getContext('2d', { willReadFrequently: true });
    q.font = font();
    q.fillText(text, 0, size);
    const { data, width, height } = q.getImageData(0, 0, image.width, image.height);
    tops = Array.from({ length: Math.ceil(width / column) }, (_, index) => {
      const x = Math.min(index * column + 1, width - 1);
      for (let y = 0; y < height; y += 1) if (data[(y * width + x) * 4 + 3] > 120) return baseline - size + y;
      return -1;
    });
    snow = tops.map(() => 0);
  }

  function drawClock() {
    const urgent = state.leaveIn !== undefined && state.leaveIn < 5;
    for (const { character, image, x, hop } of glyphs) {
      const k = clamp((time - hop) / .7);
      const lift = k > 0 && k < 1 ? Math.abs(Math.sin(k * turn)) * (1 - k) * H * .02 : 0;
      g.globalAlpha = character === ':' ? .65 + .35 * Math.cos(time * Math.PI) : urgent ? .88 + .12 * Math.cos(time * 4) : 1;
      g.drawImage(image, x - size * .08, baseline - size - lift);
    }
    g.globalAlpha = 1;
  }

  // ---- Snow and rain
  let flakes = [];
  let drops = [];
  let sparks = [];

  function spark(x, y, count, speed, options) {
    for (let index = 0; index < count && sparks.length < 260; index += 1) sparks.push({ x, y, vx: (random() - .5) * speed, vy: -random() * speed * .8, radius: H * .003, life: .5, weight: .55, color: '210,234,255', ...options });
  }

  function shed(glyph) {
    const first = Math.round((glyph.x - left) / column);
    for (let step = 0; step * column < glyph.width; step += 2) {
      const depth = snow[first + step];
      if (depth > 1) spark(glyph.x + step * column, tops[first + step] - depth / 2, 1, H * .12, { radius: Math.min(depth * .6, H * .011), life: 1.6, color: '255,255,255' });
    }
  }

  function lands(x, y, amount = 0) {
    const index = Math.round((x - left) / column);
    if (!(tops[index] >= 0)) return false;
    const surface = tops[index] - snow[index];
    if (y < surface || y > surface + H * .045) return false;
    for (let step = -3; amount && step <= 3; step += 1) {
      if (tops[index + step] >= 0 && Math.abs(tops[index + step] - tops[index]) < H * .03) snow[index + step] += amount * (1 - Math.abs(step) / 4);
    }
    return true;
  }

  function drawSnowOnClock(dt) {
    if (!snow.some((depth) => depth > .1)) return;
    const near = (index, top) => (tops[index] >= 0 && Math.abs(tops[index] - top) < H * .02 ? snow[index] : 0);
    const melt = state.visual === 'snow' ? 0 : dt * H * .004;
    snow = snow.map((depth, index) => {
      if (!(tops[index] >= 0)) return 0;
      const level = (near(index - 1, tops[index]) + near(index + 1, tops[index])) / 2;
      return clamp(depth + (level - depth) * Math.min(.3, dt * 1.6) - melt, 0, H * .034);
    });
    g.fillStyle = rgba(mix('#ffffff', '#7682b4', dim));
    g.beginPath();
    for (let start = 0; start < snow.length; start += 1) {
      if (snow[start] < .3) continue;
      let end = start;
      while (snow[end + 1] >= .3 && Math.abs(tops[end + 1] - tops[end]) < H * .03) end += 1;
      const at = (index) => left + (index + .5) * column;
      g.moveTo(at(start) - column, tops[start] + H * .004);
      for (let index = start; index <= end; index += 1) g.lineTo(at(index), tops[index] - snow[index]);
      g.lineTo(at(end) + column, tops[end] + H * .004);
      for (let index = end; index >= start; index -= 1) g.lineTo(at(index), tops[index] + Math.min(H * .008, snow[index]));
      start = end;
    }
    g.fill();
  }

  function drawWeather(dt) {
    const fade = 1 - dim * .55;
    const flakeCount = state.visual === 'snow' ? 170 : 0;
    const dropCount = { rain: 110, storm: 170 }[state.visual] ?? 0;
    while (flakes.length < flakeCount) flakes.push({ x: random() * W, y: -random() * H, radius: H * (.003 + random() * .0055), sway: random() * turn });
    g.fillStyle = `rgba(255,255,255,${.92 * fade})`;
    g.beginPath();
    flakes = flakes.filter((flake) => {
      flake.y += dt * (H * .07 + flake.radius * 14);
      flake.x += Math.sin(time * 1.1 + flake.sway) * dt * H * .03;
      if (flake.y > H || (flake.radius > H * .0042 && lands(flake.x, flake.y, flake.radius * .5))) {
        if (!flakeCount) return false;
        flake.x = random() * W;
        flake.y = -H * .02;
      }
      // Flakes shrink away behind the words, so they never touch the text.
      const outside = Math.max((Math.abs(flake.x - W / 2) - W * .44) / (H * .06), (H * .47 - flake.y) / (H * .05), (flake.y - H * .88) / (H * .05));
      const radius = flake.radius * clamp(outside);
      if (radius > 0) { g.moveTo(flake.x + radius, flake.y); g.arc(flake.x, flake.y, radius, 0, turn); }
      return true;
    });
    g.fill();

    while (drops.length < dropCount) drops.push({ x: random() * W * 1.15, y: -random() * H, speed: .95 + random() * .5, floor: .93 + random() * .07 });
    g.strokeStyle = `rgba(200,228,255,${.5 * fade})`;
    g.lineWidth = Math.max(1, H * .0026);
    g.beginPath();
    drops = drops.filter((drop) => {
      drop.y += dt * drop.speed * H;
      drop.x -= dt * drop.speed * H * .12;
      const hit = lands(drop.x, drop.y);
      if (hit || drop.y > H * drop.floor) {
        spark(drop.x, drop.y - 2, hit ? 3 : 1, H * .16);
        if (!dropCount) return false;
        drop.x = random() * W * 1.15;
        drop.y = -random() * H * .2;
      }
      g.moveTo(drop.x, drop.y);
      g.lineTo(drop.x + H * .006, drop.y - H * .045);
      return true;
    });
    g.stroke();

    sparks = sparks.filter((item) => {
      item.life -= dt;
      item.vy += dt * H * item.weight;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      g.fillStyle = `rgba(${item.color},${clamp(item.life * 1.5) * fade})`;
      g.beginPath();
      g.arc(item.x, item.y, item.radius, 0, turn);
      g.fill();
      return item.life > 0 && item.y < H;
    });
  }

  // One soft flash every few seconds, never a strobe.
  let flash = 0;
  let nextFlash = 4;
  let bolt = [];
  function drawLightning(dt) {
    if (state.visual === 'storm' && state.phase !== 'night') {
      nextFlash -= dt;
      if (nextFlash < 0) {
        nextFlash = 8 + random() * 10;
        flash = 1;
        let x = W * (random() < .5 ? .08 + random() * .1 : .82 + random() * .1);
        bolt = Array.from({ length: 9 }, (_, index) => { x += (random() - .5) * H * .1; return [x, H * .09 * index]; });
      }
    }
    if (flash <= 0) return;
    g.fillStyle = `rgba(215,225,255,${flash * .14})`;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = `rgba(255,246,215,${flash})`;
    g.lineWidth = H * .005;
    g.lineJoin = 'round';
    g.beginPath();
    bolt.forEach((point, index) => (index ? g.lineTo(...point) : g.moveTo(...point)));
    g.stroke();
    flash -= dt * 1.4;
  }

  // ---- The day as a line from sunrise to sunset, with a light for each event
  let lineAlpha = 0;
  let previousMinutes;
  function drawDayLine(dt) {
    const { minutes, sunrise, sunset } = state;
    const span = sunset - sunrise;
    const wanted = state.leaveIn === undefined && state.phase !== 'night' && minutes < sunset + 20;
    lineAlpha = clamp(lineAlpha + (wanted ? dt : -dt));
    const passed = previousMinutes;
    previousMinutes = minutes;
    if (!lineAlpha || span <= 0) return;
    const y = H * .945;
    const at = (minute) => W * (.07 + .86 * clamp((minute - sunrise) / span));
    const stroke = (from, to, color, width) => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(from, y); g.lineTo(to, y); g.stroke(); };
    const disc = (x, radius, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, radius, 0, turn); g.fill(); };
    g.save();
    g.globalAlpha = lineAlpha;
    g.lineCap = 'round';
    stroke(at(sunrise), at(sunset), 'rgba(8,14,40,.45)', H * .018);
    stroke(at(sunrise), at(sunset), 'rgba(255,255,255,.35)', H * .005);
    if (minutes > sunrise) stroke(at(sunrise), at(minutes), '#ffc766', H * .005);
    for (const event of state.events) {
      if (event < sunrise || event > sunset) continue;
      const over = minutes >= event;
      const soon = !over && event - minutes < 30;
      if (passed < event && over && minutes - passed < 2) spark(at(event), y, 16, H * .32, { radius: H * .005, life: 1, color: '255,214,140' });
      const radius = over ? H * .009 : H * (.013 + (soon ? .004 * (1 + Math.sin(time * 4)) : 0));
      if (!over) disc(at(event), radius * 2, `rgba(255,255,255,${soon ? .35 : .2})`);
      disc(at(event), radius, over ? '#c79a2e' : '#fff');
    }
    const x = at(minutes);
    const radius = H * .021;
    const glow = g.createRadialGradient(x, y, radius * .3, x, y, radius * 2.8);
    glow.addColorStop(0, 'rgba(255,214,140,.8)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = glow;
    g.fillRect(x - radius * 3, y - radius * 3, radius * 6, radius * 6);
    disc(x, radius * .62, '#fff2d6');
    g.restore();
  }

  // ---- Every quarter of an hour a constellation crosses the sky
  let visitor;
  let waiting = [];
  function visit() {
    if (stillness.matches) return;
    // Every visitor comes once, in random order, before one returns.
    if (!waiting.length) waiting = Object.keys(constellations).filter((name) => name !== visitor?.name);
    const [name] = waiting.splice(Math.floor(random() * waiting.length), 1);
    visitor = { name, progress: 0 };
  }

  function drawVisitor(dt) {
    if (!visitor) return;
    visitor.progress += dt / 13;
    if (visitor.progress > 1) { visitor = undefined; return; }
    const { points, lines } = constellations[visitor.name];
    const unit = H * .075;
    const x = -unit * 4 + (W + unit * 8) * visitor.progress;
    const y = H * .09 + Math.sin(visitor.progress * 12) * H * .012;
    const alpha = clamp(Math.min(visitor.progress, 1 - visitor.progress) * 9);
    const bend = (px) => {
      if (visitor.name === 'dragon') return Math.sin(time * 2.2 + px * 1.9) * (px > .75 ? .18 : .3);
      if (visitor.name === 'butterfly') return Math.abs(px) * Math.sin(time * 5) * .22;
      return visitor.name === 'whale' && px < -1 ? Math.sin(time * 2) * .18 : 0;
    };
    const placed = points.map(([px, py]) => [x + px * unit, y + (py + bend(px)) * unit]);
    g.lineJoin = 'round';
    for (const [width, strength] of [[H * .011, .12], [H * .0026, .8]]) {
      g.lineWidth = width;
      g.strokeStyle = `rgba(190,222,255,${strength * alpha})`;
      g.beginPath();
      for (const line of lines) line.forEach((point, index) => (index ? g.lineTo(...placed[point]) : g.moveTo(...placed[point])));
      g.stroke();
    }
    placed.forEach(([px, py], index) => {
      const radius = H * (.0042 + .0016 * Math.sin(time * 3 + index * 1.7));
      for (const [scale, color] of [[2.6, `rgba(190,222,255,${.2 * alpha})`], [1, `rgba(255,250,235,${alpha})`]]) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(px, py, radius * scale, 0, turn);
        g.fill();
      }
    });
    if (random() < dt * 9) spark(x - unit * 2, y + (random() - .5) * unit, 1, 0, { vx: -H * .02, radius: H * .002, life: 1.4, weight: .02, color: '200,225,255' });
  }

  // ---- A car waits before departure and drives off when it is time
  let car;
  function drawCar(dt) {
    if (state.leaveIn !== undefined) car ??= { waited: 0, gone: 0 };
    if (!car) return;
    car.waited += dt;
    if (state.leaveIn === undefined || state.leaveIn <= 0) car.gone += dt;
    const x = W * (-.13 + .55 * smooth(0, 5, car.waited) + .13 * car.gone ** 2);
    if (x > W * 1.15) {
      if (state.leaveIn === undefined) car = undefined;
      return;
    }
    const s = H * .052;
    g.fillStyle = 'rgba(6,8,12,.72)';
    g.fillRect(0, H * .925, W, H * .075);
    g.fillStyle = 'rgba(235,240,245,.35)';
    g.fillRect(0, H * .925, W, H * .002);
    g.save();
    g.translate(x, H * .965);
    g.scale(s, s);
    const beam = g.createLinearGradient(1.6, 0, 7, 0);
    beam.addColorStop(0, 'rgba(255,241,205,.5)');
    beam.addColorStop(1, 'rgba(255,241,205,0)');
    g.fillStyle = beam;
    g.fill(new Path2D('M1.6-.42 7-.75V.12L1.6-.28Z'));
    const paint = g.createLinearGradient(0, -1, 0, 0);
    paint.addColorStop(0, '#59636f');
    paint.addColorStop(.5, '#2a3038');
    paint.addColorStop(1, '#0c0e12');
    const body = new Path2D('M-1.75-.2Q-1.8-.55-1.35-.6-.75-1.02-.1-1.02.45-1 .9-.6 1.6-.55 1.72-.3V-.12H-1.75Z');
    g.fillStyle = paint;
    g.fill(body);
    g.strokeStyle = 'rgba(215,230,245,.55)';
    g.lineWidth = .035;
    g.stroke(body);
    g.fillStyle = '#0a0d12';
    g.fill(new Path2D('M-1.05-.62Q-.6-.92-.12-.92.35-.9.68-.62Z'));
    g.fillStyle = '#2a3038';
    g.fillRect(-.22, -.93, .07, .32);
    for (const wheel of [-1.05, 1.05]) {
      g.fillStyle = '#08090b';
      g.beginPath();
      g.arc(wheel, -.1, .27, 0, turn);
      g.fill();
      g.strokeStyle = '#8c98a5';
      g.lineWidth = .05;
      g.beginPath();
      g.arc(wheel, -.1, .16, 0, turn);
      g.stroke();
    }
    g.fillStyle = '#fff3d2';
    g.fillRect(1.55, -.45, .14, .1);
    g.fillStyle = '#ff3a2e';
    g.fillRect(-1.76, -.45, .1, .13);
    g.restore();
  }

  // ---- Loop
  function draw(dt) {
    time += dt;
    const wantedDim = state.phase === 'night' ? 1 : 0;
    dim = clamp(dim + clamp(wantedDim - dim, -dt / 20, dt / 20));
    g.clearRect(0, 0, W, H);
    drawVisitor(dt);
    drawLightning(dt);
    drawCar(dt);
    drawDayLine(dt);
    buildClock();
    drawClock();
    drawSnowOnClock(dt);
    if (!stillness.matches) drawWeather(dt);
  }

  function busy() {
    return flakes.length || drops.length || sparks.length || visitor || car || flash > 0 || glyphs.some(({ hop }) => time - hop < .8);
  }

  let last = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    if (!state || !W) return;
    const interval = stillness.matches ? 1_000 : busy() ? 31 : 95;
    if (now - last < interval) return;
    draw(Math.min(.1, (now - last) / 1_000));
    last = now;
  }

  function resize() {
    // 1280 pixels across stay sharp from a distance and keep the Pi cool.
    const scale = Math.min(devicePixelRatio || 1, 1280 / innerWidth);
    W = canvas.width = Math.round(innerWidth * scale);
    H = canvas.height = Math.round(innerHeight * scale);
    flakes = [];
    drops = [];
    sparks = [];
    if (state) buildClock(true);
  }

  resize();
  addEventListener('resize', resize);
  document.fonts?.load('600 80px Outfit').then(() => { if (state) buildClock(true); }).catch(() => {});
  requestAnimationFrame(loop);

  return {
    visit,
    update(next) {
      const first = !state;
      const quarter = (minutes) => Math.floor(minutes / 15);
      const newQuarter = !first && quarter(next.minutes) !== quarter(state.minutes);
      state = next;
      if (first) {
        dim = next.phase === 'night' ? 1 : 0;
        buildClock(true);
      }
      if (newQuarter && next.phase !== 'night') visit();
    }
  };
}
