import { BALANCE } from '../balance/config.ts';
import { MAP_IDS } from '../content/maps.ts';
import { ROLE_IDS } from '../content/roles.ts';
import type { Emit } from './events.ts';
import {
  emptyTable,
  groupSize,
  opponentSheet,
  playOtherMatches,
  powerToEnter,
  rankPower,
  record,
  standings,
} from './league.ts';
import { playMatch } from './match.ts';
import { Rng } from './rng.ts';
import { fansWon, matchPrize, seasonPrize, squadPower, squadSheet } from './selectors.ts';
import type { GameState } from './state.ts';

/** Kick off the next league match. Its result is settled here and revealed as it plays. */
export function startMatch(state: GameState): void {
  const rng = new Rng(state.rng.league);
  const map = rng.pick(MAP_IDS);
  const seed = Math.floor(rng.next() * 4294967296);
  state.rng.league = rng.state;

  const opponent = state.league.played;
  const us = squadSheet(state);
  const result = playMatch({ home: us, away: opponentSheet(state, opponent), map, seed });
  state.match = {
    seed,
    map,
    opponent,
    startedAt: state.beat,
    endsAt: state.beat + result.rounds * BALANCE.time.beatsPerRound,
    us,
    playerIds: ROLE_IDS.map((role) => state.lineup[role]),
    score: result.score,
    lines: result.lines[0].map(({ kills, deaths, assists, rating }) => ({ kills, deaths, assists, rating })),
  };
}

export function finishMatch(state: GameState, emit: Emit): void {
  const match = state.match;
  if (!match) return;
  const won = match.score[0] > match.score[1];

  let star = match.playerIds[0]!;
  let best = -1;
  match.lines.forEach((line, i) => {
    const id = match.playerIds[i]!;
    if (line.rating > best) {
      best = line.rating;
      star = id;
    }
    // They may have been released while the match was on.
    const player = state.players.find((p) => p.id === id);
    if (!player) return;
    player.matches++;
    player.kills += line.kills;
    player.deaths += line.deaths;
    player.assists += line.assists;
    player.ratingSum += line.rating;
  });

  const prize = matchPrize(state, won);
  const fans = fansWon(state, won);
  state.cash += prize;
  state.career.earned += prize;
  state.fans += fans;
  state.career.matches++;
  if (won) state.career.wins++;
  emit({ type: 'match', won, score: match.score, opponent: match.opponent, prize, fans, star });

  const us = 0;
  const them = match.opponent + 1;
  record(state.league.table, won ? us : them, won ? them : us, Math.abs(match.score[0] - match.score[1]));
  const rng = new Rng(state.rng.league);
  playOtherMatches(state, state.league.played, rng);
  state.rng.league = rng.state;
  state.league.played++;

  state.match = null;
  state.nextMatchAt = state.beat + BALANCE.time.breakBeats;
  if (state.league.played >= groupSize(state.league.rank) - 1) finishSeason(state, emit);
}

function finishSeason(state: GameState, emit: Emit): void {
  const { league, era, career } = state;
  const rank = league.rank;
  const place = standings(league.table).indexOf(0);
  const payout = seasonPrize(state, place);
  state.cash += payout;
  career.earned += payout;
  if (place === 0) career.seasonsWon++;

  const placed = place < BALANCE.ladder.promoted;
  const promoted = placed && squadPower(state) >= powerToEnter(rank + 1);
  if (promoted) {
    league.rank = nextRank(state);
    era.bestRank = Math.max(era.bestRank, league.rank);
    career.bestRank = Math.max(career.bestRank, league.rank);
    career.promotions++;
  }
  // Nobody is ever relegated: progress made while you were away stays made.
  league.season++;
  league.played = 0;
  league.table = emptyTable(league.rank);
  emit({
    type: 'season',
    rank,
    place,
    payout,
    promotedTo: promoted ? league.rank : null,
    tooWeak: placed && !promoted,
  });
}

/** One rank up, or several when the squad would clearly stroll through them. */
function nextRank(state: GameState): number {
  const reach = squadPower(state) / (BALANCE.ladder.skipEdge * BALANCE.ladder.strongest);
  let rank = state.league.rank + 1;
  while (rankPower(rank) <= reach) rank++;
  return rank;
}
