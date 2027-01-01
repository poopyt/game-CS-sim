import { BALANCE } from '../balance/config.ts';
import { advance } from './advance.ts';
import { kept } from './scouting.ts';
import type { GameState, Listing } from './state.ts';

/** What the squad got up to while the game was closed. */
export interface AwayReport {
  secondsAway: number;
  /** Game time actually played; less than secondsAway after a very long break. */
  beats: number;
  cash: number;
  fans: number;
  matches: number;
  wins: number;
  seasons: number;
  titles: number;
  fromRank: number;
  toRank: number;
  /** Play-offs lost along the way. Somebody to prepare for. */
  playoffsLost: number;
  /** Scouting level reached while away, if it changed. */
  scouts: number | null;
  /** Put aside by the night shift. */
  find: Listing | null;
  /** Player id with the most match-star awards, if any matches were played. */
  star: number | null;
}

/** Full speed for two days, then slower, so a forgotten week is neither lost nor overwhelming. */
export function beatsForAbsence(secondsAway: number): number {
  const t = BALANCE.time;
  const seconds = Math.max(0, Math.min(secondsAway, t.awayMaxDays * 86_400));
  const full = Math.min(seconds, t.awayFullHours * 3600);
  return Math.floor(full + (seconds - full) * t.awaySlowRate);
}

export function catchUp(state: GameState, secondsAway: number): AwayReport {
  const beats = beatsForAbsence(secondsAway);
  const earnedBefore = state.career.earned;
  const fansBefore = state.fans;
  const fromRank = state.league.rank;
  const scoutsBefore = state.scouting.level;
  const known = new Set(kept(state));
  const stars = new Map<number, number>();
  const seen = { matches: 0, wins: 0, seasons: 0, titles: 0, playoffsLost: 0 };

  advance(
    state,
    beats,
    (event) => {
      if (event.type === 'match') {
        seen.matches++;
        if (event.won) seen.wins++;
        stars.set(event.star, (stars.get(event.star) ?? 0) + 1);
      } else if (event.type === 'season') {
        seen.seasons++;
        if (event.place === 0) seen.titles++;
      } else if (event.type === 'playoff' && !event.won) {
        seen.playoffsLost++;
      }
    },
    true,
  );

  let star: number | null = null;
  for (const [id, count] of stars) if (star === null || count > stars.get(star)!) star = id;
  const { level, night } = state.scouting;
  return {
    secondsAway,
    beats,
    cash: state.career.earned - earnedBefore,
    fans: state.fans - fansBefore,
    ...seen,
    fromRank,
    toRank: state.league.rank,
    scouts: level > scoutsBefore ? level : null,
    find: night && !known.has(night) ? night : null,
    star,
  };
}
