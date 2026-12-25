import { sfx, say, soundsStarted } from './audio.js';
import { freshTap } from './input/bounce.js';
import { tappedBeside } from './input/drag.js';
import { answer } from './input/answer.js';
import { T, SPACE_FACTS, TELESCOPE_NAMES, PLANET_ORDER_LINES, PLANET_CHANT, PLANET_CHANT_AT } from './lang/pl.js';
import { PLANETS } from './levels/telescope.js';
import { CONFIG } from './config.js';
import { PLACES } from './places.js';
import { shelfItems } from './shelf.js';
import { DICE } from './textures.js';
import { PAW_PARTS } from './paw.js';

const ui = document.getElementById('ui');

export const MISSIONS = Object.fromEntries(
  Object.entries(PLACES).filter(([, place]) => place.game).map(([kind, place]) => [kind, place.badge]),
);
const ZERO = Object.fromEntries(Object.keys(MISSIONS).map((k) => [k, 0]));

// ---------- icons (crisp SVG instead of emoji) ----------
const PAW_PATH = PAW_PARTS.map(([cx, cy, rx, ry, tilt]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${tilt ? ` transform="rotate(${tilt} ${cx} ${cy})"` : ''}/>`).join('');
export const ICON = {
  paw: (c = 'currentColor') => `<svg viewBox="0 0 100 100" fill="${c}">${PAW_PATH}</svg>`,
  home: `<svg viewBox="0 0 100 100" stroke="#813e32" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <path d="M66 31V16H78V42" fill="#db784a"/>
    <path d="M17 45L50 17L83 45V81Q83 88 76 88H24Q17 88 17 81Z" fill="#ffce73"/>
    <path d="M22 51L50 28L78 51V56L50 34L22 56" fill="#e69b4a" stroke="none"/>
    <path d="M7 43L44 11Q50 6 56 11L93 43Q98 48 93 53Q89 58 83 54L50 26L17 54Q11 59 6 53Q2 48 7 43Z" fill="#f45343"/>
    <path d="M13 46L46 17Q50 14 54 17" stroke="#ffac85" stroke-width="4" fill="none"/>
    <path d="M38 87V68A12 12 0 0 1 62 68V87Z" fill="#3f90cc"/>
    <circle cx="55" cy="73" r="3" fill="#fff6c2" stroke="none"/>
    <circle cx="50" cy="43" r="6" fill="#fff6c2" stroke-width="3"/>
  </svg>`,
  again: `<svg viewBox="0 0 100 100" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <path d="M55 17V6L88 26L59 51L57 37A19 19 0 1 0 69 60C72 47 93 50 89 65A40 40 0 1 1 55 17Z" fill="#369cef" stroke="#224b94" stroke-width="5"/>
    <path d="M18 45Q28 21 59 23M61 15L74 23" fill="none" stroke="#98eaff" stroke-width="5"/>
  </svg>`,
  binoculars: '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M42 40h16v22H42z" fill="#0b4f6c"/><path d="M22 22h18l6 22v36a18 18 0 0 1-36 0z" fill="#1583a8" stroke="#0b4f6c" stroke-width="4" stroke-linejoin="round"/><path d="M78 22H60l-6 22v36a18 18 0 0 0 36 0z" fill="#1583a8" stroke="#0b4f6c" stroke-width="4" stroke-linejoin="round"/><rect x="20" y="13" width="22" height="11" rx="4" fill="#f6c04d"/><rect x="58" y="13" width="22" height="11" rx="4" fill="#f6c04d"/><circle cx="28" cy="79" r="12" fill="#bff0ff"/><circle cx="72" cy="79" r="12" fill="#bff0ff"/><path d="M22 76a7 7 0 0 1 6-5M66 76a7 7 0 0 1 6-5" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/></svg>',
  telescope: '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 52 L30 88 M50 52 L72 88 M50 52 V88" fill="none" stroke="#805228" stroke-width="6" stroke-linecap="round"/><g transform="rotate(-28 50 40)"><rect x="18" y="31" width="58" height="23" rx="5" fill="#d6a653" stroke="#85582d" stroke-width="3"/><path d="M28 34 H68" stroke="#ffe6a6" stroke-width="5" stroke-linecap="round"/><rect x="70" y="27" width="12" height="31" rx="4" fill="#f3d28b" stroke="#85582d" stroke-width="3"/><rect x="10" y="35" width="12" height="15" rx="3" fill="#8b643c"/><path d="M79 32 V52" stroke="#a8e5ee" stroke-width="4" stroke-linecap="round"/></g></svg>',
  speaker: `<svg viewBox="0 0 100 100" stroke="#245594" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M14 37H30L53 17V83L30 63H14Q9 63 9 58V42Q9 37 14 37Z" fill="#5bb5ef"/>
    <path d="M68 35Q80 50 68 65M80 21Q105 50 80 79" fill="none"/>
  </svg>`,
  rocket: `<svg viewBox="0 0 100 100" stroke="#48335f" stroke-width="5" stroke-linejoin="round" aria-hidden="true">
    <g transform="rotate(45 50 50)">
      <path d="M37 67Q35 84 50 99Q65 84 63 67Z" fill="#ffda54" stroke="#eb6225"/>
      <path d="M35 42Q14 50 14 77L36 66H64L86 77Q86 50 65 42Z" fill="#f45343"/>
      <path d="M50 1Q20 21 34 71H66Q80 21 50 1Z" fill="#fff9ed"/>
      <path d="M50 1Q38 9 33 25H67Q62 9 50 1Z" fill="#f45343"/>
      <circle cx="50" cy="45" r="11" fill="#73d5ff"/>
    </g>
  </svg>`,
  boat: `<svg viewBox="0 0 100 100" stroke="#234a7a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <path d="M48 8V62" fill="none"/>
    <path d="M54 12Q86 30 88 58H54Z" fill="#fff9ed"/>
    <path d="M42 20Q20 36 16 58H42Z" fill="#f45343"/>
    <path d="M8 66H92Q88 90 70 90H30Q12 90 8 66Z" fill="#ffce73"/>
    <path d="M20 77H80" stroke="#e69b4a" fill="none"/>
  </svg>`,
  check: `<svg viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M16 50L40 75L85 24" stroke="#165e57" stroke-width="27"/>
    <path d="M16 50L40 75L85 24" stroke="#fff9df" stroke-width="15"/>
  </svg>`,
};

const STAR = `<svg viewBox="0 0 48 48" stroke-width="2.5" stroke-linejoin="round" aria-hidden="true">
  <path d="M20 6Q24 -2 28 6L33 16L43 17Q50 18 44 24L37 31L39 41Q40 48 33 44L24 39L15 44Q8 48 9 41L11 31L4 24Q-2 18 5 17L15 16Z"/>
  <path d="M8 21L18 20L23 10" fill="none" stroke="#fffacc" stroke-width="3" stroke-linecap="round"/>
</svg>`;

/** gained: how many of the lit stars are new (they pop in). */
export const starsHTML = (level, cls = '', total = 3, gained = 0) =>
  `<div class="stars ${cls}" style="--stars: ${total}">${Array.from({ length: total }, (_, i) => `<span class="${i < level ? (i >= level - gained ? 'on new' : 'on') : ''}">${STAR}</span>`).join('')}</div>`;

const SHIELD = 'M46 6Q50 4 54 6L87 17Q91 18 91 23V50Q91 85 54 103Q50 105 46 103Q9 85 9 50V23Q9 18 13 17Z';
function shield(kind, color) {
  return `<defs><linearGradient id="g-${kind}" x2="0" y2="1">
    <stop stop-color="#fff" stop-opacity=".25"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/>
    <stop offset="1" stop-color="#421e49" stop-opacity=".32"/>
  </linearGradient></defs>
  <path d="${SHIELD}" fill="${color}" stroke="#87452f" stroke-width="10"/>
  <path d="${SHIELD}" fill="url(#g-${kind})" stroke="#ffbf3e" stroke-width="7"/>
  <path d="M11 43V23Q11 20 14 19L47 8Q50 7 53 8L86 19" fill="none" stroke="#fff0a0" stroke-linecap="round" stroke-width="2.8"/>
  <path d="M50 13L84 24V50Q84 80 50 97Q16 80 16 50V24Z" fill="none" stroke="#fff2cf" stroke-opacity=".8" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="3 3.5"/>`;
}

export function badgeSVG(kind, badge = MISSIONS[kind]) {
  const { label, color } = badge;
  const fs = label.length > 3 ? 22 : label.length > 2 ? 30 : 42;
  return `<svg viewBox="0 0 100 110" aria-hidden="true">
    ${shield(kind, color)}
    <text x="50" y="65" text-anchor="middle" font-family="Fredoka, sans-serif" font-size="${fs}" font-weight="700" fill="#fffdf3" stroke="#50233766" stroke-width="3" paint-order="stroke">${label}</text>
  </svg>`;
}

function nameBadge() {
  const n = (CONFIG.childName || '').toUpperCase();
  return `<svg viewBox="-32 -2 164 114" class="name-badge" aria-hidden="true">
    ${shield('start', '#2765bd')}
    <g transform="translate(27 13) scale(.46)" fill="#ffdb58" stroke="#69374b" stroke-width="3">${PAW_PATH}</g>
    <g stroke="#813642" stroke-width="2" stroke-linejoin="round">
      <path d="M-5 66L-30 70L-19 82L-25 98L8 92V83H92V92L125 98L119 82L130 70L105 66Z" fill="#d53e4e"/>
      <path d="M-5 86L8 92V82L-5 86M105 86L92 92V82Z" fill="#903448"/>
      <path d="M-5 61Q50 52 105 61V86Q50 78 -5 86Z" fill="#ee5155"/>
      <path d="M-3 63Q50 54 103 63" fill="none" stroke="#ffab87" stroke-width="1.6"/>
    </g>
    <text x="50" y="77" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="${Math.min(21, 132 / n.length)}" fill="#fffbea" stroke="#9e3245" stroke-width="2" paint-order="stroke" letter-spacing=".7">${n}</text>
  </svg>`;
}

// ---------- badges (per-device) ----------
const KEY = 'pup-patrol-badges';
export const badges = {
  get() {
    try { return { ...ZERO, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
    catch { return { ...ZERO }; }
  },
  add(kind) {
    const b = this.get();
    b[kind] = (b[kind] || 0) + 1;
    try { localStorage.setItem(KEY, JSON.stringify(b)); } catch {}
    return b;
  },
};

function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
const press = (node, fn) => node.addEventListener('pointerdown', (e) => { e.preventDefault(); sfx.pop(); fn(); });
const later = (ms) => new Promise((r) => setTimeout(r, ms));
/** "I felt that": a button swells and settles back. */
const bounce = (b) => b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], 180); // (leaves no class behind)

/** The ring that fills round a button while it is held. */
const RING = '<svg class="hold-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/></svg>';
/** The same ring for the badge shelf, a pill: it is drawn to the shelf's size each time (see fitPill). */
const PILL_RING = '<svg class="hold-ring pill" aria-hidden="true"><rect/></svg>';
/** The grown-ups' buttons are held, not tapped, so a child's tap opens nothing. Only the label is for adults. */
const PARENT_HOLD = { ms: 3000, label: 'Dla rodzica, przytrzymaj 3 sekundy' };

/**
 * Hold to leave: the ring fills in ms (the CSS reads it from --hold), then fn runs. Letting go (or sliding off)
 * earlier does nothing, so a stray tap near the speech bubble never ends the mission, and a stray tap on a map
 * never ends the trip.
 */
function holdToLeave(btn, fn, ms = 800) {
  btn.style.setProperty('--hold', `${ms}ms`);
  let t = null;
  const stop = () => { clearTimeout(t); t = null; btn.classList.remove('holding'); };
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    stop();
    btn.classList.add('holding');
    t = setTimeout(() => { stop(); sfx.pop(); fn(); }, ms);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
  return stop;
}

/** Sizes a pill ring to the shelf it surrounds, and tells the CSS how long its outline is. */
function fitPill(ring) {
  const { width, height } = ring.getBoundingClientRect();
  const w = width - 7, h = height - 7, r = Math.min(27.5, w / 2, h / 2); // (7 is the stroke; 27.5 follows the shelf's rounded corners)
  const rect = ring.querySelector('rect');
  rect.style.transition = 'none'; // (a new outline must not animate, or the ring would start from the old one)
  ring.setAttribute('viewBox', `0 0 ${width} ${height}`);
  for (const [name, value] of Object.entries({ x: 3.5, y: 3.5, width: w, height: h, rx: r })) rect.setAttribute(name, value);
  ring.style.setProperty('--ring', 2 * (w + h - 4 * r) + 2 * Math.PI * r);
  void rect.getBoundingClientRect();
  rect.style.transition = '';
}

let cancelHold = null;
export function clear() {
  cancelHold?.();
  cancelHold = null;
  ui.innerHTML = '';
}

/** "4e01bb5 · 6.10 22:51" — which version this is (for grown-ups; tiny and faint). */
export function buildLabel() {
  const b = typeof __BUILD__ === 'object' ? __BUILD__ : { sha: 'dev', at: '' };
  const d = b.at ? new Date(b.at) : null;
  const when = d ? `${d.getDate()}.${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '';
  return [b.sha, when].filter(Boolean).join(' · ');
}

/** The paw is busy: a new version is still downloading (the page switches to it in a moment). */
export function startBusy() { document.querySelector('.start .play')?.classList.add('busy'); }

export function showStart(onGo) {
  clear();
  const s = el(`<div class="start">
      <div class="start-badge">${nameBadge()}</div>
      <button class="play" aria-label="Play">${ICON.paw('#fff')}</button>
      <small class="build">${buildLabel()}</small>
    </div>`);
  s.querySelector('.play').addEventListener('pointerdown', (e) => { e.preventDefault(); onGo(); }, { once: true });
  ui.append(s);
}

export function hubHud() {
  clear();
  const held = shelfItems(badges.get());
  const shelf = el(`<div class="shelf${held.length ? '' : ' bare'}" role="button" aria-label="${PARENT_HOLD.label}" title="${PARENT_HOLD.label}"></div>`);
  for (const { kind, count, badge } of held) {
    shelf.append(el(`<div class="shelf-item">${badgeSVG(kind, badge)}${count > 1 ? `<span>${count}</span>` : ''}</div>`));
  }
  // a full shelf overlaps its badges a little instead of growing over the Lookout (each count stays on top)
  const items = [...shelf.children];
  shelf.style.setProperty('--n', items.length);
  items.forEach((it, i) => { it.style.zIndex = items.length - i; });
  const ring = el(PILL_RING);
  shelf.append(ring);
  ui.append(shelf);
  // grown-ups: press and hold the shelf for 3 seconds to open their page (a child's tap does nothing)
  shelf.addEventListener('pointerdown', () => fitPill(ring));
  holdToLeave(shelf, () => onParent?.(), PARENT_HOLD.ms);
}

function spaceName(kind) {
  const name = kind === 'stars' ? 'Gwiazdy' : TELESCOPE_NAMES[kind];
  return name[0].toUpperCase() + name.slice(1);
}

function spaceMap(hud, { labels, onStop }) {
  const map = el('<div class="space-map"><div class="space-heading"><h1>Kosmos</h1></div></div>');
  for (const { kind, x, y } of labels) {
    const n = PLANETS.indexOf(kind) + 1;
    const label = el(`<button class="space-name" data-stop="${kind}" style="left:${x}%;top:${y}%">
      ${n ? `<b>${n}</b>` : ''}${spaceName(kind)}
    </button>`);
    press(label, () => onStop(kind));
    map.append(label);
  }
  hud.append(map);
  return map;
}

/**
 * The card of a stop, on the space map and in the bay. lines: its name line, then its facts. next: where the last fact
 * leads ({ label, icon }), or nothing for the tick back to the map. orbit: the row of planets, which only space has.
 */
function visitCard(hud, { stop, name = spaceName(stop), lines = SPACE_FACTS[stop], orbit = [], next: leads, onReplay, onNext, onBack, onPlay, onLand }) {
  const order = orbit.includes(stop) ? `<div class="planet-order" role="group" aria-label="Kolejność planet od Słońca">
    ${orbit.map((k) => `<button aria-label="${spaceName(k)}" ${k === stop ? 'aria-current="true"' : ''}>
      <i class="${k}"></i>
    </button>`).join('')}
  </div>` : '';
  const visit = el(`<div class="space-visit">
    <div class="space-heading">
      <h1>${name}</h1>
      ${order}
    </div>
    <div class="space-controls">
      <button class="round-btn space-back" aria-label="Wróć do mapy">
        <svg viewBox="0 0 100 100" aria-hidden="true" stroke="#234a92" stroke-linejoin="round" stroke-width="5">
          <path d="M7 39L42 9V26C77 25 94 44 91 84Q74 55 42 57V74Z" fill="#58bfff"/>
          <path d="M19 39L35 25M49 34Q68 34 78 47" fill="none" stroke="#adf3ff" stroke-linecap="round"/>
        </svg>
      </button>
      <div class="space-story">
        <button class="round-btn space-replay" aria-label="Posłuchaj jeszcze raz">${ICON.speaker}</button>
        <div class="space-caption">
          <div class="space-fact" aria-live="polite"></div>
          <div class="space-dots" aria-hidden="true">${'<i></i>'.repeat(lines.length - 1)}</div>
        </div>
        <button class="round-btn space-next" aria-label="Następna ciekawostka">
          <svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
            <path d="M35 17L70 50L35 83" stroke="#813e32" stroke-width="27"/>
            <path d="M35 17L70 50L35 83" stroke="#fff9df" stroke-width="15"/>
          </svg>
        </button>
      </div>
      ${onPlay ? `<button class="round-btn space-play" aria-label="Zagraj">
        <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M25 14Q25 4 35 10L92 44Q101 50 92 56L35 90Q25 96 25 86Z" fill="#fff9df"/></svg>
        ${badgeSVG(stop)}
      </button>` : ''}
      ${onLand ? `<button class="round-btn space-land" aria-label="Wróć na wyspę">${ICON.home}</button>` : ''}
    </div>
  </div>`);
  const planets = [...visit.querySelectorAll('.planet-order button')];
  let lights = [];
  const dark = () => { lights.forEach((light) => light.cancel()); lights = []; };
  /** The planets light up one by one as they are named, and go dark together when the last one has been. */
  async function chant() {
    let mine = [];
    await say(PLANET_CHANT, () => {
      mine = lights = PLANET_CHANT_AT.map((at, i) => planets[i + 1].querySelector('i').animate(
        [{}, { transform: 'scale(2.3)', offset: 0.4 }, { transform: 'scale(1.5)', boxShadow: '0 0 0 .06em #fff3b8, 0 0 .3em .14em #ffc93c' }],
        { delay: at * 1000, duration: 700, fill: 'forwards' }));
    });
    await Promise.all(mine.map((light) => light.finished)).catch(() => {});
    if (mine === lights) dark();
  }
  planets.forEach((button, i) => {
    press(button, () => {
      const kind = orbit[i];
      dark();
      if (kind === 'sun') chant();
      else say(PLANET_ORDER_LINES[kind]);
      button.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 600 });
    });
  });
  press(visit.querySelector('.space-back'), onBack);
  press(visit.querySelector('.space-replay'), () => { dark(); onReplay(); });
  const next = visit.querySelector('.space-next');
  press(next, onNext);
  if (onPlay) press(visit.querySelector('.space-play'), onPlay);
  if (onLand) press(visit.querySelector('.space-land'), onLand);
  hud.append(visit);
  const caption = visit.querySelector('.space-fact');
  const dots = visit.querySelectorAll('.space-dots i');
  function fact(index) {
    dark();
    caption.textContent = lines[index];
    dots.forEach((dot, i) => dot.classList.toggle('on', i + 1 === index));
    if (index === lines.length - 1) {
      visit.classList.add('last-fact');
      next.setAttribute('aria-label', leads?.label ?? 'Zakończ i wróć do mapy');
      next.innerHTML = ICON[leads?.icon ?? 'check'];
    }
  }
  fact(1);
  return { fact, remove: () => visit.remove() };
}

export function spaceHud(options) {
  const { onHome, onBack, onScope, scope, visiting, suggested, backIcon = '🚀', stop, area = 'space' } = options;
  clear();
  const hud = el(`<div class="space-hud in-${area}">
    <div class="topbar"><button class="round-btn space-home hold" aria-label="Do domu (przytrzymaj)">${ICON.home}${RING}</button>
    <button class="round-btn space-parent hold" aria-label="${PARENT_HOLD.label}" title="${PARENT_HOLD.label}">${ICON.paw()}${RING}</button></div>
    ${visiting && !stop ? `<button class="round-btn space-back" aria-label="Wróć do mapy">${backIcon}</button>`
      : !visiting && onScope ? `<button class="round-btn space-telescope${suggested ? ' suggested' : ''}" aria-label="${scope.label}">${ICON[scope.icon]}</button>` : ''}
  </div>`);
  const cancelHome = holdToLeave(hud.querySelector('.space-home'), onHome);
  const cancelParent = holdToLeave(hud.querySelector('.space-parent'), () => onParent?.(), PARENT_HOLD.ms);
  cancelHold = () => { cancelHome(); cancelParent(); };
  ui.append(hud);
  if (stop) return visitCard(hud, options);
  if (visiting) press(hud.querySelector('.space-back'), onBack);
  else if (onScope) press(hud.querySelector('.space-telescope'), onScope);
  if (options.labels) return spaceMap(hud, options);
}

/** The horn at the pier: one big button, then the boat sails. */
export function boatHud() {
  clear();
  const hud = el('<div class="launch-hud"></div>');
  ui.append(hud);
  return {
    start(onStart) {
      const button = el('<button class="boat-horn" aria-label="Zatrąb!">📯</button>');
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        button.remove();
        onStart();
      }, { once: true });
      hud.append(button);
    },
    remove() { hud.remove(); },
  };
}

export function launchHud({ onNumber } = {}) {
  clear();
  const hud = el('<div class="launch-hud"><button class="rocket-countdown" aria-live="off"></button></div>');
  ui.append(hud);
  const count = hud.querySelector('.rocket-countdown');
  const bounce = () => count.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], 180);
  count.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (freshTap(e)) answer(() => onNumber?.(), { sounds: soundsStarted, tick: sfx.tick, bounce });
  });
  return {
    number(n) {
      count.textContent = n;
      count.classList.remove('lit');
      void count.offsetWidth;
      count.classList.add('lit');
    },
    start(onStart) {
      count.textContent = '';
      const button = el('<button class="rocket-start">START</button>');
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        button.remove();
        onStart();
      }, { once: true });
      hud.append(button);
    },
    remove() { hud.remove(); },
  };
}
let onParent = null;
/** What a long press on the badge shelf opens (main.js). */
export function setParentOpener(fn) { onParent = fn; }

export function missionHud({ rounds, level = 1, total = 3, bubbleAt = 'middle', onHome }) {
  clear();
  const top = el(`<div class="topbar">
      <button class="round-btn home hold" aria-label="Home (hold)">${ICON.home}${RING}</button>
      <div class="paws">${Array.from({ length: rounds }, () => `<span class="paw">${ICON.paw()}</span>`).join('')}</div>
      <span class="spacer">${starsHTML(level, 'small', total)}</span>
    </div>`);
  cancelHold = holdToLeave(top.querySelector('.home'), onHome);
  ui.append(top);
  ui.append(el(`<button class="bubble hidden ${bubbleAt}" aria-label="Say again"></button>`));
}

/** The mission got shorter (or longer): redraw the paws, keeping the ones already earned. */
export function setRounds(n) {
  const paws = ui.querySelector('.paws');
  if (!paws) return;
  const on = paws.querySelectorAll('.paw.on').length;
  paws.innerHTML = Array.from({ length: n }, (_, i) => `<span class="paw${i < on ? ' on' : ''}">${ICON.paw()}</span>`).join('');
}

export function setProgress(done) {
  ui.querySelectorAll('.paw').forEach((p, i) => {
    const on = i < done;
    if (on && !p.classList.contains('on')) { p.classList.add('on', 'just'); setTimeout(() => p.classList.remove('just'), 600); }
    if (!on) p.classList.remove('on');
  });
}

/**
 * The speech bubble. Tapping it repeats the question.
 *  big: glyph, dots: number of dots (under the glyph, or alone if big is empty)
 *  pic: emoji picture clue, word + at: a whole word with one letter lit, seq: "3 → ?"
 */
export function bubble({ big = '', pic = '', dots = 0, dice = false, word = '', at = -1, done = at, seq = null, onTap, passthrough = false }) {
  const b = ui.querySelector('.bubble');
  if (!b) return;
  const pips = dice && DICE[dots];
  const dotRow = !dots ? '' : pips
    ? `<span class="dots dice ${big ? '' : 'solo'}">${Array.from({ length: 9 }, (_, k) => (pips.includes(k) ? '<i></i>' : '<b></b>')).join('')}</span>`
    : `<span class="dots ${big ? '' : 'solo'}">${'<i></i>'.repeat(dots)}</span>`;
  let main = '';
  if (word) main = `<span class="word">${[...word].map((c, i) => `<b class="${i === at ? 'lit' : (Array.isArray(done) ? done.includes(i) : i < done) ? 'done' : ''}">${c}</b>`).join('')}</span>`;
  else if (seq) main = `<span class="big seq">${seq[0]}<em>${seq[1] || '➜'}</em><span class="q">?</span></span>`;
  else if (big || dots) main = `<span class="big">${big}${dotRow}</span>`;
  b.innerHTML = `${main}${pic ? `<span class="pic">${pic}</span>` : ''}<span class="spk">${ICON.speaker}</span>`;
  b.classList.remove('hidden', 'pop', 'nudge');
  b.classList.toggle('passthrough', passthrough);
  void b.offsetWidth;
  b.classList.add('pop');
  b.onpointerdown = () => { tappedBeside(); sfx.pop(); onTap?.(); };
}
/** The question is waiting: the bubble bounces (no words). */
export function nudgeBubble() {
  const b = ui.querySelector('.bubble');
  if (!b) return;
  b.classList.remove('nudge');
  void b.offsetWidth;
  b.classList.add('nudge');
}

export function hideBubble() { ui.querySelector('.bubble')?.classList.add('hidden'); }

/** No tap for this long after "Jeszcze raz czy na wyspę?": back to the island by itself. */
export const CELEBRATION_IDLE_MS = 10000;
/** A tap on the celebration's buttons this soon is left over from her last answer: felt, not obeyed. */
const CELEBRATION_GUARD_MS = 1500;

/** won: she won a star or a new badge (rays and confetti); otherwise the badge and her stars simply come up. */
export function celebrate({ kind, level = 1, total = 3, gained = 0, won = true, onHome, onAgain, talk = null }) {
  clear();
  const c = el(`<div class="celebrate${won ? '' : ' calm'}" data-kind="${kind}">
      ${won ? '<div class="rays"></div>' : ''}
      <div class="big-badge"><div class="flip">${badgeSVG(kind)}</div>${starsHTML(level, '', total, gained)}</div>
      <div class="actions">
        <button class="round-btn huge again" aria-label="Play again">${ICON.again}</button>
        <button class="round-btn huge home" aria-label="Home">${ICON.home}</button>
      </div>
    </div>`);
  let timer = null, done = false;
  const live = () => !done && c.isConnected; // (a new scene clears the HUD)
  const leave = (fn) => { if (!live()) return; done = true; clearTimeout(timer); window.removeEventListener('pointerdown', rearm, true); fn(); };
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => leave(onHome), CELEBRATION_IDLE_MS); };
  function rearm() { if (live()) arm(); else window.removeEventListener('pointerdown', rearm, true); } // any tap: she is still here
  let ready = false;
  setTimeout(() => { ready = true; }, CELEBRATION_GUARD_MS);
  const button = (selector, go) => {
    const b = c.querySelector(selector);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (ready) { sfx.pop(); leave(go); } else { sfx.tick(); bounce(b); }
    });
  };
  button('.again', onAgain);
  button('.home', onHome);
  ui.append(c);
  if (won) confetti();
  (talk || later(gained ? 8500 : 5500))
    .then(() => { if (!live()) return; c.classList.add('asking'); return say(PLACES[kind].area === 'space' ? T.againOrSpace() : PLACES[kind].area === 'sea' ? T.againOrSea() : T.againOrIsland()); })
    .then(() => { if (!live()) return; arm(); window.addEventListener('pointerdown', rearm, true); });
}

export function confetti(n = 110) {
  const colors = ['#ef4444', '#f59e0b', '#fde047', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];
  const layer = el(`<div class="confetti"></div>`);
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.9 + 's';
    p.style.animationDuration = 2.2 + Math.random() * 2 + 's';
    p.style.setProperty('--spin', (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 720) + 'deg');
    if (i % 3 === 0) p.classList.add('round');
    layer.append(p);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 5200);
}

// ---------- elevator panel (The Lookout) ----------
/** Real-elevator style panel: floor display + a button per floor (1 at the bottom). */
export function liftPanel({ floors, onPress }) {
  ui.querySelector('.lift')?.remove();
  const cols = floors > 4 ? 2 : 1;
  const order = [];
  for (let f = floors; f >= 1; f -= cols) for (let c = cols - 1; c >= 0; c--) if (f - c >= 1) order.push(f - c);
  const p = el(`<div class="lift cols-${cols}">
      <div class="lift-display"><span class="arrow"></span><b>0</b></div>
      <div class="lift-buttons">${order.map((f) => `<button class="lift-btn" data-floor="${f}" aria-label="${f}">${f}</button>`).join('')}</div>
    </div>`);
  p.querySelectorAll('.lift-btn').forEach((b) => b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (freshTap(e)) answer(() => onPress(Number(b.dataset.floor), b), { sounds: soundsStarted, tick: sfx.tick, bounce: () => bounce(b) });
  }));
  ui.append(p);
  const btn = (f) => p.querySelector(`.lift-btn[data-floor="${f}"]`);
  return {
    light(f) { btn(f)?.classList.add('lit'); },
    clear() { p.querySelectorAll('.lift-btn').forEach((b) => b.classList.remove('lit', 'hint')); },
    show(f, dir = 0) { p.querySelector('.lift-display b').textContent = f; p.querySelector('.arrow').textContent = dir > 0 ? '▲' : dir < 0 ? '▼' : ''; },
    nope(f) { const b = btn(f); if (!b) return; b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); },
    hint(f) { btn(f)?.classList.add('hint'); },
    remove() { p.remove(); },
  };
}
