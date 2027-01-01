/** The engine's public face. The UI and the tools import from here only. */
export { advance } from './advance.ts';
export { beatsForAbsence, catchUp, type AwayReport } from './away.ts';
export { run, type Command, type Outcome } from './commands.ts';
export type { Emit, GameEvent } from './events.ts';
export { buySteps, type Purchase } from './curves.ts';
export { groupSize, opponentPower, opponentSheet, powerToEnter, rankPower, standings, winChance } from './league.ts';
export {
  other,
  playMatch,
  REGULATION,
  sheetPower,
  type Buy,
  type Kill,
  type MatchResult,
  type Round,
  type RoundEnd,
  type StatLine,
  type TeamIndex,
  type TeamSheet,
} from './match.ts';
export { newGame } from './new-game.ts';
export { mixSeed, Rng } from './rng.ts';
export { readSave, SaveError, SAVE_VERSION, writeSave } from './save.ts';
export * from './selectors.ts';
export type { CareerStats, GameState, LiveMatch, Player, TableRow } from './state.ts';
