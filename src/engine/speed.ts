import { BALANCE } from '../balance/config.ts';
import { NORMAL_SPEED, type Speed } from '../content/speeds.ts';
import type { GameState } from './state.ts';

/** How long matches take at each speed. */

/** How many times longer than normal a match takes, and so how many times as much it pays. */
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

export function changeSpeed(state: GameState, speed: Speed): void {
  state.speed = speed;
}
