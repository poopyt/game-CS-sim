import { expect, it } from 'vitest';
import { playCareer, PROFILES } from '../../tools/bot.ts';

const DAY = 86_400;

it('just tapping whatever is affordable is a perfectly good way to play', () => {
  const career = playCareer(PROFILES.tapper, 28);
  expect(career.reached[24]).toBeLessThan(24 * DAY);
}, 60_000);
