import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/balance/config.ts';
import { FACILITIES, FACILITY_IDS } from '../../src/content/facilities.ts';
import { RARITIES } from '../../src/content/rarities.ts';
import { ROLE_IDS, type RoleId } from '../../src/content/roles.ts';
import { STAT_IDS } from '../../src/content/stats.ts';
import {
  advance,
  askingPrice,
  bench,
  bestFive,
  drillPower,
  drillPrice,
  experience,
  facilityPrice,
  lineupWith,
  matchPrize,
  newGame,
  powerIn,
  Rng,
  roleRating,
  run,
  sellPrice,
  sheetPower,
  slotPrice,
  sponsorRate,
  rosterMax,
  squadPower,
  squadSheet,
  starter,
  statsIn,
  teamStats,
  type GameState,
  type Lineup,
  type Player,
} from '../../src/engine/index.ts';
import { rollPlayer } from '../../src/engine/players.ts';
import { clubAt } from '../helpers.ts';

let state: GameState;
beforeEach(() => {
  state = newGame(1);
});

/** Put somebody of a given rarity on the bench. */
function hire(role: RoleId, rarity: number, seed = rarity + 5): Player {
  const player = rollPlayer(new Rng(seed * 31), state.nextPlayerId++, role, rarity, state.players);
  state.players.push(player);
  return player;
}

describe('Power', () => {
  it('is the five cards plus the drills, and also the five team stats', () => {
    state.cash = 1e6;
    run(state, { type: 'drillEvenly' });
    const cards = ROLE_IDS.reduce((sum, role) => sum + powerIn(state, starter(state, role), role), 0);
    expect(squadPower(state)).toBe(cards + drillPower(state));
    const stats = teamStats(squadSheet(state));
    const total = STAT_IDS.reduce((sum, stat) => sum + stats[stat], 0);
    // Cards are rounded one by one, so the two may differ by a point or two.
    expect(Math.abs(total - squadPower(state))).toBeLessThan(3);
    expect(sheetPower(squadSheet(state))).toBeCloseTo(total, 9);
  });

  it('goes up by exactly one with every drill, whichever stat it is', () => {
    state.cash = 1e6;
    for (const stat of STAT_IDS) {
      const before = squadPower(state);
      const team = teamStats(squadSheet(state))[stat];
      expect(run(state, { type: 'drill', stat, levels: 1 })).toEqual({ ok: true });
      expect(squadPower(state)).toBe(before + 1);
      expect(teamStats(squadSheet(state))[stat]).toBeCloseTo(team + 1, 9);
    }
  });

  it('grows a little with every match a player plays for us', () => {
    const player = starter(state, 'entry');
    expect(experience(player)).toBe(0);
    player.matches = BALANCE.players.experienceHalf;
    expect(experience(player)).toBeCloseTo(BALANCE.players.experienceMax / 2, 9);
    player.matches = 1e6;
    expect(experience(player)).toBeLessThan(BALANCE.players.experienceMax);
  });

  it('follows rarity closely, but not blindly', () => {
    const rng = new Rng(3);
    const average = (rarity: number) => {
      const all = Array.from({ length: 300 }, (_, i) => rollPlayer(rng, i, ROLE_IDS[i % 5]!, rarity, []));
      return all.reduce((sum, p) => sum + powerIn(state, p, p.role), 0) / all.length;
    };
    const levels = [0, 1, 2, 3, 4].map(average);
    levels.forEach((power, i) => expect(Math.abs(power - RARITIES[i]!.power)).toBeLessThan(1));
    const rares = Array.from({ length: 200 }, (_, i) => rollPlayer(rng, i, 'entry', 2, []));
    expect(Math.min(...rares.map((p) => powerIn(state, p, 'entry')))).toBeLessThan(55);
    expect(Math.max(...rares.map((p) => powerIn(state, p, 'entry')))).toBeGreaterThan(63);
  });
});

describe('positions', () => {
  const rng = new Rng(8);
  const lossOf = (from: RoleId, to: RoleId) => {
    let lost = 0;
    for (let i = 0; i < 150; i++) {
      const p = rollPlayer(rng, 1, from, i % 5, []);
      lost += 1 - powerIn(state, p, to) / powerIn(state, p, from);
    }
    return lost / 150;
  };

  it('cost about a quarter when they are wrong: little for neighbours, a lot for opposites', () => {
    const all = ROLE_IDS.flatMap((from) => ROLE_IDS.filter((to) => to !== from).map((to) => lossOf(from, to)));
    const average = all.reduce((a, b) => a + b, 0) / all.length;
    expect(average).toBeGreaterThan(0.2);
    expect(average).toBeLessThan(0.3);
    expect(lossOf('sniper', 'entry')).toBeLessThan(0.16);
    expect(lossOf('support', 'captain')).toBeLessThan(0.16);
    expect(lossOf('entry', 'captain')).toBeGreaterThan(0.3);
  });

  it('cost a tenth less with the Flex drills page, and nothing once taught', () => {
    const player = hire('entry', 3);
    const wrong = powerIn(state, player, 'captain');
    state.pages = ['flex'];
    expect(powerIn(state, player, 'captain')).toBeGreaterThan(wrong);
    expect(powerIn(state, player, 'captain')).toBeLessThan(powerIn(state, player, 'entry'));
    state.pages = [];

    state.clout = BALANCE.clout.teach;
    expect(run(state, { type: 'teach', playerId: player.id, role: 'captain' })).toEqual({ ok: true });
    expect(state.clout).toBe(0);
    expect(Math.abs(powerIn(state, player, 'captain') - powerIn(state, player, 'entry'))).toBeLessThan(12);
    expect(powerIn(state, player, 'captain')).toBeGreaterThan(wrong * 1.2);
    // The right stats for the job, not just the same ones with a better total.
    expect(statsIn(state, player, 'captain').tactics).toBeGreaterThan(statsIn(state, player, 'entry').tactics);
    expect(run(state, { type: 'teach', playerId: player.id, role: 'captain' }).ok).toBe(false);
  });
});

describe('the line-up', () => {
  it('swaps a benched player in, and two starters with each other', () => {
    const found = hire('sniper', 3);
    const before = squadPower(state);
    expect(run(state, { type: 'assign', role: 'sniper', playerId: found.id }).ok).toBe(true);
    expect(starter(state, 'sniper')).toBe(found);
    expect(bench(state)).toHaveLength(1);
    expect(squadPower(state)).toBeGreaterThan(before);

    const { entry, captain } = state.lineup;
    run(state, { type: 'assign', role: 'entry', playerId: captain });
    expect(state.lineup.entry).toBe(captain);
    expect(state.lineup.captain).toBe(entry);
    expect(new Set(Object.values(state.lineup)).size).toBe(5);
    expect(state.career.swaps).toBe(2);
  });

  it('can be previewed without touching anything', () => {
    const found = hire('lurker', 2);
    const snapshot = structuredClone(state);
    const after = squadPower(state, lineupWith(state, 'lurker', found.id));
    expect(state).toEqual(snapshot);
    run(state, { type: 'assign', role: 'lurker', playerId: found.id });
    expect(squadPower(state)).toBe(after);
  });

  it('finds the best five there are, out of position where that pays', () => {
    const rng = new Rng(12);
    const everyLineup = (players: Player[]): Lineup[] => {
      const all: Lineup[] = [];
      const place = (at: number, used: Set<number>, lineup: Partial<Lineup>) => {
        if (at === ROLE_IDS.length) return void all.push({ ...lineup } as Lineup);
        for (const p of players) {
          if (used.has(p.id)) continue;
          used.add(p.id);
          place(at + 1, used, { ...lineup, [ROLE_IDS[at]!]: p.id });
          used.delete(p.id);
        }
      };
      place(0, new Set(), {});
      return all;
    };
    let moved = 0;
    for (let round = 0; round < 25; round++) {
      state = newGame(round + 1);
      state.pages = round % 2 ? ['flex'] : [];
      for (let i = 0; i < 3; i++) hire(rng.pick(ROLE_IDS), rng.int(5), round * 10 + i);
      const best = Math.max(...everyLineup(state.players).map((l) => squadPower(state, l)));
      const five = bestFive(state);
      expect(squadPower(state, five)).toBe(best);
      if (ROLE_IDS.some((role) => state.players.find((p) => p.id === five[role])!.role !== role)) moved++;
    }
    expect(moved).toBeGreaterThan(2);
  });

  it('keeps everybody where they are when it makes no difference', () => {
    expect(bestFive(state)).toEqual(state.lineup);
    expect(run(state, { type: 'bestFive' }).ok).toBe(false);
  });

  it('sells only from the bench, even in the middle of a match', () => {
    expect(run(state, { type: 'sell', playerId: state.lineup.entry }).ok).toBe(false);
    const found = hire('entry', 2);
    const old = starter(state, 'entry');
    advance(state, 10);
    run(state, { type: 'assign', role: 'entry', playerId: found.id });
    const { cash } = state;
    const price = sellPrice(state, old);
    expect(price).toBeLessThan(askingPrice(state, old));
    expect(run(state, { type: 'sell', playerId: old.id }).ok).toBe(true);
    expect(state.cash).toBe(cash + price);
    expect(() => advance(state, 600)).not.toThrow();
  });

  it('can be handed to the staff only once the playbook says so', () => {
    expect(run(state, { type: 'auto', job: 'five', on: true }).ok).toBe(false);
    hire('captain', 4);
    advance(state, 200);
    expect(starter(state, 'captain').rarity).toBe(0);
    state.pages = ['rotation'];
    expect(run(state, { type: 'auto', job: 'five', on: true }).ok).toBe(true);
    advance(state, 200);
    expect(starter(state, 'captain').rarity).toBe(4);
  });
});

describe('spending', () => {
  it('costs the same to buy ten at once as ten in a row', () => {
    const bulk = newGame(1);
    bulk.cash = state.cash = 1e6;
    run(bulk, { type: 'drill', stat: 'nerve', levels: 10 });
    for (let i = 0; i < 10; i++) run(state, { type: 'drill', stat: 'nerve', levels: 1 });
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

  it('can spread drills evenly in one go', () => {
    state.cash = 5000;
    run(state, { type: 'drill', stat: 'attack', levels: 6 });
    expect(run(state, { type: 'drillEvenly' }).ok).toBe(true);
    const levels = STAT_IDS.map((stat) => state.drills[stat]);
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThanOrEqual(1);
    expect(state.cash).toBeGreaterThanOrEqual(0);
    expect(state.cash).toBeLessThan(drillPrice(state, Math.min(...levels)));
    expect(run(state, { type: 'drillEvenly' }).ok).toBe(false);
  });

  it.each(FACILITY_IDS)('feels the %s upgrade the second it is paid for', (id) => {
    // Everything a player sees an upgrade by: the cash per second on top, the prize of a win, the price of a drill.
    const signs = (s: GameState) => [sponsorRate(s), matchPrize(s, true), 1 / drillPrice(s, 30)];
    for (const level of [0, 5, 24]) {
      const club = clubAt(FACILITIES[id].unlockRank + level, 5);
      club.facilities = { partnerships: level, travel: level, studio: level, coaches: level };
      club.cash = 1e12;
      const before = signs(club);
      expect(run(club, { type: 'build', facility: id, levels: 1 }).ok).toBe(true);
      const gains = signs(club).map((now, i) => now / before[i]!);
      expect(Math.max(...gains)).toBeGreaterThan(1.015);
      expect(Math.min(...gains)).toBe(1);
    }
  });

  it('keeps locked facilities locked, and stops at the top level', () => {
    state.cash = 1e15;
    expect(run(state, { type: 'build', facility: 'coaches', levels: 1 }).ok).toBe(false);
    expect(state.cash).toBe(1e15);
    state.era.bestRank = 3;
    const before = drillPrice(state, 10);
    expect(run(state, { type: 'build', facility: 'coaches', levels: 99 }).ok).toBe(true);
    expect(state.facilities.coaches).toBe(25);
    expect(drillPrice(state, 10)).toBeLessThan(before * 0.55);
    expect(run(state, { type: 'build', facility: 'coaches', levels: 1 }).ok).toBe(false);
  });

  it('adds roster places for clout, each dearer than the last, up to a limit', () => {
    state.clout = 1000;
    const places = rosterMax(state);
    const first = slotPrice(state);
    run(state, { type: 'addSlot' });
    expect(rosterMax(state)).toBe(places + 1);
    expect(slotPrice(state)).toBeGreaterThan(first);
    while (run(state, { type: 'addSlot' }).ok);
    expect(state.extraSlots).toBe(BALANCE.clout.slotsMax);
  });
});

it('cards and matches judge a position the same way', () => {
  const player = starter(state, 'support');
  expect(powerIn(state, player, 'support')).toBe(Math.round(roleRating(player.stats, 'support')));
});
