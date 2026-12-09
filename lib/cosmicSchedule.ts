// When cosmic events play in the app (components/background/cosmos/CosmicDirector.tsx): one turns up on its own
// within the first minute, then one every 10 to 15 minutes after the last ended, in a shuffled order. The
// "cosmic event" button asks for one too, but no more than COSMIC_MAX may be playing or waiting at once, so
// clicking it again and again doesn't pile them up. Tested in scripts/checks/cosmicSchedule.ts.

/** At most this many events playing or waiting at once. */
export const COSMIC_MAX = 3;
/** A request for whichever event is next in the shuffle. */
export const ANY_EVENT = "any";
/** ms after the app opens until the first event plays on its own. */
export const FIRST_WAIT: [number, number] = [15_000, 60_000];
/** ms after an event ends until the next one plays on its own. */
export const NEXT_WAIT: [number, number] = [10 * 60_000, 15 * 60_000];

/** A random wait in [from, to) ms. */
export const waitMs = (rand: () => number, [from, to]: [number, number]) => from + rand() * (to - from);

/** The queue with one more request (an event id or ANY_EVENT) at the end, or null when COSMIC_MAX are already
 *  playing or waiting (`playing`: one is on screen now). */
export function enqueue(queue: string[], playing: boolean, request: string, max = COSMIC_MAX): string[] | null {
  return queue.length + (playing ? 1 : 0) < max ? [...queue, request] : null;
}

/** The next event from a shuffled bag: every id plays once before any plays again, and never the same one
 *  twice in a row (`last`). Returns the id and what is left in the bag. */
export function draw(bag: string[], ids: string[], rand: () => number, last: string | null) {
  let left = bag.filter((id) => ids.includes(id));
  if (!left.length) {
    left = [...ids];
    // a fresh bag: shuffle it, keeping the last one played away from the front
    for (let i = left.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [left[i], left[j]] = [left[j], left[i]];
    }
    if (left.length > 1 && left[0] === last) left.push(left.shift()!);
  }
  const [id, ...rest] = left;
  return { id, bag: rest };
}
