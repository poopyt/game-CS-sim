import { BALANCE } from '../balance/config.ts';
import type { RoleId } from '../content/roles.ts';
import { advance } from './advance.ts';
import type { GameState, Player } from './state.ts';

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
  /** New names on the shortlist. */
  found: { role: RoleId; player: Player }[];
  /** Player id with the most match-star awards, if any matches were played. */
  star: number | null;
}

/** Full speed for the first day, then slower, so a forgotten week is neither lost nor overwhelming. */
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
  const listedBefore = new Set(Object.values(state.scouting.shortlist).map((p) => p.id));
  const stars = new Map<number, number>();
  let matches = 0;
  let wins = 0;
  let seasons = 0;
  let titles = 0;

  advance(state, beats, (event) => {
    if (event.type === 'match') {
      matches++;
      if (event.won) wins++;
      stars.set(event.star, (stars.get(event.star) ?? 0) + 1);
    } else if (event.type === 'season') {
      seasons++;
      if (event.place === 0) titles++;
    }
  });

  let star: number | null = null;
  for (const [id, count] of stars) if (star === null || count > stars.get(star)!) star = id;
  const shortlist = Object.entries(state.scouting.shortlist) as [RoleId, Player][];
  return {
    secondsAway,
    beats,
    cash: state.career.earned - earnedBefore,
    fans: state.fans - fansBefore,
    matches,
    wins,
    seasons,
    titles,
    fromRank,
    toRank: state.league.rank,
    found: shortlist.filter(([, p]) => !listedBefore.has(p.id)).map(([role, player]) => ({ role, player })),
    star,
  };
}
