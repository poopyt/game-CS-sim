import { NORMAL_SPEED, SPEEDS } from '../content/speeds.ts';
import { STEP_IDS } from '../content/tutorial.ts';
import { SIM_VERSION } from './match.ts';
import { MIGRATIONS } from './migrate.ts';
import type { GameState } from './state.ts';

/**
 * Save files. Bump SAVE_VERSION whenever GameState changes shape and add the
 * step that upgrades the previous version to migrate.ts, so no career is ever
 * lost to an update.
 */
export const SAVE_VERSION = 4;

const MAGIC = 'eco-round';

interface SaveFile {
  game: typeof MAGIC;
  version: number;
  /** Version of the match simulator that settled the match in progress. */
  sim: number;
  /** Wall-clock milliseconds, supplied by the app. The engine has no clock. */
  savedAt: number;
  state: GameState;
}

export class SaveError extends Error {}

export function writeSave(state: GameState, savedAt: number): string {
  const file: SaveFile = { game: MAGIC, version: SAVE_VERSION, sim: SIM_VERSION, savedAt, state };
  return JSON.stringify(file);
}

export function readSave(text: string): { state: GameState; savedAt: number } {
  let file: SaveFile;
  try {
    file = JSON.parse(text);
  } catch {
    throw new SaveError('This is not a save file, or part of it is missing.');
  }
  if (file?.game !== MAGIC || typeof file.state !== 'object' || file.state === null) {
    throw new SaveError('This is not an Eco Round save.');
  }
  if (file.version > SAVE_VERSION) {
    throw new SaveError('This save comes from a newer version of the game. Reload the page to get that version.');
  }

  let state = file.state;
  for (let v = file.version; v < SAVE_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (!step) throw new SaveError(`No way to upgrade a version ${v} save.`);
    state = step(state);
  }
  // A match settled by different simulator rules could not be replayed
  // faithfully, so it simply kicks off again.
  if (file.sim !== SIM_VERSION && state.match) {
    state.match = null;
    state.nextMatchAt = state.beat;
  }
  // A step this version does not know: better no lessons than no career.
  if (state.tutorial !== null && !STEP_IDS.includes(state.tutorial)) state.tutorial = null;
  // The same goes for a speed. An impossible one would keep the page busy for ever.
  if (!SPEEDS.includes(state.speed)) state.speed = NORMAL_SPEED;
  return { state, savedAt: file.savedAt };
}
