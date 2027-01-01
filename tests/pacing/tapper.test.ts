import { expect, it } from 'vitest';
import { playCareer, PROFILES } from '../../tools/bot.ts';

const DAY = 86_400;

it('just tapping the cheapest upgrade is a perfectly good way to play', () => {
  const career = playCareer(PROFILES.tapper, 38);
  expect(career.reached[29]).toBeLessThan(38 * DAY);
}, 60_000);
