import { BALANCE } from '../balance/config.ts';
import { ROLE_IDS } from '../content/roles.ts';
import type { Speed } from '../content/speeds.ts';
import { STAT_IDS } from '../content/stats.ts';
import { STYLES, type StyleDef } from '../content/styles.ts';
import type { Emit } from './events.ts';
import {
  emptyTable,
  gatekeeper,
  groupSize,
  leagueIndex,
  nextFixture,
  opponent,
  playOtherMatches,
  powerToEnter,
  rankPower,
  record,
  standings,
  type Rival,
} from './league.ts';
import { playMatch, teamStats, type MatchInput } from './match.ts';
import { planFor } from './odds.ts';
import { mixSeed, Rng } from './rng.ts';
import { currentPatch, fansWon, matchPrize, playerById, seasonPrize, squadPower, squadSheet } from './selectors.ts';
import { breakBeats, normalBeats, roundBeats } from './speed.ts';
import { formFor, prepare, readyPower, rivalForm, withForm } from './staff.ts';
import type { GameState, LiveMatch } from './state.ts';

/** A win counts as an upset when they had at least this much more Team Power. */
export const UPSET = 10;

/** Kick off the next match. Its result is settled here and revealed as it plays. */
export function startMatch(state: GameState, speed: Speed): void {
  const fixture = nextFixture(state);
  if (!fixture) throw new Error('No match to start');
  const { lineup, plan } = prepare(state, fixture);
  state.lineup = lineup;
  noteRecords(state);

  const match: LiveMatch = {
    seed: fixture.seed,
    map: fixture.map,
    opponent: fixture.opponent,
    speed,
    startedAt: state.beat,
    endsAt: state.beat,
    us: squadSheet(state, lineup, plan),
    playerIds: ROLE_IDS.map((role) => lineup[role]),
    form: ROLE_IDS.map((role) => formFor(fixture.seed, lineup[role])),
    power: [squadPower(state), fixture.rival.power],
    score: [0, 0],
    lines: [],
  };
  const result = playMatch(matchInput(state, match));
  match.endsAt += result.rounds * roundBeats(speed);
  match.score = result.score;
  match.lines = result.lines[0].map(({ kills, deaths, assists, rating }) => ({ kills, deaths, assists, rating }));
  state.match = match;
}

/** Who a match is against. Only right until the season it belongs to has ended. */
export function rivalIn(state: GameState, match: LiveMatch): Rival {
  return match.opponent === null ? gatekeeper(state, state.league.playoff!.target) : opponent(state, match.opponent);
}

/** Everything needed to play a saved match again, blow by blow. */
export function matchInput(state: GameState, match: LiveMatch): MatchInput {
  const them = rivalIn(state, match).sheet;
  return {
    home: withForm(match.us, match.form),
    away: withForm(them, rivalForm(match.seed, them)),
    map: match.map,
    favours: currentPatch(state).favours,
    seed: match.seed,
  };
}

/** `pay` is the share of all money that comes in: less while the game is closed. */
export function finishMatch(state: GameState, emit: Emit, pay: number): void {
  const { match, career, league } = state;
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
    // They may have been sold while the match was on.
    const player = state.players.find((p) => p.id === id);
    if (!player) return;
    player.matches++;
    player.kills += line.kills;
    player.deaths += line.deaths;
    player.assists += line.assists;
    player.ratingSum += line.rating;
  });

  const upset = won && match.power[1] >= match.power[0] + UPSET;
  // Slow matches pay more, but one match later: by now everybody has seen how this
  // one went, and it would pay to slow down the wins and hurry the losses. What was
  // slow was also watched, so that part counts in full even if the game is closed now.
  const prize = matchPrize(state, won) * (state.stretch - 1 + pay);
  const fans = fansWon(state, won) * state.stretch;
  state.stretch = (state.beat - state.lastMatchAt) / normalBeats(match.score[0] + match.score[1]);
  state.lastMatchAt = state.beat;
  state.cash += prize;
  career.earned += prize;
  state.fans += fans;
  career.mostFans = Math.max(career.mostFans, state.fans);
  career.matches++;
  career.streak = won ? career.streak + 1 : 0;
  career.bestStreak = Math.max(career.bestStreak, career.streak);
  if (won) {
    const style: StyleDef = STYLES[rivalIn(state, match).style];
    career.wins++;
    career.planWins[match.us.plan]++;
    if (upset) career.upsets++;
    if (style.soft && match.us.plan === planFor(style.soft)) career.counters++;
  }
  emit({ type: 'match', won, score: match.score, upset, playoff: match.opponent === null, prize, fans, star });

  state.match = null;
  state.nextMatchAt = state.beat + breakBeats(state.speed);
  if (league.playoff) {
    finishPlayoffGame(state, won, emit);
  } else {
    const us = 0;
    const them = match.opponent! + 1;
    record(league.table, won ? us : them, won ? them : us, Math.abs(match.score[0] - match.score[1]));
    playOtherMatches(state, league.played, new Rng(mixSeed(match.seed, 3)));
    league.played++;
    league.stretchSoFar += state.stretch;
    if (league.played >= groupSize(league.rank) - 1) finishSeason(state, emit, pay);
  }
}

function finishSeason(state: GameState, emit: Emit, pay: number): void {
  const { league, career } = state;
  const { rank } = league;
  const place = standings(league.table).indexOf(0);
  // Like a match, a season is paid by how long the one before it took.
  const payout = seasonPrize(state, place) * (league.stretch - 1 + pay);
  state.cash += payout;
  career.earned += payout;
  if (place === 0) career.titles++;
  if (league.table[0]!.lost === 0) career.perfect++;

  const placed = place < BALANCE.ladder.promoted;
  const strong = placed && readyPower(state) >= powerToEnter(rank + 1);
  const target = strong ? nextRank(state) : null;
  const gate = target !== null && leagueIndex(target) > leagueIndex(rank);
  const then = !placed ? 'stay' : !strong ? 'tooWeak' : !gate ? 'promoted' : state.beat >= league.rematchAt ? 'playoff' : 'wait';
  emit({ type: 'season', rank, place, payout, then, target });
  if (then === 'playoff') league.playoff = { target: target!, won: 0, lost: 0 };
  else newSeason(state, then === 'promoted' ? target! : rank, emit);
}

/**
 * Best of three against the gatekeeper. Losing one costs time: they take a while
 * to agree to a rematch. That makes the right game plan worth preparing, because
 * nobody gets past them by simply trying often enough.
 */
function finishPlayoffGame(state: GameState, won: boolean, emit: Emit): void {
  const playoff = state.league.playoff!;
  if (won) playoff.won++;
  else playoff.lost++;
  if (playoff.won < 2 && playoff.lost < 2) return;
  const through = playoff.won === 2;
  if (through) state.career.playoffs++;
  else state.league.rematchAt = state.beat + rematchBeats(playoff.target);
  emit({ type: 'playoff', won: through, target: playoff.target });
  newSeason(state, through ? playoff.target : state.league.rank, emit);
}

/** How long a gatekeeper keeps us waiting. The higher the league, the longer. */
export function rematchBeats(target: number): number {
  return BALANCE.ladder.rematchMinutes * 60 * leagueIndex(target);
}

/** Nobody is ever relegated: progress made while you were away stays made. */
function newSeason(state: GameState, rank: number, emit: Emit): void {
  const { league, era, career } = state;
  const from = league.rank;
  league.rank = rank;
  league.season++;
  league.stretch = league.stretchSoFar / league.played;
  league.stretchSoFar = 0;
  league.played = 0;
  league.table = emptyTable(rank);
  league.playoff = null;
  if (rank === from) return;
  era.bestRank = Math.max(era.bestRank, rank);
  career.bestRank = Math.max(career.bestRank, rank);
  career.promotions++;
  emit({ type: 'promoted', from, to: rank });
}

/** One rank up, or several when the squad would clearly stroll through them. */
function nextRank(state: GameState): number {
  const { strongest, skipEdge } = BALANCE.ladder;
  const reach = squadPower(state) - strongest - skipEdge;
  let rank = state.league.rank + 1;
  while (rankPower(rank) <= reach) rank++;
  return rank;
}

/** Write down the squad's best numbers, so a new era cannot take a record away. */
export function noteRecords(state: GameState): void {
  const { career } = state;
  career.bestPower = Math.max(career.bestPower, squadPower(state));
  const stats = teamStats(squadSheet(state));
  for (const stat of STAT_IDS) career.bestStat = Math.max(career.bestStat, Math.round(stats[stat]));
  const set = Math.min(...ROLE_IDS.map((role) => playerById(state, state.lineup[role]).rarity));
  career.bestSet = Math.max(career.bestSet, set);
}
