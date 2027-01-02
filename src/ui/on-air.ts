import { roundBeats } from '../engine/index.ts';
import type { Told } from '../narration/staging.ts';
import type { Broadcast, Client } from './client.ts';

/** Where a broadcast has got to. */
export interface Moment {
  show: Broadcast;
  live: boolean;
  /** Rounds fully played. The one after that is happening now. */
  done: number;
  /** How far into the current round, from 0 to 1. */
  progress: number;
  score: [number, number];
}

/** What is on air: the match being played, or the one that just ended. */
export function onAir(client: Client, now: number): Moment | null {
  const live = client.broadcast();
  const show = live ?? client.finished?.broadcast;
  if (!show) return null;
  const at = client.matchSeconds(now) / roundBeats(show.match.speed);
  const done = live ? Math.min(Math.floor(at), show.result.rounds - 1) : show.result.rounds;
  return { show, live: live !== null, done, progress: Math.min(1, at - done), score: show.result.log[done - 1]?.score ?? [0, 0] };
}

export const told = (show: Broadcast): Told => ({
  home: show.match.us,
  away: show.rival.sheet,
  map: show.match.map,
  seed: show.match.seed,
});
