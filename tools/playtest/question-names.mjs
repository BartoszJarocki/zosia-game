/**
 * The player's numbers for the questions it has seen (window.__qid), and the questions themselves (window.__asked),
 * read again once they have closed. A question is one object for as long as it is open, but the game can start its
 * clock again (the Telescope tells a fact first), so openedAt is no name for it. kid.mjs runs this inside the page:
 * it uses nothing from outside itself.
 */
export function numberQuestions(page = window) {
  const asked = (page.__asked = []);
  page.__qid = (q) => {
    if (!asked.includes(q)) asked.push(q);
    return asked.indexOf(q);
  };
}
