import { describe, expect, it } from 'vitest';
import { MAP_IDS } from '../../src/content/maps.ts';
import { opponentSheet, newGame, playMatch, Rng, winChance } from '../../src/engine/index.ts';
import { oddTeam, plainTeam, winRate } from '../helpers.ts';

const even = (seed: number, log = false) =>
  playMatch({ home: plainTeam(100), away: plainTeam(100), map: MAP_IDS[seed % MAP_IDS.length]!, seed }, log);

describe('a match', () => {
  it('replays identically, with or without the round-by-round log', () => {
    for (let seed = 0; seed < 200; seed++) {
      const quick = even(seed);
      const full = even(seed, true);
      expect(full.score).toEqual(quick.score);
      expect(full.lines).toEqual(quick.lines);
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
      const { log, lines, score } = even(seed, true);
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
    }
  });
});

describe('fairness', () => {
  it('is a coin flip between equals, and depends only on the ratio of strength', () => {
    expect(winRate(plainTeam(100), plainTeam(100), 4000)).toBeCloseTo(0.5, 1);
    const small = winRate(plainTeam(125), plainTeam(100), 1500);
    const huge = winRate(plainTeam(125e9), plainTeam(100e9), 1500);
    expect(huge).toBeCloseTo(small, 2);
  });

  it('rewards strength the way the difficulty curve assumes', () => {
    // winChance is the shortcut used for matches we are not in. If the
    // simulator drifts away from it, the league around us stops making sense.
    for (const edge of [0.8, 1.1, 1.25, 1.55]) {
      const real = winRate(plainTeam(100 * edge), plainTeam(100), 3000);
      expect(Math.abs(real - winChance(edge, 1))).toBeLessThan(0.04);
    }
  });

  it('keeps Power honest: equal Power means an even match, whatever the build', () => {
    const rng = new Rng(99);
    let miss = 0;
    const pairs = 24;
    for (let i = 0; i < pairs; i++) {
      const rate = winRate(oddTeam(rng, 100), oddTeam(rng, 100), 400, i * 1000);
      expect(rate).toBeGreaterThan(0.38);
      expect(rate).toBeLessThan(0.62);
      miss += Math.abs(rate - 0.5) / pairs;
    }
    expect(miss).toBeLessThan(0.04);
  });

  it('gives neither side of the map a big advantage', () => {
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
    let sum = 0;
    let count = 0;
    for (let seed = 0; seed < 1000; seed++) for (const team of even(seed).lines) for (const l of team) (sum += l.rating), count++;
    expect(sum / count).toBeGreaterThan(0.95);
    expect(sum / count).toBeLessThan(1.05);
  });
});

it('a live match can be replayed from the save', async () => {
  const { advance } = await import('../../src/engine/index.ts');
  const state = newGame(3);
  for (let i = 0; i < 40; i++) {
    advance(state, 37);
    const m = state.match;
    if (!m) continue;
    const replay = playMatch({ home: m.us, away: opponentSheet(state, m.opponent), map: m.map, seed: m.seed }, true);
    expect(replay.score).toEqual(m.score);
  }
});
