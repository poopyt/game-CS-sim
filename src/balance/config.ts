/**
 * Every global number that decides how fast the game moves. Per-item numbers
 * (what a facility costs, how rare a tier is) sit next to the item in
 * src/content.
 *
 * Change something here, then run `npm run balance` to see what it does to a
 * month of play. docs/SCALING.md explains how the pieces fit together.
 */
export const BALANCE = {
  /** One beat is one second of game time. Nothing happens between beats. */
  time: {
    beatsPerRound: 3,
    /** Breather between matches. */
    breakBeats: 6,
    /** Time away counts in full up to this long... */
    awayFullHours: 24,
    /** ...then at this fraction... */
    awaySlowRate: 0.25,
    /** ...up to this much real time. */
    awayMaxDays: 14,
  },

  start: {
    cash: 40,
  },

  /** What the squad is worth. */
  strength: {
    /** Power of a fresh squad of Ladder Kids. Purely cosmetic scale. */
    base: 100,
    /** Each training level multiplies a role by this. */
    perLevel: 1.03,
    /** Extra jump at every milestone level. */
    milestoneEvery: 25,
    milestoneMult: 1.2,
    /** Playing for you makes a player better: up to +max, half of it by `half` matches. */
    experienceMax: 0.25,
    experienceHalf: 300,
    /** Natural variation between two players of the same tier. */
    talentSpread: 0.06,
    shapeSpread: 0.12,
  },

  training: {
    baseCost: 10,
    costGrowth: 1.15,
  },

  /** What stands in the way. */
  ladder: {
    /** Power of the middle team at rank 0. */
    basePower: 88,
    /** Each rank up multiplies that by this. */
    powerGrowth: 1.55,
    /** Weakest and strongest team in a group, relative to the middle. */
    weakest: 0.78,
    strongest: 1.2,
    promoted: 2,
    /** Promotion skips any rank whose best team we would outclass by this much. */
    skipEdge: 1.5,
  },

  /** All income is quoted against one number: base income per second at a rank. */
  income: {
    base: 2,
    perRank: 1.6,
    /** Prizes, in seconds of base income. */
    win: 50,
    loss: 12,
    /** Season payout by finishing place, in seconds of base income. */
    places: [240, 150, 90, 60, 45, 30, 20, 10],
  },

  /** Fans turn into sponsor money, with diminishing returns. */
  fans: {
    win: 12,
    loss: 3,
    perRank: 1.4,
    /** Sponsor income is multiplied by (1 + fans / scale) ^ power. */
    scale: 150,
    power: 0.3,
  },

  scouting: {
    beatsPerFind: 240,
    /** Scouts hear about better players as you climb. */
    eyePerRank: 0.015,
    rosterMax: 10,
  },

  /** Income facilities jump at milestones, so old ones stay worth building. */
  facilities: {
    milestoneEvery: 25,
    milestoneMult: 1.5,
  },

  /** A new version of the shooter ships: the ladder resets, your legacy does not. */
  era: {
    unlockRank: 12,
    /**
     * Legacy is the best rank ever banked by ending an era there. It multiplies
     * income by `first` at unlockRank, and by `perRank` more for each rank past
     * it. Only a new record adds anything, so repeating short eras is pointless.
     */
    first: 1.5,
    perRank: 1.1,
    /** Strength gets the income bonus raised to this power. */
    strengthPower: 0.35,
  },
};

export type Balance = typeof BALANCE;
