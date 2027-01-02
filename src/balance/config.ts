/**
 * Every global number that decides how fast the game moves. Per-item numbers
 * (what a facility costs, how good a rarity is) sit next to the item in
 * src/content.
 *
 * Change something here, then run `npm run balance` to see what it does to a
 * month of play. docs/SCALING.md explains how the pieces fit together.
 */
export const BALANCE = {
  /** One beat is one second of game time. Nothing happens between beats. */
  time: {
    /**
     * At the normal speed. Prizes, fans and experience come by the match, so
     * whoever makes matches longer raises those as well, or the climb slows down.
     */
    beatsPerRound: 4,
    /** Breather between matches. */
    breakBeats: 8,
    /** While the game is closed, all money comes in at this rate. Matches and building go on as normal. */
    awayPay: 0.5,
    /** Time away counts in full up to this long... */
    awayFullHours: 48,
    /** ...then at this fraction... */
    awaySlowRate: 0.25,
    /** ...up to this much real time. */
    awayMaxDays: 14,
  },

  start: {
    cash: 60,
  },

  /** Points everywhere are stat points. Team Power is the five team stats added up. */
  players: {
    /** Variation in Power between two players of the same rarity. */
    spread: 3,
    /** How strongly a player's stats follow their position, and how much they vary on their own. */
    profile: 2,
    variation: 0.18,
    /** Playing for you adds up to this much to every stat, half of it by `experienceHalf` matches. */
    experienceMax: 8,
    experienceHalf: 300,
    /** Share of every stat lost out of position, until the club has the Flex drills page. */
    offPosition: 0.1,
  },

  /** Player upgrades. What each habit does is in content/habits.ts. */
  habits: {
    /** Open for good once the club has reached this rank in any era. */
    unlockRank: 18,
    /** Levels of each habit. */
    levels: 5,
    /** The same for every player, habit and era: the first level, and how much dearer each next one of that habit gets. */
    baseCost: 20e6,
    costGrowth: 6,
  },

  match: {
    /** Everyone has better and worse days: points on every stat, typically and at most. */
    form: 3,
    formMax: 6,
  },

  /** Each level is one more point of one stat for the whole team. */
  drills: {
    baseCost: 20,
    costGrowth: 1.4,
  },

  /** What stands in the way, in Team Power. */
  ladder: {
    /**
     * The middle team: base + step * rank ^ bend. Slightly bent, because better
     * players come in fast at first and ever more slowly after that.
     */
    base: 184,
    step: 29.1,
    bend: 0.9,
    /** From where player upgrades open, teams have them too: this much more per rank, and at most this much. */
    habits: 5.5,
    habitsMax: 140,
    /** Weakest and strongest team in a group, relative to the middle. */
    weakest: -16,
    strongest: 14,
    /** The team guarding each new league, relative to the middle of that league's first division. */
    gatekeeper: -8,
    /** They play an extreme version of their style: this many times the usual skew. */
    gatekeeperSkew: 1.5,
    /** Wait after a lost play-off, times the number of leagues already behind us. */
    rematchMinutes: 10,
    promoted: 2,
    /** Strength it takes to go up, match-ups included, relative to the middle team up there. */
    ready: -10,
    /** Promotion skips any rank whose best team we would outclass by this much. */
    skipEdge: 15,
    /** Seasons a rival team stays in its division. */
    rivalStays: 24,
    /** How much rivals vary within their style. Less than our players do, so a style can be trusted. */
    rivalVariation: 0.08,
  },

  /** All income is quoted against one number: base income per second at a rank. */
  income: {
    base: 2,
    perRank: 1.3,
    /** Prizes, in seconds of base income. */
    win: 267,
    loss: 40,
    /** Season payout by finishing place, in seconds of base income. */
    places: [800, 480, 290, 190, 130, 90, 70, 40],
  },

  /** Fans turn into sponsor money, with diminishing returns. */
  fans: {
    win: 16,
    loss: 4,
    perRank: 1.22,
    /** Sponsor income is multiplied by (1 + fans / scale) ^ power. */
    scale: 100,
    power: 0.1,
  },

  scouting: {
    reportMinutes: 10,
    /** Players in a report. */
    least: 10,
    most: 20,
    /** Players you can have under contract, and hold between reports (more with the Watch list page). */
    roster: 12,
    held: 1,
    heldMore: 3,
    /** Asking price in minutes of base income: for a Power of 40, and how it grows per point. */
    priceMinutes: 1.5,
    priceGrowth: 1.12,
    /** Share of the asking price you get back when you sell. */
    sellShare: 0.4,
    /** A level the scouts have had in an earlier era costs this fraction of the money and the time. */
    rebuild: 0.1,
    /** With the Old contacts page, new eras start this many levels below the best one so far. */
    contactsBehind: 3,
  },

  /** What clout buys: choices and time, never strength or money. */
  clout: {
    report: 5,
    reportFor: 10,
    teach: 25,
    /** An extra roster place, and how much dearer each next one gets. */
    slot: 15,
    slotStep: 5,
    slotsMax: 8,
    /** Minutes of scout building time that one clout saves. */
    minutes: 12,
  },

  /** A new version of Breachline ships: the ladder resets, the playbook does not. */
  era: {
    unlockRank: 12,
    /**
     * Pages come from the best rank ever banked: `firstPages` at unlockRank,
     * then this many for each rank past it. Only a new record adds any, so
     * repeating short eras is pointless.
     */
    firstPages: 2,
    pagesPerRank: 2 / 3,
    /** A small income bonus that grows the same way. */
    first: 1.2,
    perRank: 1.05,
  },
};

export type Balance = typeof BALANCE;
