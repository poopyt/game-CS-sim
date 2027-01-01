import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/balance/config.ts';
import { TOP_RARITY } from '../../src/content/rarities.ts';
import { ROLE_IDS } from '../../src/content/roles.ts';
import { scoutLevel, SCOUT_LEVELS, TOP_SCOUT_LEVEL } from '../../src/content/scouts.ts';
import {
  advance,
  catchUp,
  improvement,
  kept,
  newGame,
  nextScouts,
  rosterMax,
  run,
  rushPrice,
  type GameEvent,
  type GameState,
} from '../../src/engine/index.ts';
import { fileReport } from '../../src/engine/scouting.ts';
import { clubAt, HOUR } from '../helpers.ts';

const REPORT = BALANCE.scouting.reportMinutes * 60;

let state: GameState;
beforeEach(() => {
  state = newGame(1);
});

describe('a scouting report', () => {
  it('has ten to twenty players in it, and every number in between turns up', () => {
    const sizes = new Set<number>();
    for (let i = 0; i < 400; i++) {
      fileReport(state, () => {});
      sizes.add(state.scouting.report.length);
    }
    expect(Math.min(...sizes)).toBe(10);
    expect(Math.max(...sizes)).toBe(20);
    expect(sizes.size).toBe(11);
  });

  it.each(SCOUT_LEVELS.map((_, i) => i + 1))('follows the odds of scouting level %i', (level) => {
    state.scouting.level = level;
    const found = [0, 0, 0, 0, 0];
    let total = 0;
    for (let i = 0; i < 500; i++) {
      fileReport(state, () => {});
      for (const { player } of state.scouting.report) {
        found[player.rarity]!++;
        total++;
      }
    }
    scoutLevel(level).odds.forEach((share, i) => {
      if (share === 0) expect(found[i]).toBe(0);
      else expect(Math.abs((found[i]! / total) * 100 - share)).toBeLessThan(2.2);
    });
  });

  it('comes in every ten minutes, and replaces the one before', () => {
    const reports: number[] = [];
    advance(state, 3 * REPORT - 1, (e) => e.type === 'report' && reports.push(state.beat));
    expect(reports).toEqual([REPORT, 2 * REPORT]);
    const old = state.scouting.report.map((l) => l.player.id);
    advance(state, 1);
    expect(state.scouting.report.some((l) => old.includes(l.player.id))).toBe(false);
  });

  it('sells at the price it lists, for as long as it is out', () => {
    const listing = state.scouting.report[3]!;
    state.cash = listing.price - 1;
    expect(run(state, { type: 'sign', playerId: listing.player.id }).ok).toBe(false);
    state.cash = listing.price + 5;
    state.league.rank = 9; // Going up does not change a price that was already named.
    expect(run(state, { type: 'sign', playerId: listing.player.id }).ok).toBe(true);
    expect(state.cash).toBe(5);
    expect(state.players).toContain(listing.player);
    expect(state.scouting.report).not.toContain(listing);
    expect(run(state, { type: 'sign', playerId: listing.player.id }).ok).toBe(false);
  });

  it('asks more for better players', () => {
    state.scouting.level = TOP_SCOUT_LEVEL;
    const prices: number[][] = [[], [], [], [], []];
    for (let i = 0; i < 100; i++) {
      fileReport(state, () => {});
      for (const { player, price } of state.scouting.report) prices[player.rarity]!.push(price);
    }
    const average = prices.map((p) => p.reduce((a, b) => a + b, 0) / p.length);
    for (let r = 1; r <= TOP_RARITY; r++) expect(average[r]).toBeGreaterThan(average[r - 1]! * 1.8);
  });

  it('has no room for a signing when the roster is full', () => {
    state.cash = 1e9;
    let guard = 0;
    while (state.players.length < rosterMax(state) && guard++ < 50) {
      const next = state.scouting.report[0];
      if (next) run(state, { type: 'sign', playerId: next.player.id });
      else fileReport(state, () => {});
    }
    expect(state.players).toHaveLength(rosterMax(state));
    fileReport(state, () => {});
    expect(run(state, { type: 'sign', playerId: state.scouting.report[0]!.player.id })).toMatchObject({ ok: false });
  });
});

describe('holding on to players', () => {
  it('keeps one of them for the next report, and more with the Watch list', () => {
    const [first, second] = state.scouting.report;
    expect(run(state, { type: 'hold', playerId: first!.player.id }).ok).toBe(true);
    expect(run(state, { type: 'hold', playerId: second!.player.id }).ok).toBe(false);
    advance(state, 3 * REPORT);
    expect(kept(state)).toEqual([first]);

    state.pages = ['watchlist'];
    for (let i = 0; i < 2; i++) {
      expect(run(state, { type: 'hold', playerId: state.scouting.report[0]!.player.id }).ok).toBe(true);
    }
    expect(run(state, { type: 'hold', playerId: state.scouting.report[0]!.player.id }).ok).toBe(false);
    state.cash = 1e9;
    expect(run(state, { type: 'sign', playerId: first!.player.id }).ok).toBe(true);
    expect(run(state, { type: 'drop', playerId: kept(state)[0]!.player.id }).ok).toBe(true);
    expect(kept(state)).toHaveLength(1);
  });

  it('leaves the best find of the last report but one when the night shift is on', () => {
    const night = clubAt(6, 5);
    night.scouting.level = 6;
    night.pages = ['watchlist', 'wanted', 'night'];
    let before = night.scouting.report;
    advance(night, 2 * REPORT, () => {}, true);
    before = night.scouting.report;
    const best = Math.max(...before.map((l) => improvement(night, l)));
    advance(night, REPORT, () => {}, true);
    if (best > 0) expect(before).toContain(night.scouting.night);
    // With the game open nothing is put aside: whoever is there can choose.
    const open = clubAt(6, 5);
    open.pages = [...night.pages];
    open.scouting.level = 6;
    advance(open, 5 * REPORT);
    expect(open.scouting.night).toBeNull();
  });
});

describe('a wanted position', () => {
  it('fills every other place in the report, once the page is known', () => {
    expect(run(state, { type: 'want', role: 'lurker' }).ok).toBe(false);
    state.pages = ['watchlist', 'wanted'];
    expect(run(state, { type: 'want', role: 'lurker' }).ok).toBe(true);
    fileReport(state, () => {});
    const { report } = state.scouting;
    expect(report.filter((l) => l.player.role === 'lurker').length).toBeGreaterThanOrEqual(Math.ceil(report.length / 2));
  });

  it('can be all there is, for clout', () => {
    state.clout = BALANCE.clout.reportFor;
    expect(run(state, { type: 'newReport', role: 'captain' }).ok).toBe(true);
    expect(state.clout).toBe(0);
    expect(new Set(state.scouting.report.map((l) => l.player.role))).toEqual(new Set(['captain']));
    expect(run(state, { type: 'newReport' }).ok).toBe(false);
  });
});

describe('better scouts', () => {
  const upgrade = () => run(state, { type: 'upgradeScouts' });

  it('cost money first and time after', () => {
    const next = nextScouts(state)!;
    expect(next).toEqual({ level: 2, cost: SCOUT_LEVELS[1].cost, beats: SCOUT_LEVELS[1].minutes * 60 });
    state.cash = next.cost - 1;
    expect(upgrade().ok).toBe(false);
    state.cash = next.cost;
    expect(upgrade().ok).toBe(true);
    expect(state.cash).toBe(0);
    state.cash = 1e12;
    expect(upgrade().ok).toBe(false); // One thing at a time.

    const seen: GameEvent[] = [];
    advance(state, next.beats - 1, (e) => seen.push(e));
    expect(state.scouting.level).toBe(1);
    advance(state, 1, (e) => seen.push(e));
    expect(state.scouting.level).toBe(2);
    expect(seen).toContainEqual({ type: 'scouts', level: 2 });
  });

  it('can be hurried along with clout, at a price that falls as time passes', () => {
    state.cash = 1e12;
    state.scouting.level = state.career.bestScouts = 3;
    upgrade();
    const price = rushPrice(state);
    advance(state, 40 * 60);
    const less = rushPrice(state);
    expect(less).toBeLessThan(price);
    state.clout = less;
    expect(run(state, { type: 'rushScouts' }).ok).toBe(true);
    const { clout } = state;
    expect(run(state, { type: 'rushScouts' }).ok).toBe(false);
    expect(state.clout).toBe(clout);
    advance(state, 1);
    expect(state.scouting.level).toBe(4);
    expect(run(state, { type: 'rushScouts' }).ok).toBe(false);
  });

  it('are a tenth of the work when the club has had them before', () => {
    state.career.bestScouts = 3;
    expect(nextScouts(state)).toEqual({ level: 2, cost: SCOUT_LEVELS[1].cost / 10, beats: SCOUT_LEVELS[1].minutes * 6 });
    state.scouting.level = 3;
    expect(nextScouts(state)!.cost).toBe(SCOUT_LEVELS[3].cost);
    state.scouting.level = TOP_SCOUT_LEVEL;
    expect(nextScouts(state)).toBeNull();
  });

  it('carry on building while the game is closed', () => {
    state.cash = 1e6;
    state.scouting.level = state.career.bestScouts = 2;
    upgrade();
    expect(catchUp(state, 5 * HOUR).scouts).toBe(3);
  });
});

it('everybody in sight can be told apart by name', () => {
  for (let i = 0; i < 50; i++) {
    fileReport(state, () => {});
    const everyone = [...state.players, ...state.scouting.report.map((l) => l.player)].map((p) => p.handle.toLowerCase());
    expect(new Set(everyone).size).toBe(everyone.length);
  }
  expect(new Set(state.players.map((p) => p.role))).toEqual(new Set(ROLE_IDS));
});
