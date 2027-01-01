import { describe, expect, it } from 'vitest';
import { MAP_IDS } from '../../src/content/maps.ts';
import { PLAN_IDS, type Check } from '../../src/content/plans.ts';
import { ROLE_IDS } from '../../src/content/roles.ts';
import { eachStat, STAT_IDS, type StatId } from '../../src/content/stats.ts';
import {
  chanceFrom,
  edge,
  formFor,
  matchInput,
  opponent,
  paperChance,
  playMatch,
  Rng,
  squadPower,
  squadSheet,
  statWeights,
  tallyChecks,
  teamStats,
  withForm,
  advance,
} from '../../src/engine/index.ts';
import { rivalForm } from '../../src/engine/staff.ts';
import { clubAt, plainTeam, winRate } from '../helpers.ts';

const even = (seed: number, log = false) =>
  playMatch({ home: plainTeam(50), away: plainTeam(50), map: MAP_IDS[seed % MAP_IDS.length]!, favours: null, seed }, log);
const logit = (p: number) => Math.log(p / (1 - p));

describe('a match', () => {
  it('replays identically, with or without the round-by-round log', () => {
    for (let seed = 0; seed < 200; seed++) {
      const quick = even(seed);
      const full = even(seed, true);
      expect(full.score).toEqual(quick.score);
      expect(full.lines).toEqual(quick.lines);
      expect(full.checks).toEqual(quick.checks);
      expect(full.log).toHaveLength(quick.rounds);
      expect(quick.log).toHaveLength(0);
    }
  });

  it('always ends on a legal score', () => {
    for (let seed = 0; seed < 3000; seed++) {
      const { score, winner, rounds } = even(seed);
      const [won, lost] = [score[winner], score[winner === 0 ? 1 : 0]];
      expect(won + lost).toBe(rounds);
      expect(won).toBeGreaterThan(lost);
      if (rounds <= 24) expect(won).toBe(13);
      else expect(lost).toBeGreaterThanOrEqual(12);
    }
  });

  it('tells a story that adds up', () => {
    for (let seed = 0; seed < 300; seed++) {
      const { log, lines, score, checks } = even(seed, true);
      const kills = [0, 0];
      const won = [0, 0];
      for (const round of log) {
        const dead = [new Set<number>(), new Set<number>()];
        for (const k of round.kills) {
          const victims = dead[k.team === 0 ? 1 : 0]!;
          expect(dead[k.team]!.has(k.killer)).toBe(false); // the dead do not shoot
          expect(victims.has(k.victim)).toBe(false); // and nobody dies twice
          expect(k.assist).not.toBe(k.killer);
          victims.add(k.victim);
          kills[k.team]!++;
        }
        if (round.end === 'defuse') expect(round.plantedAfter).toBeGreaterThan(0);
        if (round.end === 'time') expect(round.plantedAfter).toBe(-1);
        if (round.clutch) expect(dead[round.winner]!.size).toBe(4);
        won[round.winner]!++;
        expect(round.score).toEqual(won);
      }
      expect(won).toEqual(score);
      for (const t of [0, 1] as const) {
        expect(lines[t].reduce((n, l) => n + l.kills, 0)).toBe(kills[t]);
        expect(lines[t].reduce((n, l) => n + l.deaths, 0)).toBe(kills[t === 0 ? 1 : 0]);
      }
      // Every duel was a check of one stat, and counting them live gives the same tally.
      expect(tallyChecks(log)).toEqual(checks);
      expect(STAT_IDS.reduce((n, stat) => n + checks[stat][0], 0)).toBe(kills[0]);
    }
  });

  it('can be replayed from the save while it is live', () => {
    const state = clubAt(8, 3);
    for (let i = 0; i < 40; i++) {
      advance(state, 37);
      const { match } = state;
      if (match) expect(playMatch(matchInput(state, match), true).score).toEqual(match.score);
    }
  });
});

describe('the five stats', () => {
  it('are all worth about the same, so Power is an honest number', () => {
    const worth = (stat: StatId) => {
      let sum = 0;
      // Every plan meets two others, so none of them is counted more than the rest.
      for (const [i, ours] of PLAN_IDS.entries()) {
        for (const step of [1, 2]) {
          const better = plainTeam({ ...eachStat(() => 50), [stat]: 62 }, ours);
          sum += logit(winRate(better, plainTeam(50, PLAN_IDS[(i + step) % PLAN_IDS.length]), 900));
        }
      }
      return sum / 8 / 12;
    };
    const all = STAT_IDS.map(worth);
    const average = all.reduce((a, b) => a + b, 0) / all.length;
    for (const one of all) expect(Math.abs(one / average - 1)).toBeLessThan(0.15);
  });

  it('decide the checks they are named after', () => {
    const sharp = { ...eachStat(() => 50), nerve: 80 };
    const totals = Object.fromEntries(STAT_IDS.map((stat) => [stat, [0, 0]])) as Record<StatId, [number, number]>;
    for (let seed = 0; seed < 400; seed++) {
      const { checks } = playMatch({ home: plainTeam(sharp), away: plainTeam(50), map: 'tramline', favours: null, seed });
      for (const stat of STAT_IDS) for (const side of [0, 1] as const) totals[stat][side] += checks[stat][side];
    }
    const share = (stat: StatId) => totals[stat][0] / (totals[stat][0] + totals[stat][1]);
    expect(share('nerve')).toBeGreaterThan(0.65);
    expect(share('tactics')).toBeLessThan(0.58);
  });

  it('come up more often when a plan or the patch calls for them', () => {
    const count = (plan: 'rush' | 'slow', favours: Check | null) => {
      let nerve = 0;
      let all = 0;
      for (let seed = 0; seed < 300; seed++) {
        const { checks } = playMatch({ home: plainTeam(50, plan), away: plainTeam(50), map: 'tramline', favours, seed });
        nerve += checks.nerve[0] + checks.nerve[1];
        for (const stat of STAT_IDS) all += checks[stat][0] + checks[stat][1];
      }
      return nerve / all;
    };
    const without = count('rush', null);
    expect(count('slow', null)).toBeGreaterThan(without + 0.15);
    expect(count('rush', 'nerve')).toBeGreaterThan(without + 0.05);
  });
});

describe('fairness', () => {
  it('is a coin flip between equals, on either side of the map', () => {
    expect(winRate(plainTeam(50), plainTeam(50), 4000)).toBeCloseTo(0.5, 1);
    let attack = 0;
    let rounds = 0;
    for (let seed = 0; seed < 1200; seed++) {
      for (const round of even(seed, true).log) {
        rounds++;
        if (round.winner === round.attackers) attack++;
      }
    }
    expect(attack / rounds).toBeGreaterThan(0.45);
    expect(attack / rounds).toBeLessThan(0.55);
  });

  it('rates an ordinary game at about 1.00', () => {
    let total = 0;
    let players = 0;
    for (let seed = 0; seed < 1000; seed++) for (const team of even(seed).lines) for (const l of team) (total += l.rating), players++;
    expect(total / players).toBeGreaterThan(0.93);
    expect(total / players).toBeLessThan(1.07);
  });
});

describe('the odds on screen', () => {
  // Real clubs against real league opponents, with everybody's form left to chance.
  const rng = new Rng(5);
  const seen: { edge: number; paper: number; won: number }[] = [];
  for (let club = 0; club < 40; club++) {
    const state = clubAt(rng.int(30), club + 1);
    for (let index = 0; index < 3; index++) {
      const plan = rng.pick(PLAN_IDS);
      const them = opponent(state, index).sheet;
      const us = squadSheet(state, state.lineup, plan);
      const favours = rng.pick(['reaction', 'tactics', 'nerve', 'fight', null] as const);
      let won = 0;
      for (let i = 0; i < 150; i++) {
        const seed = rng.int(1e9);
        const home = withForm(us, ROLE_IDS.map((_, j) => formFor(seed, j)));
        const away = withForm(them, rivalForm(seed, them));
        if (playMatch({ home, away, map: rng.pick(MAP_IDS), favours, seed }).winner === 0) won++;
      }
      seen.push({
        edge: edge(teamStats(us), teamStats(them), statWeights(us, them, favours)),
        paper: squadPower(state) - opponent(state, index).power,
        won: won / 150,
      });
    }
  }
  const miss = (chance: (one: (typeof seen)[number]) => number) =>
    seen.reduce((sum, one) => sum + Math.abs(chance(one) - one.won), 0) / seen.length;

  it('are close to what the simulator really does, stat by stat', () => {
    expect(miss((one) => chanceFrom(one.edge))).toBeLessThan(0.045);
  });

  it('are only a rough guide when all they know is Power', () => {
    const rough = miss((one) => paperChance(one.paper, 0));
    expect(rough).toBeGreaterThan(0.07);
    expect(rough).toBeLessThan(0.25);
  });
});

describe('form', () => {
  it('is settled by the match and the player, and stays small', () => {
    let total = 0;
    for (let i = 0; i < 4000; i++) {
      const form = formFor(i * 77, i % 40);
      expect(formFor(i * 77, i % 40)).toBe(form);
      expect(Math.abs(form)).toBeLessThanOrEqual(6);
      total += form;
    }
    expect(Math.abs(total / 4000)).toBeLessThan(0.2);
  });
});
