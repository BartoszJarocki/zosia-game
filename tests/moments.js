/** Returns a function that lets a moment pass: her next try then comes after the gap in which a "no" is not started again. */
export function moments(t) {
  const real = performance.now.bind(performance);
  let skipped = 0;
  t.mock.method(performance, 'now', () => real() + skipped);
  return () => { skipped += 2000; };
}
