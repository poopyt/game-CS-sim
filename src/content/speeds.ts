/**
 * How fast matches go by. Two is the normal speed: the climb is tuned for it,
 * and matches played while the game is closed run at it. The slower ones are
 * there to read along.
 */
export const SPEEDS = [0.5, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];
export const NORMAL_SPEED: Speed = 2;
