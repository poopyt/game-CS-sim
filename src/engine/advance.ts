import { BALANCE } from '../balance/config.ts';
import { NORMAL_SPEED } from '../content/speeds.ts';
import type { Emit } from './events.ts';
import { fileReport, finishScouts, keepBestFind } from './scouting.ts';
import { finishMatch, startMatch } from './season.ts';
import { knows, sponsorRate } from './selectors.ts';
import { keepPace } from './speed.ts';
import type { GameState } from './state.ts';
import { prepareStep } from './tutorial.ts';

/**
 * Move the game forward by a whole number of beats (seconds).
 *
 * This is the only way time passes. Calling it once with 86,400 or 86,400 times
 * with 1 gives exactly the same save, and the tests hold it to that.
 *
 * `away` is for time when the game was closed. The same matches are played and
 * the same things get built, but money comes in more slowly. Nobody is watching,
 * so matches go at the normal speed.
 */
export function advance(state: GameState, beats: number, emit: Emit = () => {}, away = false): void {
  const pay = away ? BALANCE.time.awayPay : 1;
  const { scouting, career } = state;
  let left = Math.floor(beats);
  while (left > 0) {
    const speed = away ? NORMAL_SPEED : state.speed;
    keepPace(state, speed);
    const due = Math.min(
      state.match ? state.match.endsAt : state.nextMatchAt,
      scouting.nextReportAt,
      scouting.upgradeDoneAt ?? Infinity,
    );
    // After a change of speed, a match can be due between two beats.
    const step = Math.min(left, Math.max(0, Math.ceil(due) - state.beat));

    // Added beat by beat on purpose: one big multiplication would round
    // differently and quietly break the promise above.
    const rate = sponsorRate(state) * pay;
    for (let i = 0; i < step; i++) {
      state.cash += rate;
      career.earned += rate;
    }
    state.beat += step;
    left -= step;

    if (state.match && state.beat >= state.match.endsAt) finishMatch(state, emit, pay);
    if (!state.match && state.beat >= state.nextMatchAt) startMatch(state, speed);
    if (scouting.upgradeDoneAt !== null && state.beat >= scouting.upgradeDoneAt) finishScouts(state, emit);
    if (state.beat >= scouting.nextReportAt) {
      if (away && knows(state, 'night')) keepBestFind(state);
      fileReport(state, emit);
    }
    // Only when something has happened, so that it does not matter how time is sliced.
    if (state.beat >= due) prepareStep(state);
  }
}
