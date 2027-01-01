import { beforeAll, describe, expect, it } from 'vitest';
import { playCareer, PROFILES, type Career } from '../../tools/bot.ts';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * The shape of the whole game, played by a bot that checks in six times a day.
 * If a change breaks one of these, either the change or the target is wrong:
 * run `npm run balance`, look at the month, and decide which.
 */
describe('a month of regular play', () => {
  let career: Career;
  beforeAll(() => {
    career = playCareer(PROFILES.regular, 36);
  }, 60_000);

  const reached = (rank: number) => career.reached[rank] ?? Infinity;

  it('starts fast', () => {
    expect(reached(1)).toBeLessThan(10 * MINUTE);
    expect(reached(3)).toBeLessThan(30 * MINUTE);
    expect(reached(6)).toBeLessThan(5 * HOUR);
  });

  it('reaches the first new era around day two', () => {
    expect(career.eras[0]!.at).toBeGreaterThan(1 * DAY);
    expect(career.eras[0]!.at).toBeLessThan(3 * DAY);
  });

  it('reaches the top division in about four weeks', () => {
    expect(reached(29)).toBeGreaterThan(21 * DAY);
    expect(reached(29)).toBeLessThan(36 * DAY);
  });

  it('never stalls: a new record at least every ten days', () => {
    for (let r = 1; r <= 29; r++) expect(reached(r) - reached(r - 1)).toBeLessThan(10 * DAY);
  });

  it('always has something to spend money on', () => {
    expect(career.emptySessions / career.sessions).toBeLessThan(0.05);
  });

  it('keeps a full squad of top talent for the end of the climb', () => {
    expect(career.days[2]!.talent).toBeLessThan(4.6);
    expect(career.days[6]!.talent).toBeLessThan(5.4);
  });

  it('keeps every number finite and readable', () => {
    for (const d of career.days) {
      expect(Number.isFinite(d.power)).toBe(true);
      expect(d.rate).toBeLessThan(1e30);
    }
  });
});
