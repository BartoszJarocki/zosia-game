import './style.css';
import { setStage, getStage, camera } from './engine.js';
import { unlockAudio, sfx, hush } from './audio.js';
import { pawWipe, wiping } from './fx/transition.js';
import { mayUpdateNow } from './app-update.js';
import * as ui from './ui.js';
import { Hub } from './scenes/hub.js';
import { LettersMission } from './scenes/letters.js';
import { CountingMission } from './scenes/counting.js';
import { ConesMission } from './scenes/cones.js';
import { NameMission } from './scenes/name.js';
import { BalloonsMission } from './scenes/balloons.js';
import { StonesMission } from './scenes/stones.js';
import { LookoutMission } from './scenes/lookout.js';
import { DeliveryMission } from './scenes/delivery.js';
import { PicnicMission } from './scenes/picnic.js';
import { GarageMission } from './scenes/garage.js';
import { MoonMission } from './scenes/moon.js';
import { MarsMission } from './scenes/mars.js';
import { SaturnMission } from './scenes/saturn.js';
import { BlackHoleMission } from './scenes/blackhole.js';
import { PlutoMission } from './scenes/pluto.js';
import { StarsMission } from './scenes/stars.js';
import { MercuryMission } from './scenes/mercury.js';
import { VenusMission } from './scenes/venus.js';
import { TelescopeMission } from './scenes/telescope.js';
import { BinocularsMission } from './scenes/binoculars.js';
import { JupiterMission } from './scenes/jupiter.js';
import { CometMission } from './scenes/comet.js';
import { LighthouseMission } from './scenes/lighthouse.js';
import { ShallowsMission } from './scenes/shallows.js';
import { ReefMission } from './scenes/reef.js';
import { PortMission } from './scenes/port.js';
import { resetProgress, recordVisit } from './progress.js';
import { allSegments } from './lang/pl.js';
import { LEVELS, ALL_LETTERS } from './levels/data.js';
import { learning } from './learning/events.js';
import { startSession, getSession, dev } from './session/session.js';
import { takeDevNext } from './parent/next.js';
import { GAMES, PLACES, homeArea } from './places.js';

/** Developer tools asked for something on the next trip to the island. */
function applyDevNext() {
  const next = takeDevNext();
  if (!next) return;
  if (next === 'finale') { const s = getSession(); s.targetMissions = s.missionsCompleted; } // the alarm sounds now
  else dev.suggestOnce = { 'lost-kitten': 'letters', 'balloons-escaping': 'balloons' }[next] || null;
}

/** The grown-ups' page over the game (from the badge shelf); back to the current area when it closes. */
async function openParentPage() {
  hush();
  const { showParentView } = await import('./parent/view.js');
  showParentView({ onClose: (e) => { e?.target?.closest('.parent-view')?.remove(); applyDevNext(); game.home(); } });
}
import { registerSW } from 'virtual:pwa-register';

// Offline + installable. A new version is switched in only where it cannot interrupt her (see mayUpdateNow).
// She taps play at once, often before the browser has even looked for a new version, so the app looks at launch
// and the paw waits while a new version downloads (once per update, at most 20 s). The home-screen app is
// suspended rather than closed, so it also looks every time it comes back to the front.
let started = false, waitForUpdate = null, registration = null, newVersionWaiting = false;
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() { // (one that arrived mid-mission goes in once she is back on the island)
    if (!newVersionWaiting) setInterval(switchWhenSafe, 2000);
    newVersionWaiting = true;
    switchWhenSafe();
  },
  onRegisteredSW(_, r) {
    registration = r;
    if (!r || !navigator.serviceWorker.controller) return; // (the very first install never holds her up)
    const check = r.update().then(() => {
      const w = r.installing;
      if (w) return new Promise((failed) => w.addEventListener('statechange', () => w.state === 'redundant' && failed()));
    }).catch(() => {}); // (offline)
    waitForUpdate = Promise.race([check, new Promise((giveUp) => setTimeout(giveUp, 20000))]);
    check.then(() => { waitForUpdate = null; });
  },
});

function switchWhenSafe() {
  const stage = getStage();
  const busy = wiping() || !!stage?.busy || !!document.querySelector('.parent-view');
  if (newVersionWaiting && mayUpdateNow({ started, onIsland: stage instanceof Hub, busy })) updateSW(true); // (reloads into it)
}

function lookForNewVersion() { if (!document.hidden) registration?.update().catch(() => {}); }
document.addEventListener('visibilitychange', lookForNewVersion);
window.addEventListener('pageshow', lookForNewVersion);

const MISSIONS = {
  letters: LettersMission, balloons: BalloonsMission, name: NameMission,
  cones: ConesMission, stones: StonesMission, counting: CountingMission, lookout: LookoutMission,
  delivery: DeliveryMission, picnic: PicnicMission, garage: GarageMission,
  mercury: MercuryMission, venus: VenusMission, moon: MoonMission, mars: MarsMission, jupiter: JupiterMission, saturn: SaturnMission, pluto: PlutoMission, blackhole: BlackHoleMission, comet: CometMission, stars: StarsMission, telescope: TelescopeMission, lighthouse: LighthouseMission, shallows: ShallowsMission, reef: ReefMission, port: PortMission, binoculars: BinocularsMission,
};
for (const kind of GAMES) {
  if (!MISSIONS[kind]) throw new Error(`Missing scene for ${kind}`);
}

const MAPS = {
  space: () => import('./scenes/space.js').then((m) => m.Space),
  sea: () => import('./scenes/bay.js').then((m) => m.Bay),
};

const game = {
  hub({ greet = false } = {}) {
    hush();
    return pawWipe(() => { setStage(new Hub(game, { greet })); ui.hubHud(); });
  },
  home() {
    const stage = getStage();
    const area = homeArea(stage);
    return MAPS[area] ? game.map(area, { at: stage.at || stage.kind }) : game.hub();
  },
  async map(area, { launch = false, at } = {}) {
    const Stage = await MAPS[area]();
    hush();
    return pawWipe(() => setStage(new Stage(game, { launch, at })));
  },
  startMission(kind) {
    hush();
    const at = getStage()?.at;
    return pawWipe(() => {
      const mission = new MISSIONS[kind](game);
      if (at && PLACES[kind].stop === false) mission.at = at; // (no stop of its own: the way back leads to where she was)
      setStage(mission);
      recordVisit(kind); // (here, not before the wipe: a start asked for while a wipe runs does not happen)
    });
  },
};

ui.setParentOpener(openParentPage);

// iOS: stop pinch-zoom / double-tap zoom / rubber-banding.
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.parent-view')) e.preventDefault(); }, { passive: false }); // the parent page scrolls

async function boot() {
  // 3D letters are drawn with the Fredoka font, so wait for it (but never hang).
  try { await Promise.race([Promise.all([document.fonts.load('700 100px Fredoka'), document.fonts.load('500 40px Fredoka')]), new Promise((r) => setTimeout(r, 2500))]); } catch {}

  const jump = location.hash.slice(1);
  if (jump === 'reset') { resetProgress(); try { localStorage.removeItem('pup-patrol-badges'); } catch {} location.hash = ''; }
  // #parent: read-only progress page for grown-ups (no 3D running behind it)
  if (jump === 'parent') {
    ui.clear();
    const { showParentView } = await import('./parent/view.js');
    showParentView({ onClose: () => { location.hash = ''; location.reload(); } });
    return;
  }

  // The hub slowly orbits behind the start button; a tap unlocks sound + speech.
  setStage(new Hub(game, { silent: true }));
  ui.showStart(async () => {
    unlockAudio(); // (iOS allows sound only inside her tap, so before any waiting)
    if (waitForUpdate) { ui.startBusy(); await waitForUpdate; } // (a finished download reloads the page before this)
    started = true;
    startSession();
    applyDevNext();
    sfx.bark();
    game.hub({ greet: true });
  });

  // Debug shortcuts: #letters, #balloons, #name, #cones, #stones, #counting, #lookout, #delivery, #picnic, #garage, #mercury, #venus, #avatar (and #parent, #reset above)
  if (MISSIONS[jump]) { ui.clear(); setStage(new MISSIONS[jump](game)); }
  if (jump === 'space') window.addEventListener('pointerdown', unlockAudio, { capture: true, once: true });
  if (jump === 'space' || jump === 'launch') await game.map('space', { launch: jump === 'launch' });
  if (jump === 'avatar') import('./scenes/avatar.js').then((m) => { ui.clear(); setStage(new m.AvatarStage()); });
}
boot();

// Handy for poking at the game from the browser console.
window.__pup = { game, getStage, camera, learning, session: () => getSession(), dev, allSegments: () => allSegments(LEVELS, ALL_LETTERS) };
// ?learnlog: print every learning event to the console (for checking what the game records)
if (/[?&]learnlog/.test(location.search)) learning.subscribe((e) => console.info('[learn]', e.mission, e.skill, e.item, e.correct ? (e.firstTry ? 'right first try' : 'right') : e.errorType, `${e.latencyMs}ms`, `help ${e.assistLevel}`, e));
