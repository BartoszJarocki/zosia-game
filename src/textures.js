import * as THREE from 'three';

const cache = new Map();
const FONT = '"Fredoka", "Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif';

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Dice pips for 1–6 as cells of a 3×3 grid (0 = top left … 8 = bottom right). Bigger numbers: rows of 5. */
export const DICE = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

/**
 * Big glyph on a colored rounded square. Optional dots underneath (for numbers): in rows of five, or as dice
 * pips (layout 'dice', 1–6: recognisable at a glance without counting). No text: the dots fill the square.
 */
export function glyphTexture(text, { bg = '#2563eb', fg = '#ffffff', dots = 0, border = '#ffffff', layout = 'line', solid = false } = {}) {
  const key = [text, bg, fg, dots, border, layout, solid].join('|');
  if (cache.has(key)) return cache.get(key);
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d');
  c.fillStyle = border;
  if (solid) {
    c.fillRect(0, 0, S, S);
    paintBlock(c, bg);
  } else {
    roundRect(c, 0, 0, S, S, 70);
    c.fill();
    c.fillStyle = bg;
    roundRect(c, 22, 22, S - 44, S - 44, 56);
    c.fill();
  }
  c.fillStyle = fg;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const size = dots ? 300 : 380;
  c.font = `700 ${size}px ${FONT}`;
  c.lineJoin = 'round';
  c.lineWidth = 18;
  c.strokeStyle = 'rgba(0,0,0,0.25)';
  const ty = dots ? S * 0.42 : S * 0.54;
  if (solid) {
    c.fillStyle = 'rgba(65, 24, 21, 0.33)';
    c.fillText(text, S / 2, ty + 13);
    c.fillStyle = fg;
  }
  c.strokeText(text, S / 2, ty);
  c.fillText(text, S / 2, ty);
  if (dots && layout === 'dice' && DICE[dots]) {
    const big = !text; // dots only: use the whole square
    const cell = big ? 120 : 62, r = big ? 44 : 24;
    const cx = S / 2, cy = big ? S / 2 : S * 0.8 - 4;
    for (const k of DICE[dots]) {
      c.beginPath();
      c.arc(cx + ((k % 3) - 1) * cell * (big ? 1 : 1.25), cy + (Math.floor(k / 3) - 1) * cell * (big ? 1 : 0.55), r, 0, Math.PI * 2);
      c.fill();
    }
  } else if (dots && !text) {
    const perRow = Math.min(dots, 5), rows = Math.ceil(dots / 5);
    for (let i = 0; i < dots; i++) {
      const row = Math.floor(i / 5), col = i % 5, inRow = row === rows - 1 ? dots - row * 5 : perRow;
      c.beginPath();
      c.arc(S / 2 + (col - (inRow - 1) / 2) * 86, S / 2 + (row - (rows - 1) / 2) * 96, 34, 0, Math.PI * 2);
      c.fill();
    }
  } else if (dots) {
    const perRow = Math.min(dots, 5);
    const rows = Math.ceil(dots / 5);
    const r = 26, gap = 70;
    for (let i = 0; i < dots; i++) {
      const row = Math.floor(i / 5), col = i % 5;
      const inRow = row === rows - 1 ? dots - row * 5 : perRow;
      const x = S / 2 + (col - (inRow - 1) / 2) * gap;
      const y = S * 0.8 + (row - (rows - 1) / 2) * 62;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/**
 * Marks a texture that is made once and drawn again by later scenes: it stays on the GPU. A dropped scene frees every
 * other texture it holds (disposeScene), so faces, of which a session can make hundreds, are kept only for the island.
 */
export const keep = (tex) => { tex.userData.shared = true; return tex; };

/**
 * When a scene is dropped, frees the cached faces that nobody kept, canvas and all, also those that left their scene
 * during play. Asked for again, a face is painted anew.
 */
export function releaseTextures() {
  for (const [key, tex] of cache) {
    if (tex.userData.shared) continue;
    tex.dispose();
    cache.delete(key);
  }
}

function paintBlock(c, bg) {
  c.save();
  c.strokeStyle = 'rgba(177, 108, 48, 0.13)';
  for (let y = 4; y < 512; y += 9) {
    c.lineWidth = 2 + Math.sin(y);
    c.beginPath();
    c.moveTo(0, y);
    c.bezierCurveTo(180, y + 13, 265, y - 10 + Math.cos(y) * 9, 512, y + 3);
    c.stroke();
  }
  roundRect(c, 26, 26, 460, 460, 60);
  const paint = c.createLinearGradient(0, 26, 0, 486);
  paint.addColorStop(0, shade(bg, 0.12));
  paint.addColorStop(0.42, bg);
  paint.addColorStop(1, shade(bg, -0.22));
  c.fillStyle = paint;
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = 'rgba(90, 43, 13, 0.22)';
  c.stroke();
  roundRect(c, 35, 35, 442, 442, 52);
  c.lineWidth = 4;
  c.strokeStyle = 'rgba(255, 255, 225, 0.42)';
  c.stroke();
  c.restore();
}

export const TILE_COLORS = ['#ef4444', '#2563eb', '#16a34a', '#9333ea', '#f97316', '#db2777', '#0891b2'];

// ---------- more procedural textures ----------
function canvas(w, h = w) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  return [cv, cv.getContext('2d')];
}
function toTex(cv, { repeat, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}
/** A square canvas painted by `draw`, as an sRGB texture. */
export function texture(size, draw) {
  const [cv, c] = canvas(size);
  draw(c, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function shade(hex, amt) {
  const c = new THREE.Color(hex);
  const target = amt > 0 ? new THREE.Color('#ffffff') : new THREE.Color('#000000');
  return '#' + c.lerp(target, Math.abs(amt)).getHexString();
}

/** Just the glyph, transparent background (for balloons, ghost letters). */
export function labelTexture(text, { fg = '#ffffff', stroke = 'rgba(0,0,0,0.35)' } = {}) {
  const key = 'label|' + text + fg + stroke;
  if (cache.has(key)) return cache.get(key);
  const [cv, c] = canvas(256);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `700 200px ${FONT}`;
  c.lineJoin = 'round'; c.lineWidth = 16; c.strokeStyle = stroke;
  c.strokeText(text, 128, 140);
  c.fillStyle = fg;
  c.fillText(text, 128, 140);
  const t = toTex(cv);
  cache.set(key, t);
  return t;
}

/** Round badge with a glyph (tops of stepping stones). */
export function discTexture(text, bg) {
  const key = 'disc|' + text + bg;
  if (cache.has(key)) return cache.get(key);
  const [cv, c] = canvas(512);
  c.fillStyle = '#9ca3af'; c.fillRect(0, 0, 512, 512);
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(256, 256, 236, 0, Math.PI * 2); c.fill();
  c.fillStyle = bg; c.beginPath(); c.arc(256, 256, 212, 0, Math.PI * 2); c.fill();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `700 280px ${FONT}`;
  c.lineJoin = 'round'; c.lineWidth = 18; c.strokeStyle = 'rgba(0,0,0,0.25)';
  c.strokeText(text, 256, 276);
  c.fillStyle = '#fff'; c.fillText(text, 256, 276);
  const t = toTex(cv);
  cache.set(key, t);
  return t;
}

/** Chase-style fur map for a sphere head: brown cap with a widow's peak, tan eyebrow spots. */
export function pupHeadTexture({ tan, brown, light }) {
  const key = 'pup|' + tan + brown;
  if (cache.has(key)) return cache.get(key);
  const W = 1024, H = 512;
  const [cv, c] = canvas(W, H);
  c.fillStyle = tan; c.fillRect(0, 0, W, H);
  // brown cap: boundary is lower at the back, peaks down between the eyes
  c.fillStyle = brown;
  c.beginPath();
  c.moveTo(0, 0);
  for (let i = 0; i <= 200; i++) {
    const u = i / 200;
    let d = Math.abs(u - 0.25); d = Math.min(d, 1 - d); // 0 = front centre, .5 = back
    const y = H * (0.335 + 0.2 * (d / 0.5) ** 1.3 + 0.075 * Math.exp(-((d / 0.028) ** 2)));
    c.lineTo(u * W, y);
  }
  c.lineTo(W, 0);
  c.closePath();
  c.fill();
  // soft edge
  c.filter = 'blur(6px)';
  c.drawImage(cv, 0, 0);
  c.filter = 'none';
  // tan eyebrow spots
  c.fillStyle = light;
  for (const du of [-0.058, 0.058]) {
    c.beginPath();
    c.ellipse((0.25 + du) * W, H * 0.355, W * 0.018, H * 0.022, 0, 0, Math.PI * 2);
    c.fill();
  }
  furStrokes(c, W, H, 2600);
  const t = keep(toTex(cv));
  cache.set(key, t);
  return t;
}

function furStrokes(c, W, H, n) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    c.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(60,30,10,0.08)';
    c.lineWidth = 1 + Math.random() * 2;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (Math.random() - 0.5) * 6, y + 6 + Math.random() * 8);
    c.stroke();
  }
}

/** Plain fur with subtle strokes (bodies). */
export function furTexture(color) {
  const key = 'fur|' + color;
  if (cache.has(key)) return cache.get(key);
  const [cv, c] = canvas(256);
  c.fillStyle = color; c.fillRect(0, 0, 256, 256);
  furStrokes(c, 256, 256, 900);
  const t = keep(toTex(cv));
  cache.set(key, t);
  return t;
}

/** Blonde hair with strands running top-to-bottom (i.e. swept back on a sphere). */
export function hairTexture(base) {
  const key = 'hair|' + base;
  if (cache.has(key)) return cache.get(key);
  const [cv, c] = canvas(512);
  c.fillStyle = base; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 700; i++) {
    const x = Math.random() * 512;
    const light = Math.random() < 0.55;
    c.strokeStyle = light ? shade(base, 0.35 + Math.random() * 0.3) : shade(base, -0.15 - Math.random() * 0.2);
    c.globalAlpha = 0.25 + Math.random() * 0.35;
    c.lineWidth = 1 + Math.random() * 2.5;
    c.beginPath();
    c.moveTo(x, 0);
    c.bezierCurveTo(x + (Math.random() - 0.5) * 30, 170, x + (Math.random() - 0.5) * 30, 340, x + (Math.random() - 0.5) * 20, 512);
    c.stroke();
  }
  c.globalAlpha = 1;
  const t = keep(toTex(cv));
  cache.set(key, t);
  return t;
}

/** Speckled grass for big ground planes. */
export function grassTexture(base = '#6fcf5c', repeat = 24) {
  const key = 'grass|' + base + repeat;
  if (cache.has(key)) return cache.get(key);
  const [cv, c] = canvas(256);
  c.fillStyle = base; c.fillRect(0, 0, 256, 256);
  const light = shade(base, 0.1), dark = shade(base, -0.15);
  c.globalAlpha = 0.48;
  c.lineWidth = 1.6;
  c.lineCap = 'round';
  for (let i = 0; i < 1800; i++) {
    c.strokeStyle = Math.random() < 0.5 ? light : dark;
    const x = Math.random() * 256, y = Math.random() * 256;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.random() * 3 - 1.5, y + 1 + Math.random() * 2);
    c.stroke();
  }
  c.globalAlpha = 1;
  const t = keep(toTex(cv, { repeat }));
  cache.set(key, t);
  return t;
}

/** Wavy stripes for moving water. */
export function waterTexture(base = '#38bdf8', repeat = 8) {
  const key = 'water|' + base + repeat;
  if (cache.has(key)) return cache.get(key);
  const [cv, c] = canvas(256);
  c.fillStyle = base; c.fillRect(0, 0, 256, 256);
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, w = 14 + Math.random() * 26;
    c.lineWidth = 2 + Math.random() * 2.5;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + w / 2, y - 5, x + w, y);
    c.stroke();
  }
  const t = keep(toTex(cv, { repeat }));
  cache.set(key, t);
  return t;
}

const pictureCache = new Map();
/** A picture (emoji) on a rounded card. */
export function pictureTexture(emoji, bg) {
  const key = emoji + bg;
  if (pictureCache.has(key)) return pictureCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.beginPath(); g.roundRect(0, 0, 256, 256, 36); g.fill();
  g.fillStyle = bg;
  g.beginPath(); g.roundRect(12, 12, 232, 232, 28); g.fill();
  g.font = '170px "Apple Color Emoji", "Noto Color Emoji", "Segoe UI Emoji", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(emoji, 128, 142);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  pictureCache.set(key, tex);
  return tex;
}
/** Free them all (when a place that shows them closes). */
export function freePictures() {
  for (const tex of pictureCache.values()) tex.dispose();
  pictureCache.clear();
}
