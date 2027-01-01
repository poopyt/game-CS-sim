import { ROLE_IDS } from '../content/roles.ts';
import type { Emit } from './events.ts';
import { rollPlayer } from './players.ts';
import { Rng } from './rng.ts';
import { beatsPerFind, ratingIn, scoutOdds } from './selectors.ts';
import type { GameState } from './state.ts';

/**
 * Scouts work around the clock and keep only the best find per role, so a night
 * away leaves a short list worth reading rather than a pile of packs to open.
 */
export function findPlayer(state: GameState, emit: Emit): void {
  const rng = new Rng(state.rng.scouting);
  const role = rng.pick(ROLE_IDS);
  const known = [...state.players, ...Object.values(state.scouting.shortlist)];
  const player = rollPlayer(rng, state.nextPlayerId, role, rng.weighted(scoutOdds(state)), known);
  state.rng.scouting = rng.state;
  state.scouting.nextFindAt = state.beat + beatsPerFind(state);

  const listed = state.scouting.shortlist[role];
  if (listed && ratingIn(listed, role) >= ratingIn(player, role)) return;
  state.nextPlayerId++;
  state.scouting.shortlist[role] = player;
  emit({ type: 'scouted', player });
}
