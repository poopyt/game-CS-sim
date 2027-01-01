import { SIM_VERSION } from './match.ts';
import type { GameState } from './state.ts';

/**
 * Save files. Bump SAVE_VERSION whenever GameState changes shape and add the
 * step that upgrades the previous version, so no career is ever lost to an
 * update.
 */
export const SAVE_VERSION = 1;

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

/** MIGRATIONS[n] turns a version n state into a version n + 1 state. */
const MIGRATIONS: Record<number, (old: any) => any> = {};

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
    throw new SaveError('This save comes from a newer version of the game.');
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
  return { state, savedAt: file.savedAt };
}
