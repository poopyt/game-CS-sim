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
    career = playCareer(PROFILES.regular, 30);
  }, 60_000);

  const reached = (rank: number) => career.reached[rank] ?? Infinity;

  it('starts fast', () => {
    expect(reached(1)).toBeLessThan(12 * MINUTE);
    expect(reached(3)).toBeLessThan(50 * MINUTE);
    expect(reached(6)).toBeLessThan(3 * HOUR);
    expect(reached(12)).toBeLessThan(1 * DAY);
  });

  it('reaches the first new era on day one or two', () => {
    expect(career.eras[0]!.at).toBeGreaterThan(0.8 * DAY);
    expect(career.eras[0]!.at).toBeLessThan(3 * DAY);
  });

  it('is within sight of the top division after four weeks', () => {
    expect(reached(20)).toBeGreaterThan(2 * DAY);
    expect(reached(24)).toBeGreaterThan(6 * DAY);
    expect(reached(24)).toBeLessThan(18 * DAY);
    expect(reached(26)).toBeLessThan(28 * DAY);
  });

  it('never stalls: a new record at least every ten days', () => {
    for (let r = 1; r <= 26; r++) expect(reached(r) - reached(r - 1)).toBeLessThan(10 * DAY);
  });

  it('always has something to do', () => {
    expect(career.emptySessions / career.sessions).toBeLessThan(0.1);
  });

  it('wins about half its matches, whatever the rank', () => {
    const settled = career.days.slice(2);
    const average = settled.reduce((sum, d) => sum + d.winRate, 0) / settled.length;
    expect(average).toBeGreaterThan(0.42);
    expect(average).toBeLessThan(0.58);
  });

  it('keeps a full squad of Legendaries for the end of the climb', () => {
    expect(career.days[2]!.rarity).toBeLessThan(4.2);
    expect(career.days[13]!.rarity).toBeLessThan(5);
  });

  it('keeps every number finite', () => {
    for (const d of career.days) for (const value of Object.values(d)) expect(Number.isFinite(value)).toBe(true);
    expect(JSON.stringify(career.state)).not.toContain('NaN');
  });
});
