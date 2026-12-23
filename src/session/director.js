// Session director: one play session = a couple of short missions → the Lookout as the finale → free play.
// Pure (no timers, no DOM, no storage), so it is testable. src/session/session.js wires it into the game.
//
//   mission  (fewer than targetMissions done)   the hub suggests a place, alternating letters / numbers
//   finale   (enough done)                      the hub suggests the Lookout
//   free     (finale done, or wound down early)  no more suggestions: she plays whatever she likes
//
// Suggestions never lock anything: any place can be tapped at any time.

import { PLACES } from '../places.js';

export const SESSION = Object.freeze({
  targetMissions: 2,                 // regular missions before the finale (start conservatively)
  finale: 'lookout',
  recentLimit: 20,                   // how many recent answers to keep for fatigue checks (Phase 6)
  newSessionAfterMs: 15 * 60 * 1000, // this long without playing = a new session next time
});

/** Letter games and number games, for variety. */
export const DOMAIN = Object.fromEntries(
  Object.entries(PLACES).map(([kind, place]) => [kind, place.domain]),
);

/**
 * @typedef {object} SessionState
 * @property {number} id / startedAt / lastActiveAt   epoch ms
 * @property {number} missionsCompleted   regular missions finished (the finale doesn't count)
 * @property {number} targetMissions
 * @property {string[]} completed         every mission finished, in order (finale included)
 * @property {number[]} recentLatency     ms, correct answers
 * @property {number[]} recentAssistLevels  help level of correct answers
 * @property {string[]} recentErrors      errorType of the other events
 * @property {Array<object>} recentQuestions  one record per solved question: mission, latencyMs, assist, and what
 *                                     happened before it (wrongChoice, overTap, timeout, missTap, replays)
 * @property {{ latency: Record<string, number[]>, assist: number[] }} baseline  how she started: the latency of her
 *                                     first few answers in each mission, the help of her first few in the session
 * @property {boolean} finaleTriggered    the hub has called for the finale
 * @property {boolean} finaleDone
 * @property {boolean} endedEarly         wound down because she seemed tired (Phase 6)
 * @property {string[]} launched          the areas whose whole launch she has seen (the rocket, the boat)
 */
export function createSession(now, { targetMissions = SESSION.targetMissions } = {}) {
  return {
    id: now, startedAt: now, lastActiveAt: now,
    missionsCompleted: 0, targetMissions, completed: [],
    recentLatency: [], recentAssistLevels: [], recentErrors: [],
    recentQuestions: [], baseline: { latency: {}, assist: [] }, pending: blankQuestion(),
    finaleTriggered: false, finaleDone: false, endedEarly: false, launched: [],
  };
}

/** The first trip of a session to an area (space, sea) shows the whole launch; a later one goes straight to START. */
export const firstTrip = (s, area) => !s.launched?.includes(area);

/** She has seen this area's whole launch. */
export function noteTrip(s, area) {
  if (firstTrip(s, area)) (s.launched ||= []).push(area);
  return s;
}

const blankQuestion = () => ({ wrongChoice: 0, overTap: 0, timeout: 0, missTap: 0, replays: 0 });
const BASELINE = 4; // answers

/** Long enough without playing that the next play is a new session. */
export function isStale(s, now, { newSessionAfterMs = SESSION.newSessionAfterMs } = {}) {
  return !s || now - s.lastActiveAt > newSessionAfterMs;
}

const push = (list, v, limit) => { list.push(v); if (list.length > limit) list.splice(0, list.length - limit); };

/** Fold one learning event into the session's recent history. */
export function noteEvent(s, ev, { limit = SESSION.recentLimit } = {}) {
  if (ev.at) s.lastActiveAt = Math.max(s.lastActiveAt, ev.at);
  s.pending ||= blankQuestion();
  if (ev.correct) {
    push(s.recentLatency, ev.latencyMs, limit);
    push(s.recentAssistLevels, ev.assistLevel, limit);
    push(s.recentQuestions, { ...s.pending, mission: ev.mission, latencyMs: ev.latencyMs, assist: ev.assistLevel }, limit);
    const latency = (s.baseline.latency[ev.mission] ||= []);
    if (latency.length < BASELINE) latency.push(ev.latencyMs);
    if (s.baseline.assist.length < BASELINE) s.baseline.assist.push(ev.assistLevel);
    s.pending = blankQuestion();
  } else if (ev.errorType) {
    push(s.recentErrors, ev.errorType, limit);
    if (ev.errorType in s.pending) s.pending[ev.errorType]++;
  }
  return s;
}

/** She asked to hear the question again (tapped the bubble). */
export function noteReplay(s) {
  (s.pending ||= blankQuestion()).replays++;
  return s;
}

/** She seems to be getting tired: the finale comes after the current mission. */
export function shorten(s) {
  if (nextStep(s) === 'mission') s.targetMissions = Math.min(s.targetMissions, s.missionsCompleted + 1);
  return s;
}

/** Time to stop: after the current mission it's a gentle goodbye, then free play (no more suggestions). */
export function windDown(s) {
  if (!s.finaleDone) s.endedEarly = true;
  return s;
}

/**
 * How the session ends on the island (asked on every visit; a new session starts fresh):
 *   'thanks'     the finale is done: thank her once (and a "Misja w domu"), then free play
 *   'goodnight'  wound down early: a goodnight at the Lookout, once
 *   'asleep'     after the goodnight: the island sleeps until she taps a place (that starts a new session)
 *   null         no ending yet, or free play after the thanks
 */
export function ending(s) {
  if (s.endedEarly) return s.goodbyeSaid ? 'asleep' : 'goodnight';
  return s.finaleDone && !s.goodbyeSaid ? 'thanks' : null;
}

/** The hub has said its thanks or goodnight. */
export function sayGoodbye(s) {
  s.goodbyeSaid = true;
  return s;
}

/** Where the session is: 'mission' | 'finale' | 'free'. */
export function nextStep(s) {
  if (s.finaleDone || s.endedEarly) return 'free';
  return s.missionsCompleted >= s.targetMissions ? 'finale' : 'mission';
}

/** The hub is calling for the finale. */
export function callFinale(s) {
  if (nextStep(s) === 'finale') s.finaleTriggered = true;
  return s;
}

/**
 * A mission finished (badge earned). The Lookout counts as the finale only once it is due;
 * played earlier it is an ordinary mission. Returns { finale } (true = the session's finale just ended).
 */
export function completeMission(s, kind, now) {
  const finale = kind === SESSION.finale && nextStep(s) === 'finale';
  s.completed.push(kind);
  s.lastActiveAt = Math.max(s.lastActiveAt, now);
  if (finale) { s.finaleDone = true; s.finaleTriggered = true; } else s.missionsCompleted++;
  return { finale };
}

/**
 * Which place the hub should gently suggest next (or null in free play).
 * Prefers places not played yet this session, and a letter game after a number game (and back).
 * The Lookout is one of the places too, but not as the last mission before the finale: no two rides in a row.
 */
export function suggestNext(s, kinds, rng = Math.random) {
  const step = nextStep(s);
  if (step === 'free') return null;
  if (step === 'finale') return kinds.includes(SESSION.finale) ? SESSION.finale : null;
  const finaleNext = s.missionsCompleted + 1 >= s.targetMissions;
  const pool = finaleNext ? kinds.filter((k) => k !== SESSION.finale) : kinds;
  const last = s.completed.at(-1);
  const fresh = pool.filter((k) => !s.completed.includes(k));
  let cands = fresh.length ? fresh : pool.filter((k) => k !== last);
  if (last && DOMAIN[last]) {
    const other = cands.filter((k) => DOMAIN[k] && DOMAIN[k] !== DOMAIN[last]);
    if (other.length) cands = other;
  }
  if (!cands.length) cands = pool;
  return cands.length ? cands[Math.floor(rng() * cands.length)] : null;
}

/**
 * The second suggestion of a sitting is a trip, so that she finds the games in space and at sea: the rocket, or the
 * harbour when her last sitting went to space. Null at any other time, once she has been on a trip in this sitting,
 * and when she seems tired. saved: the sittings on this device (progress.sessions.recent), this one perhaps among
 * them. trip: the last sitting that travelled (progress.getLastTrip), which is not saved if she finished no game.
 */
export function suggestTrip(s, saved = [], trip = null) {
  if (nextStep(s) !== 'mission' || s.missionsCompleted !== 1) return null;
  if (s.launched?.length || (s.attention && s.attention.state !== 'ok')) return null;
  const played = saved.findLast((x) => x.id !== s.id);
  const wasInSpace = trip && !(played?.id > trip.id)
    ? trip.areas?.includes('space')
    : played?.missions?.some((kind) => PLACES[kind]?.area === 'space');
  return wasInSpace ? 'harbour' : 'rocket';
}

/** What gets saved about a session (progress.sessions.recent). */
export function summary(s) {
  const changes = Object.values(s.changes || {})
    .filter((c) => Math.abs(c.to - c.from) >= 0.01)
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))
    .slice(0, 10);
  return { id: s.id, startedAt: s.startedAt, endedAt: s.lastActiveAt, missions: [...s.completed], finale: s.finaleDone, ...(s.endedEarly ? { early: true } : {}), ...(changes.length ? { changes } : {}) };
}
