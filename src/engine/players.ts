import { BALANCE } from '../balance/config.ts';
import { makeHandle, OUR_WORDS } from '../content/names.ts';
import { ATTRIBUTES, ROLES, type Attributes, type RoleId } from '../content/roles.ts';
import { roleRating } from './match.ts';
import type { Rng } from './rng.ts';
import type { Player } from './state.ts';

/**
 * A random build for a role: the role's usual shape, nudged attribute by
 * attribute, then scaled so its rating in that role is exactly `quality`.
 */
export function rollShape(rng: Rng, role: RoleId, quality: number): Attributes {
  const shape = { ...ROLES[role].shape } as Attributes;
  for (const a of ATTRIBUTES) shape[a] *= Math.exp(rng.bell() * BALANCE.strength.shapeSpread);
  const scale = quality / roleRating(shape, role);
  for (const a of ATTRIBUTES) shape[a] *= scale;
  return shape;
}

/** Somebody new, whose name is not confused with anybody in `known`. */
export function rollPlayer(rng: Rng, id: number, role: RoleId, tierIndex: number, known: readonly Player[]): Player {
  const quality = Math.exp(rng.bell() * BALANCE.strength.talentSpread);
  return {
    id,
    handle: makeHandle(rng, OUR_WORDS, known.map((p) => p.handle)),
    role,
    tier: tierIndex,
    shape: rollShape(rng, role, quality),
    matches: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    ratingSum: 0,
  };
}
