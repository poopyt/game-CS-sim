import type { Stats } from './stats.ts';

/**
 * Player upgrades: good habits that one player picks up, level by level. They
 * belong to that player. Whoever is sold takes them along, and whoever comes
 * into the next era keeps them.
 */
export interface HabitDef {
  name: string;
  blurb: string;
  /**
   * What each level adds to the player's own stats, in percent. Every habit
   * adds up to 7 on paper, but positions use the stats differently, so each one
   * has a habit that suits it best. All of them together add the same to every
   * stat: 7% per level.
   */
  adds: Stats;
}

export const HABITS = {
  grass: {
    name: 'Touching grass',
    blurb: 'Sunlight, other people, a dog. The next clutch feels smaller.',
    adds: { attack: 1, defense: 1, reaction: 1, tactics: 1, nerve: 4 },
  },
  focus: {
    name: 'Focus',
    blurb: 'One game at a time, and the phone stays in the kitchen.',
    adds: { attack: 0, defense: 0, reaction: 3, tactics: 6, nerve: 0 },
  },
  endurance: {
    name: 'Endurance',
    blurb: 'Stairs instead of the lift. Still awake in round thirty.',
    adds: { attack: 0, defense: 6, reaction: 0, tactics: 0, nerve: 3 },
  },
  aim: {
    name: 'Aim routine',
    blurb: 'Twenty minutes of moving dots before breakfast.',
    adds: { attack: 6, defense: 0, reaction: 3, tactics: 0, nerve: 0 },
  },
} as const satisfies Record<string, HabitDef>;

export type HabitId = keyof typeof HABITS;
export const HABIT_IDS = Object.keys(HABITS) as HabitId[];
