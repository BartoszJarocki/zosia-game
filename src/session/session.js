// The live play session (one per sitting): wires the pure director into the game.
// Starts on the start button (or after a long break), hears every learning event, and saves a short
// summary after each finished mission (progress.sessions).
import { CONFIG } from '../config.js';
import { learning } from '../learning/events.js';
import { recordSession, getSkills } from '../progress.js';
import { masteryBefore } from '../learning/mastery.js';
import { SESSION, createSession, isStale, noteEvent, noteReplay, completeMission, shorten, windDown, summary } from './director.js';
import { attention } from './attention.js';
import { eventById } from '../adventure/events.js';
import { completeEvent } from '../adventure/rewards.js';
import { seasonOf } from '../world/season.js';

const staleAfter = () => ({ newSessionAfterMs: (CONFIG.session?.newAfterMinutes ?? 15) * 60 * 1000 });
let current = null;

/**
 * Developer overrides (tests, #parent dev tools):
 *   suggest  a place to suggest next instead of the director's pick
 *   season   a season for the island and the bay instead of the date's
 */
export const dev = { suggest: null, suggestOnce: null, season: null };

/** The season outside now. */
export const seasonNow = () => dev.season || seasonOf(new Date());

/** A new session (the start button). */
export function startSession(now = Date.now()) {
  current = createSession(now, { targetMissions: CONFIG.session?.missions ?? SESSION.targetMissions });
  return current;
}

/** The current session; a long break (or none yet) starts a new one. */
export function getSession(now = Date.now()) {
  if (isStale(current, now, staleAfter())) startSession(now);
  return current;
}

/** A mission was finished. Returns { finale } (true = that was the session's finale). */
export function missionDone(kind, now = Date.now()) {
  const s = getSession(now);
  const result = completeMission(s, kind, now);
  recordSession(summary(s));
  // the hub's story for this place ("the kitten needs help") is resolved by doing that mission
  if (s.pendingEvent && eventById(s.pendingEvent)?.mission === kind) { completeEvent(s.pendingEvent); s.pendingEvent = null; }
  return result;
}

/** The openings (Mission.opening) she has heard to the end this sitting. A new session has none. */
export const heardOpening = (id) => Boolean(getSession().openings?.includes(id));
export function noteOpening(id) { (getSession().openings ||= []).push(id); }

/** She tapped the bubble to hear the question again. */
export function replayed() { noteReplay(getSession()); }

/**
 * How is she doing? Applies it to the session (tired → finale next; finish → wind down) and returns
 * 'ok' | 'tired' | 'finish'. 'finish' comes once a session, when it winds down ("Jeszcze tylko jedno!");
 * after that she plays on as if tired (nothing new), and the mission is not cut short again.
 */
export function checkAttention(now = Date.now()) {
  const s = getSession(now);
  if (s.endedEarly) return 'tired';
  const a = (s.attention = attention(s, CONFIG.attention));
  if (a.state === 'finish') windDown(s);
  else if (a.state === 'tired') shorten(s);
  if (a.state !== 'ok' && /[?&]learnlog/.test(globalThis.location?.search || '')) console.info('[attention]', a.state, a.score, a.factors);
  return a.state;
}

learning.subscribe((ev) => {
  const s = getSession(ev.at || Date.now());
  // (a wrong tap on the island may only mean she would rather hear about something else: it says nothing about how tired she is)
  if (ev.mission === 'island') s.lastActiveAt = Math.max(s.lastActiveAt, ev.at || 0); else noteEvent(s, ev);
  // what moved this session: mastery before the first answer (worked back from this answer) → now
  // (progress.js has already folded this event in: it subscribed first)
  const stat = getSkills()?.[ev.skill]?.[ev.item];
  if (!stat) return;
  const key = ev.skill + '|' + ev.item;
  const seen = (s.changes ||= {})[key];
  const before = seen ? seen.from : masteryBefore(stat, ev);
  s.changes[key] = { skill: ev.skill, item: ev.item, from: Math.round(before * 1000) / 1000, to: stat.mastery };
});
