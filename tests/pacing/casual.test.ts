import { expect, it } from 'vitest';
import { playCareer, PROFILES } from '../../tools/bot.ts';

const DAY = 86_400;

it('three short check-ins a day get nearly as far', () => {
  const career = playCareer(PROFILES.casual, 28);
  expect(career.reached[12]).toBeLessThan(2 * DAY);
  expect(career.reached[24]).toBeLessThan(24 * DAY);
  expect(career.emptySessions / career.sessions).toBeLessThan(0.1);
}, 60_000);
