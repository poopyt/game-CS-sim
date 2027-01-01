import { expect, it } from 'vitest';
import { playCareer, PROFILES } from '../../tools/bot.ts';

const DAY = 86_400;

it('living in the app is no shortcut, and neither is resetting at every chance', () => {
  // 21 check-ins a day, starting a new era for every single new rank.
  const career = playCareer({ ...PROFILES.devoted, eraGain: 1 }, 20);
  expect(career.reached[24] ?? Infinity).toBeGreaterThan(6 * DAY);
  expect(career.reached[29]).toBeUndefined();
}, 60_000);
