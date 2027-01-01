import { describe, expect, it } from 'vitest';
import { advance, groupSize, newGame, opponentPower, opponentSheet, powerToEnter, rankPower, sheetPower } from '../../src/engine/index.ts';
import { nameKey } from '../../src/content/names.ts';
import { fixtures } from '../../src/engine/league.ts';

describe('the league', () => {
  it.each([4, 6, 8])('has everybody in a group of %i meet everybody once', (teams) => {
    const met = new Set<string>();
    for (let day = 0; day < teams - 1; day++) {
      const pairs = fixtures(teams, day);
      expect(new Set(pairs.flat()).size).toBe(teams);
      for (const [a, b] of pairs) met.add([a, b].sort((x, y) => x - y).join('-'));
    }
    expect(met.size).toBe((teams * (teams - 1)) / 2);
  });

  it('saves the toughest opponent for last', () => {
    const state = newGame(5);
    state.league.rank = 9;
    const powers = Array.from({ length: groupSize(9) - 1 }, (_, i) => opponentPower(state, i));
    expect(powers.at(-1)).toBe(Math.max(...powers));
    expect(powers[0]).toBe(Math.min(...powers));
  });

  it('fields opponents whose line-up matches their advertised power', () => {
    const state = newGame(5);
    for (const rank of [0, 4, 12, 29, 60]) {
      state.league.rank = rank;
      for (let i = 0; i < groupSize(rank) - 1; i++) {
        const sheet = opponentSheet(state, i);
        expect(sheetPower(sheet) / opponentPower(state, i)).toBeCloseTo(1, 9);
        expect(new Set(sheet.fighters.map((f) => f.handle)).size).toBe(5);
        expect(opponentSheet(state, i)).toEqual(sheet);
      }
    }
  });

  it('never has two people or two teams you could mix up', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const state = newGame(seed);
      advance(state, 2 * 3600);
      state.league.rank = seed % 30;
      // Everyone who could ever be in the same match, on the bench, or on the shortlist.
      const ours = [...state.players, ...Object.values(state.scouting.shortlist)].map((p) => nameKey(p.handle));
      expect(new Set(ours).size).toBe(ours.length);
      const teams = Array.from({ length: groupSize(seed % 30) - 1 }, (_, i) => opponentSheet(state, i));
      for (const team of teams) {
        const theirs = team.fighters.map((f) => nameKey(f.handle));
        expect(new Set([...ours, ...theirs]).size).toBe(ours.length + 5);
      }
      const words = teams.flatMap((t) => t.name.split(/ (?=[^ ]+$)/));
      expect(new Set(words).size).toBe(words.length);
    }
  });

  it('only promotes squads strong enough to compete', () => {
    const state = newGame(11);
    let held = 0;
    advance(state, 3 * 86_400, (e) => {
      if (e.type !== 'season') return;
      if (e.tooWeak) held++;
      if (e.promotedTo !== null) expect(e.place).toBeLessThan(2);
    });
    expect(held).toBeGreaterThan(0);
    expect(powerToEnter(state.league.rank)).toBeLessThan(rankPower(state.league.rank));
  });

  it('never relegates', () => {
    const state = newGame(8);
    let rank = 0;
    advance(state, 2 * 86_400, () => {
      expect(state.league.rank).toBeGreaterThanOrEqual(rank);
      rank = state.league.rank;
    });
  });
});
