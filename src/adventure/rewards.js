// World rewards: the only place that changes Adventure Bay's saved state.
// Owns duplicate prevention (world.js), milestone interpretation (world.js) and persistence (progress.js).
// Scenes never touch the world directly: missions report "finished", the hub reads and shows.
import { getSkills, getWorld, saveProgress } from '../progress.js';
import { knows } from '../learning/mastery.js';
import { WORDS } from '../config.js';
import { applyReward, milestoneRewards } from './world.js';
import { recordEvent } from './events.js';

/** Apply one reward by id ('kitten-2', 'bridge'…). Returns whether the world changed. */
export function applyWorldReward(id) {
  const w = getWorld();
  if (!applyReward(w, id)) return false;
  w.unseen.push(id); // the hub shows it next time
  saveProgress();
  return true;
}

/** A mission was finished. Returns the reward ids that changed the world. */
export function onMissionComplete(kind, { completions, finale = false } = {}) {
  return milestoneRewards(kind, { completions, finale }).filter(applyWorldReward);
}

/** A hub event's mission was done ('lost-kitten'…): remember it. */
export function completeEvent(id) {
  recordEvent(getWorld(), id);
  saveProgress();
}

/** She heard a fact about one of the island's living things ('cloud'…). Returns how many she had heard before. */
export function noteTold(kind) {
  const { told } = getWorld(), before = told[kind] || 0;
  told[kind] = before + 1;
  saveProgress();
  return before;
}

/** Every letter she has come to know by its name gets a flower in the garden. Returns the new ones. */
export function growGarden() {
  const { garden } = getWorld(), skills = getSkills();
  const fresh = Object.keys(WORDS).filter((l) => knows(skills, 'letterAudio', l) && !garden.includes(l));
  if (!fresh.length) return [];
  garden.push(...fresh);
  saveProgress();
  return fresh;
}

/** Rewards the hub hasn't shown yet (and forget them: they are being shown now). */
export function takeUnseen() {
  const w = getWorld();
  if (!w.unseen.length) return [];
  const ids = w.unseen.splice(0);
  saveProgress();
  return ids;
}
