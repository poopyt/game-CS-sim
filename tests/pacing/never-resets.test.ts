import { expect, it } from 'vitest';
import { playCareer, PROFILES } from '../../tools/bot.ts';

it('never starting a new era works, but the climb runs dry', () => {
  // The regular test holds the other half: with eras, rank 26 and more by week four.
  const { days, emptySessions, sessions } = playCareer(PROFILES.onelife, 24);
  expect(days[13]!.best).toBeGreaterThan(20);
  expect(days[23]!.best - days[13]!.best).toBeLessThan(4);
  expect(emptySessions / sessions).toBeGreaterThan(0.2);
}, 60_000);
