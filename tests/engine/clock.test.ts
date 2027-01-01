import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/balance/config.ts';
import { SPEEDS } from '../../src/content/speeds.ts';
import { advance, beatsForAbsence, catchUp, newGame, Rng, run } from '../../src/engine/index.ts';
import { clubAt, DAY, HOUR } from '../helpers.ts';

describe('time', () => {
  it.each([
    ['open', false],
    ['closed', true],
  ])('gives the same result however it is sliced, with the game %s', (_, away) => {
    const whole = newGame(42);
    const seconds = newGame(42);
    const uneven = newGame(42);
    const quiet = () => {};
    advance(whole, DAY, quiet, away);
    for (let i = 0; i < DAY; i++) advance(seconds, 1, quiet, away);
    for (let left = DAY, i = 0; left > 0; i++) {
      const step = Math.min(left, 1 + ((i * 7919) % 977));
      advance(uneven, step, quiet, away);
      left -= step;
    }
    expect(seconds).toEqual(whole);
    expect(uneven).toEqual(whole);
  });

  it('gives the same result however it is sliced, with the game opened, closed and set to other speeds in between', () => {
    const slices: ((i: number) => number)[] = [() => Infinity, () => 1, (i) => 1 + ((i * 7919) % 97)];
    const [whole, seconds, uneven] = slices.map((slice) => {
      const state = clubAt(5, 42);
      const rng = new Rng(3);
      let calls = 0;
      for (let part = 0; part < 150; part++) {
        run(state, { type: 'speed', speed: rng.pick(SPEEDS) });
        const away = rng.chance(0.3);
        for (let left = 1 + rng.int(600); left > 0; ) {
          const step = Math.min(left, slice(calls++));
          advance(state, step, () => {}, away);
          left -= step;
        }
      }
      return state;
    });
    expect(whole!.career.matches).toBeGreaterThan(150);
    expect(seconds).toEqual(whole);
    expect(uneven).toEqual(whole);
  });

  it('pays half while the game is closed, and changes nothing else', () => {
    const open = clubAt(7, 7);
    const closed = clubAt(7, 7);
    for (const s of [open, closed]) {
      s.cash = 1e6;
      expect(run(s, { type: 'upgradeScouts' }).ok).toBe(true);
      s.cash = 0;
    }
    advance(open, 9 * HOUR);
    const report = catchUp(closed, 9 * HOUR);
    expect(BALANCE.time.awayPay).toBe(0.5);
    expect(report.cash).toBeCloseTo(open.career.earned / 2, 4);
    expect(closed.cash).toBeCloseTo(open.cash / 2, 4);
    expect(closed.career.wins).toBe(open.career.wins);
    expect(closed.fans).toBe(open.fans);
    expect(closed.league).toEqual(open.league);
    expect(closed.scouting.level).toBe(2);
    expect(report.scouts).toBe(2);
    expect(report.matches).toBe(open.career.matches);
    expect(report.toRank).toBe(open.league.rank);
  });

  it('counts two days away in full, then slows down, then stops', () => {
    const full = BALANCE.time.awayFullHours * HOUR;
    expect(beatsForAbsence(-50)).toBe(0);
    expect(beatsForAbsence(full)).toBe(full);
    expect(beatsForAbsence(full + 4 * DAY)).toBe(full + DAY);
    expect(beatsForAbsence(90 * DAY)).toBe(beatsForAbsence(14 * DAY));
  });

  it('never leaves an idle squad stranded in a league it cannot handle', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const state = newGame(seed);
      catchUp(state, DAY);
      // Untouched for a day: it climbed to its level, and holds its own there.
      const { wins, matches } = state.career;
      advance(state, DAY);
      expect((state.career.wins - wins) / (state.career.matches - matches)).toBeGreaterThan(0.25);
    }
  });

  it('can put a whole day away behind it in no time', () => {
    const state = clubAt(25, 2);
    state.pages = ['film', 'odds', 'form', 'flex', 'tempo', 'answers', 'rotation'];
    const start = performance.now();
    catchUp(state, DAY);
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
