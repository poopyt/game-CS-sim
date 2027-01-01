/** The engine's public face. The UI and the tools import from here only. */
export { advance } from './advance.ts';
export { beatsForAbsence, catchUp, type AwayReport } from './away.ts';
export { run, type Command, type Outcome } from './commands.ts';
export { buySteps, type Purchase } from './curves.ts';
export type { Emit, GameEvent } from './events.ts';
export * from './goals.ts';
export {
  gatekeeper,
  gatekeeperDef,
  groupSize,
  leagueIndex,
  nextFixture,
  opponent,
  opponentPower,
  powerToEnter,
  rankPower,
  standings,
  type Fixture,
  type Rival,
} from './league.ts';
export {
  other,
  playMatch,
  REGULATION,
  roleRating,
  sheetPower,
  tallyChecks,
  teamStats,
  type Buy,
  type Fighter,
  type Kill,
  type MatchInput,
  type MatchResult,
  type Round,
  type RoundEnd,
  type StatLine,
  type TeamIndex,
  type TeamSheet,
} from './match.ts';
export { newGame } from './new-game.ts';
export { chanceFrom, edge, paperChance, planFor, statWeights, type Approach } from './odds.ts';
export { mixSeed, Rng } from './rng.ts';
export { readSave, SaveError, SAVE_VERSION, writeSave } from './save.ts';
export { improvement, kept } from './scouting.ts';
export { matchInput, rematchBeats, rivalIn, UPSET } from './season.ts';
export * from './selectors.ts';
export { breakBeats, roundBeats, stretchAt } from './speed.ts';
export {
  bestFive,
  bestPlan,
  chanceAtKickOff,
  chanceWith,
  formFor,
  matchUps,
  prepare,
  readyPower,
  withForm,
  type Lineup,
} from './staff.ts';
export type { CareerStats, GameState, Listing, LiveMatch, Player, TableRow } from './state.ts';
export { effects, isOpen, newcomer, notYet, swapNames, type Effect } from './tutorial.ts';
