import type { Emit } from './events.ts';
import { findPlayer } from './scouting.ts';
import { finishMatch, startMatch } from './season.ts';
import { sponsorRate } from './selectors.ts';
import type { GameState } from './state.ts';

/**
 * Move the game forward by a whole number of beats (seconds).
 *
 * This is the only way time passes. Calling it once with 86,400 or 86,400 times
 * with 1 gives exactly the same save, so being offline is literally the same as
 * having left the game open. The tests hold it to that.
 */
export function advance(state: GameState, beats: number, emit: Emit = () => {}): void {
  let left = Math.floor(beats);
  while (left > 0) {
    const due = Math.min(state.match ? state.match.endsAt : state.nextMatchAt, state.scouting.nextFindAt);
    const step = Math.min(left, Math.max(0, due - state.beat));

    // Added beat by beat on purpose: one big multiplication would round
    // differently and quietly break the promise above.
    const rate = sponsorRate(state);
    for (let i = 0; i < step; i++) {
      state.cash += rate;
      state.career.earned += rate;
    }
    state.beat += step;
    left -= step;

    if (state.match && state.beat >= state.match.endsAt) finishMatch(state, emit);
    if (!state.match && state.beat >= state.nextMatchAt) startMatch(state);
    if (state.beat >= state.scouting.nextFindAt) findPlayer(state, emit);
  }
}
