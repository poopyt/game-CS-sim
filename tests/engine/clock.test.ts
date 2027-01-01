import { describe, expect, it } from 'vitest';
import { advance, beatsForAbsence, catchUp, newGame, run, squadPower } from '../../src/engine/index.ts';

const HOUR = 3600;
const DAY = 24 * HOUR;

describe('time', () => {
  it('gives the same result however it is sliced', () => {
    const whole = newGame(42);
    const seconds = newGame(42);
    const uneven = newGame(42);
    advance(whole, DAY);
    for (let i = 0; i < DAY; i++) advance(seconds, 1);
    for (let left = DAY, i = 0; left > 0; i++) {
      const step = Math.min(left, 1 + ((i * 7919) % 977));
      advance(uneven, step);
      left -= step;
    }
    expect(seconds).toEqual(whole);
    expect(uneven).toEqual(whole);
  });

  it('treats being away exactly like leaving the game open', () => {
    const open = newGame(7);
    const closed = newGame(7);
    for (const s of [open, closed]) run(s, { type: 'train', role: 'entry', levels: 1 });
    advance(open, 9 * HOUR);
    const report = catchUp(closed, 9 * HOUR);
    expect(closed).toEqual(open);
    expect(report.matches).toBe(open.career.matches);
    expect(report.cash).toBeCloseTo(open.career.earned, 6);
    expect(report.toRank).toBe(open.league.rank);
  });

  it('counts a full day away in full, then slows down, then stops', () => {
    expect(beatsForAbsence(-50)).toBe(0);
    expect(beatsForAbsence(DAY)).toBe(DAY);
    expect(beatsForAbsence(3 * DAY)).toBe(DAY + (2 * DAY) / 4);
    expect(beatsForAbsence(90 * DAY)).toBe(beatsForAbsence(14 * DAY));
  });

  it('never leaves an idle squad stranded in a league it cannot handle', () => {
    for (const seed of [1, 2, 3, 4]) {
      const state = newGame(seed);
      const report = catchUp(state, DAY);
      // Untouched for a day: it climbs to its level and holds its own there.
      expect(report.wins / report.matches).toBeGreaterThan(0.25);
      expect(squadPower(state)).toBeGreaterThan(0);
    }
  });
});
