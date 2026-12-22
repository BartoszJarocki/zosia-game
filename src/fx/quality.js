// Is this device fast enough for the effects it has? Pure (no timers, no DOM), so it is testable.
// Only frames the engine renders at full rate count: when nothing moves it renders 30 fps on purpose
// (engine.js), and those frames say nothing about the device.

const WINDOW_S = 3;  // judge every 3 s of full-rate frames
const SLOW_FPS = 42; // under this: step down
const FAST_FPS = 57; // over this two windows in a row: step up

// What is stored → the tier it draws, where a slow or a fast verdict moves it, and (newDay) what it becomes on the first
// start of a new day. Within a day no path returns to a value it has left, so no device goes up and down for ever.
// From low the only way up that day is one climb to sharp. Low Power Mode or a hot iPad looks like a slow device, so a
// new day lets a device that fell try one step up again, never back to high.
// sharp: the full-resolution picture without effects, for a device too slow for them.
export const QUALITY = {
  high: { tier: 'high', slow: 'medium-locked' },
  medium: { tier: 'medium', slow: 'sharp', fast: 'high' },
  sharp: { tier: 'sharp', slow: 'low', fast: 'medium-locked' },
  low: { tier: 'low', fast: 'sharp-final' },
  'medium-locked': { tier: 'medium', slow: 'sharp-locked' },
  'sharp-locked': { tier: 'sharp', slow: 'low', newDay: 'sharp' },
  'sharp-final': { tier: 'sharp', slow: 'low-final', newDay: 'sharp' },
  'low-final': { tier: 'low', newDay: 'low' },
  'low-locked': { tier: 'low', fast: 'sharp-final' }, // (only stored by versions without sharp)
};

export const createWatch = () => ({ frames: 0, seconds: 0, fastWindows: 0 });

/**
 * One rendered frame, dt seconds after the one before. full: this frame and the one before were both
 * rendered at full rate. Returns 'slow' or 'fast' when a verdict is due, else null.
 */
export function judgeFrame(w, dt, full) {
  if (!full) return null;
  w.frames++;
  w.seconds += dt;
  if (w.seconds < WINDOW_S) return null;
  const fps = w.frames / w.seconds;
  w.frames = 0;
  w.seconds = 0;
  if (fps < SLOW_FPS) { w.fastWindows = 0; return 'slow'; }
  if (fps > FAST_FPS) { if (++w.fastWindows < 2) return null; w.fastWindows = 0; return 'fast'; }
  w.fastWindows = 0;
  return null;
}

const HITCH_S = 0.5; // a longer frame is a scene being built or the page being away, not a frame rate

export const createRate = () => ({ frames: 0, seconds: 0 });

/**
 * The frame rate the grown-ups' page shows. seconds: the real time since the frame before (the verdicts' dt is capped
 * by the engine, so it cannot say how slow a device is). Returns the rate of each full-rate window, else null.
 */
export function measureRate(r, seconds, full) {
  if (!full || seconds > HITCH_S) return null;
  r.frames++;
  r.seconds += seconds;
  if (r.seconds < WINDOW_S) return null;
  const fps = r.frames / r.seconds;
  r.frames = 0;
  r.seconds = 0;
  return fps;
}
