import { ATTRIBUTES, ROLE_IDS, ROLES } from '../src/content/roles.ts';
import { MAP_IDS } from '../src/content/maps.ts';
import { playMatch, Rng, sheetPower, type TeamSheet } from '../src/engine/index.ts';

/** A team with the usual build for every role, scaled to a given power. */
export function plainTeam(power: number): TeamSheet {
  return scaled({ name: 'Plain', tag: 'PLN', fighters: ROLE_IDS.map((role) => ({ handle: role, role, ...ROLES[role].shape })) }, power);
}

/** Same power, but every attribute knocked about: some terrible, some brilliant. */
export function oddTeam(rng: Rng, power: number): TeamSheet {
  const team = plainTeam(power);
  for (const f of team.fighters) for (const a of ATTRIBUTES) f[a] *= Math.exp(rng.bell() * 0.3);
  return scaled(team, power);
}

function scaled(team: TeamSheet, power: number): TeamSheet {
  const k = power / sheetPower(team);
  for (const f of team.fighters) for (const a of ATTRIBUTES) f[a] *= k;
  return team;
}

export function winRate(home: TeamSheet, away: TeamSheet, matches: number, firstSeed = 1): number {
  let wins = 0;
  for (let i = 0; i < matches; i++) {
    const map = MAP_IDS[i % MAP_IDS.length]!;
    if (playMatch({ home, away, map, seed: firstSeed + i * 7919 }).winner === 0) wins++;
  }
  return wins / matches;
}
