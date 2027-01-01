import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/balance/config.ts';
import { ROLE_IDS } from '../../src/content/roles.ts';
import { rollPlayer } from '../../src/engine/players.ts';
import {
  advance,
  bench,
  canStartEra,
  facilityPrice,
  newGame,
  ratingIn,
  Rng,
  run,
  signingFee,
  sponsorRate,
  squadPower,
  trainingPrice,
  type GameState,
} from '../../src/engine/index.ts';

let state: GameState;
beforeEach(() => {
  state = newGame(1);
});

describe('spending', () => {
  it('charges the listed price and makes the squad stronger', () => {
    const before = squadPower(state);
    expect(run(state, { type: 'train', role: 'entry', levels: 1 })).toEqual({ ok: true });
    expect(state.cash).toBe(BALANCE.start.cash - trainingPrice(1));
    expect(squadPower(state)).toBeGreaterThan(before);
  });

  it('costs the same to buy ten at once as ten in a row', () => {
    const bulk = newGame(1);
    bulk.cash = state.cash = 1e6;
    run(bulk, { type: 'train', role: 'captain', levels: 10 });
    for (let i = 0; i < 10; i++) run(state, { type: 'train', role: 'captain', levels: 1 });
    expect(bulk).toEqual(state);
  });

  it('buys what it can afford and never goes into debt', () => {
    state.cash = 1000;
    run(state, { type: 'build', facility: 'partnerships', levels: 9999 });
    expect(state.cash).toBeGreaterThanOrEqual(0);
    expect(state.cash).toBeLessThan(facilityPrice('partnerships', state.facilities.partnerships ?? 0));
    const snapshot = structuredClone(state);
    expect(run(state, { type: 'build', facility: 'partnerships', levels: 1 }).ok).toBe(false);
    expect(state).toEqual(snapshot);
  });

  it('can spread training evenly in one go', () => {
    state.cash = 5000;
    run(state, { type: 'train', role: 'entry', levels: 6 });
    expect(run(state, { type: 'trainEvenly' }).ok).toBe(true);
    const levels = Object.values(state.training);
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThanOrEqual(1);
    expect(state.cash).toBeGreaterThanOrEqual(0);
    expect(state.cash).toBeLessThan(trainingPrice(Math.min(...levels)));
    expect(run(state, { type: 'trainEvenly' }).ok).toBe(false);
  });

  it('keeps locked facilities locked', () => {
    state.cash = 1e12;
    expect(run(state, { type: 'build', facility: 'analysts', levels: 1 }).ok).toBe(false);
    expect(state.cash).toBe(1e12);
  });
});

describe('the roster', () => {
  const list = (role: (typeof ROLE_IDS)[number], tier: number) => {
    const player = rollPlayer(new Rng(tier + 5), state.nextPlayerId++, role, tier, state.players);
    state.scouting.shortlist[role] = player;
    return player;
  };

  it('signs a player straight into the team without losing any training', () => {
    state.cash = 1e6;
    run(state, { type: 'train', role: 'sniper', levels: 20 });
    const level = state.training.sniper;
    const before = squadPower(state);
    const found = list('sniper', 3);
    const fee = signingFee(state, found);
    const cash = state.cash;
    expect(run(state, { type: 'sign', role: 'sniper' }).ok).toBe(true);
    expect(state.cash).toBe(cash - fee);
    expect(state.lineup.sniper).toBe(found.id);
    expect(state.training.sniper).toBe(level);
    expect(squadPower(state)).toBeGreaterThan(before);
    expect(bench(state)).toHaveLength(1);
  });

  it('refuses a signing it cannot afford or fit', () => {
    list('entry', 5);
    expect(run(state, { type: 'sign', role: 'entry' }).ok).toBe(false);
    state.cash = 1e9;
    while (state.players.length < BALANCE.scouting.rosterMax) state.players.push(rollPlayer(new Rng(1), state.nextPlayerId++, 'entry', 0, []));
    expect(run(state, { type: 'sign', role: 'entry' })).toMatchObject({ ok: false });
    expect(run(state, { type: 'sign', role: 'support' })).toMatchObject({ ok: false });
  });

  it('swaps two starters instead of fielding one twice', () => {
    const { entry, captain } = state.lineup;
    run(state, { type: 'assign', role: 'entry', playerId: captain });
    expect(state.lineup.entry).toBe(captain);
    expect(state.lineup.captain).toBe(entry);
    expect(new Set(Object.values(state.lineup)).size).toBe(5);
  });

  it('makes playing out of position cost something', () => {
    for (const p of state.players) {
      for (const role of ROLE_IDS) if (role !== p.role) expect(ratingIn(p, role)).toBeLessThan(ratingIn(p, p.role) * 1.1);
    }
  });

  it('only releases players who are not starting', () => {
    expect(run(state, { type: 'release', playerId: state.lineup.entry }).ok).toBe(false);
    state.cash = 1e6;
    list('entry', 1);
    const old = state.lineup.entry;
    run(state, { type: 'sign', role: 'entry' });
    // Released in the middle of a match: the match still finishes cleanly.
    advance(state, 10);
    expect(run(state, { type: 'release', playerId: old }).ok).toBe(true);
    expect(() => advance(state, 600)).not.toThrow();
  });
});

describe('a new era', () => {
  it('needs a record, resets the ladder and keeps the people', () => {
    expect(canStartEra(state)).toBe(false);
    expect(run(state, { type: 'newEra' }).ok).toBe(false);

    state.cash = 1e9;
    run(state, { type: 'train', role: 'entry', levels: 50 });
    run(state, { type: 'build', facility: 'partnerships', levels: 30 });
    state.era.bestRank = state.league.rank = 15;
    const people = structuredClone(state.players);
    const freshPower = squadPower(newGame(1));
    const freshRate = sponsorRate(newGame(1));

    expect(run(state, { type: 'newEra' }).ok).toBe(true);
    expect(state.legacy).toBe(15);
    expect(state.league.rank).toBe(0);
    expect(state.training.entry).toBe(1);
    expect(state.facilities).toEqual({});
    expect(state.players).toEqual(people);
    expect(squadPower(state)).toBeGreaterThan(freshPower);
    expect(sponsorRate(state)).toBeGreaterThan(freshRate * 1.5);
    expect(() => advance(state, 7200)).not.toThrow();
  });

  it('pays nothing for repeating yourself', () => {
    state.era.bestRank = 15;
    run(state, { type: 'newEra' });
    state.era.bestRank = 15;
    expect(run(state, { type: 'newEra' }).ok).toBe(false);
    state.era.bestRank = 16;
    expect(run(state, { type: 'newEra' }).ok).toBe(true);
  });
});
