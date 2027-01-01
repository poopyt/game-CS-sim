import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/balance/config.ts';
import { patchFor } from '../../src/content/eras.ts';
import { PAGE_IDS, PAGES } from '../../src/content/pages.ts';
import { ROLE_IDS } from '../../src/content/roles.ts';
import { STAT_IDS } from '../../src/content/stats.ts';
import {
  advance,
  canStartEra,
  coreSlots,
  legacyBonus,
  nextPages,
  pagesFor,
  pagesToLearn,
  powerIn,
  rankToEndEra,
  run,
  sponsorRate,
  squadPower,
  type GameState,
} from '../../src/engine/index.ts';
import { clubAt, HOUR } from '../helpers.ts';

let state: GameState;
beforeEach(() => {
  state = clubAt(14, 1);
  advance(state, HOUR);
});

const newEra = (keep: number[] = []) => run(state, { type: 'newEra', keep });

describe('a new era', () => {
  it('opens up at a rank worth banking, and after that only at a new record', () => {
    const early = clubAt(BALANCE.era.unlockRank - 1, 2);
    expect(canStartEra(early)).toBe(false);
    expect(run(early, { type: 'newEra', keep: [] }).ok).toBe(false);

    const { bestRank } = state.era;
    expect(newEra().ok).toBe(true);
    expect(state.legacy).toBe(bestRank);
    expect(rankToEndEra(state)).toBe(bestRank + 1);
    state.era.bestRank = bestRank;
    expect(canStartEra(state)).toBe(false);
    state.era.bestRank = bestRank + 1;
    expect(canStartEra(state)).toBe(true);
  });

  it('takes away what money bought, and keeps what was learned', () => {
    Object.assign(state, { clout: 77, extraSlots: 2, cash: 5e6, legacy: 12, pages: ['film'] });
    state.facilities = { partnerships: 30 };
    state.missions = { wins: 2 };
    state.career.bestScouts = 6;
    const career = structuredClone(state.career);
    const { beat, seed } = state;
    expect(newEra().ok).toBe(true);

    expect(state.league.rank).toBe(0);
    expect(state.cash).toBe(BALANCE.start.cash);
    expect(state.fans).toBe(0);
    expect(state.facilities).toEqual({});
    expect(STAT_IDS.map((stat) => state.drills[stat])).toEqual([0, 0, 0, 0, 0]);
    expect(state.scouting.level).toBe(1);

    expect(state).toMatchObject({ beat, seed, clout: 77, extraSlots: 2, pages: ['film'], missions: { wins: 2 } });
    expect(state.career).toMatchObject({ ...career, eras: 1, bestPower: expect.any(Number), bestStat: expect.any(Number), bestSet: expect.any(Number) });
    expect(state.era).toEqual({ number: 2, startedAt: beat, bestRank: 0 });
    expect(() => advance(state, HOUR)).not.toThrow();
  });

  it('brings a core player along, and more of them with the right pages', () => {
    const [first, second, third, fourth] = state.players.map((p) => p.id) as [number, number, number, number];
    expect(newEra([first, second]).ok).toBe(false);
    state.pages = ['core', 'contacts', 'dynasty'];
    expect(coreSlots(state)).toBe(3);
    expect(newEra([first, second, third, fourth]).ok).toBe(false);
    const core = state.players.filter((p) => [first, second, third].includes(p.id));
    expect(newEra([first, second, third]).ok).toBe(true);
    for (const player of core) {
      expect(state.players).toContain(player);
      expect(Object.values(state.lineup)).toContain(player.id);
    }
    expect(state.players).toHaveLength(5);
    expect(new Set(state.players.map((p) => p.role))).toEqual(new Set(ROLE_IDS));
    // Better than starting from nothing, but still the bottom of the ladder.
    expect(squadPower(state)).toBeGreaterThan(200);
    expect(powerIn(state, core[0]!, core[0]!.role)).toBeGreaterThan(40);
  });

  it('comes with a new patch', () => {
    const patches = [1, 2, 3, 4, 5, 6].map((era) => patchFor(era).favours);
    expect(patches[0]).toBeNull();
    for (let i = 2; i < patches.length; i++) expect(patches[i]).not.toBe(patches[i - 1]);
    expect(new Set(patches.slice(1)).size).toBe(4);
  });
});

describe('the playbook', () => {
  it('is paid for in records, never in time or clout', () => {
    expect(run(state, { type: 'learn', page: 'film' }).ok).toBe(false);
    newEra();
    const earned = pagesFor(state.legacy);
    expect(earned).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < earned; i++) expect(run(state, { type: 'learn', page: nextPages(state)[0]! }).ok).toBe(true);
    expect(pagesToLearn(state)).toBe(0);
    state.clout = 10_000;
    expect(run(state, { type: 'learn', page: nextPages(state)[0]! }).ok).toBe(false);
  });

  it('is read in order within a chapter', () => {
    state.legacy = 29;
    expect(run(state, { type: 'learn', page: 'form' }).ok).toBe(false);
    expect(run(state, { type: 'learn', page: 'film' }).ok).toBe(true);
    expect(nextPages(state)).toContain('odds');
    expect(new Set(nextPages(state).map((id) => PAGES[id].chapter)).size).toBe(nextPages(state).length);
    while (nextPages(state).length > 0) expect(run(state, { type: 'learn', page: nextPages(state)[0]! }).ok).toBe(true);
    expect(new Set(state.pages)).toEqual(new Set(PAGE_IDS));
  });

  it('keeps the contacts, so scouting does not start from nothing', () => {
    state.pages = ['core', 'contacts'];
    state.career.bestScouts = 7;
    newEra();
    expect(state.scouting.level).toBe(4);
  });
});

it('a banked rank helps income a little, and never decides it', () => {
  expect(legacyBonus(null)).toBe(1);
  const before = sponsorRate(state);
  state.legacy = 12;
  expect(sponsorRate(state) / before).toBeCloseTo(BALANCE.era.first, 9);
  // Even the best rank with a name on it does not triple anything.
  expect(legacyBonus(29)).toBeGreaterThan(legacyBonus(20));
  expect(legacyBonus(29)).toBeLessThan(3);
});
