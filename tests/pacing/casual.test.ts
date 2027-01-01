import { expect, it } from 'vitest';
import { playCareer, PROFILES } from '../../tools/bot.ts';

const DAY = 86_400;

it('three short check-ins a day still gets to the top, just a little later', () => {
  const career = playCareer(PROFILES.casual, 46);
  expect(career.reached[29]).toBeGreaterThan(24 * DAY);
  expect(career.reached[29]).toBeLessThan(46 * DAY);
}, 60_000);
