import { BALANCE } from '../balance/config.ts';
import { ROLE_IDS, type RoleId } from '../content/roles.ts';
import { emptyTable } from './league.ts';
import { rollPlayer } from './players.ts';
import { mixSeed, Rng } from './rng.ts';
import type { GameState, Player } from './state.ts';

/** A fresh career: five Ladder Kids, one per role, and just enough cash to start. */
export function newGame(seed: number, org = { name: 'Basement Five', tag: 'B5' }): GameState {
  const rng = new Rng(mixSeed(seed, 1));
  const players: Player[] = [];
  for (const role of ROLE_IDS) players.push(rollPlayer(rng, players.length + 1, role, 0, players));
  const perRole = <T>(make: (i: number) => T) =>
    Object.fromEntries(ROLE_IDS.map((role, i) => [role, make(i)])) as Record<RoleId, T>;

  return {
    seed: seed >>> 0,
    beat: 0,
    rng: { scouting: mixSeed(seed, 2), league: mixSeed(seed, 3) },
    org: { ...org },
    cash: BALANCE.start.cash,
    fans: 0,
    legacy: null,
    players,
    nextPlayerId: players.length + 1,
    lineup: perRole((i) => players[i]!.id),
    training: perRole(() => 1),
    facilities: {},
    scouting: { nextFindAt: BALANCE.scouting.beatsPerFind, shortlist: {} },
    league: { rank: 0, season: 0, played: 0, table: emptyTable(0) },
    match: null,
    nextMatchAt: BALANCE.time.breakBeats,
    era: { number: 1, startedAt: 0, bestRank: 0 },
    career: { bestRank: 0, matches: 0, wins: 0, seasonsWon: 0, promotions: 0, earned: 0, signings: 0 },
  };
}
