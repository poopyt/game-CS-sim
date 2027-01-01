import { BALANCE } from '../balance/config.ts';
import { NORMAL_SPEED, type Speed } from '../content/speeds.ts';
import type { GameState } from './state.ts';

/** How long matches take at each speed. */

/** How many times longer than normal a match takes. */
export function stretchAt(speed: Speed): number {
  return NORMAL_SPEED / speed;
}

/** Seconds per round. */
export function roundBeats(speed: Speed): number {
  return BALANCE.time.beatsPerRound * stretchAt(speed);
}

/** Seconds between two matches. */
export function breakBeats(speed: Speed): number {
  return BALANCE.time.breakBeats * stretchAt(speed);
}

/** Seconds that a match of so many rounds takes at the normal speed, with the break before it. */
export function normalBeats(rounds: number): number {
  return breakBeats(NORMAL_SPEED) + rounds * roundBeats(NORMAL_SPEED);
}

/**
 * Bring the match that is on to a speed: same round, same place in it, and the
 * rest at the new pace. The second that has begun still goes by at the old one,
 * as it does on screen. A break can only get shorter.
 */
export function keepPace(state: GameState, speed: Speed): void {
  const { match, beat } = state;
  if (!match) {
    state.nextMatchAt = Math.min(state.nextMatchAt, beat + breakBeats(speed));
  } else if (match.speed !== speed) {
    // Speeds are powers of two, so nothing is lost to rounding, however often somebody switches.
    const scale = match.speed / speed;
    const turn = Math.min(beat + 1, match.endsAt);
    match.startedAt = turn - (turn - match.startedAt) * scale;
    match.endsAt = turn + (match.endsAt - turn) * scale;
    match.speed = speed;
  }
}
