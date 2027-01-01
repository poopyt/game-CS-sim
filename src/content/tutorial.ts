/**
 * The tutorial, step by step. A new career starts at the first one. Until the
 * last one is done, the club can do nothing but what the step asks for.
 *
 * Steps are found by their id in the save, so an id is never renamed.
 */

/** What opens along the way. 'everything' is the rest of the game. */
export type Feature = 'drills' | 'upgrades' | 'scouts' | 'squad' | 'level' | 'everything';

/** The part of a page a step is about. */
export type Spot = 'live' | 'drills' | 'upgrades' | 'report' | 'bench' | 'five' | 'level';

/** What a step has the player do. The names are those of the commands. */
export type Deed = 'drill' | 'build' | 'sign' | 'assign' | 'upgradeScouts';

export interface StepDef {
  page: 'home' | 'squad' | 'scouts';
  /** What to look at, or null for the step that closes the tutorial with a page of its own. */
  spot: Spot | null;
  opens?: Feature;
  title: string;
  /** {new} is the player just signed, {old} the one they replace, {role} their position. */
  text: string;
  /** Said instead while another page is open: why to go to this one. */
  way?: string;
  /** What finishes the step. A step without one is only read, and ends with a button. */
  deed?: Deed;
  /** Who pays when the club is short of the price. */
  gift?: string;
}

export const STEPS = {
  match: {
    page: 'home',
    spot: 'live',
    title: 'Your first match',
    text: 'It plays by itself, and so does every match after it. The bar on top shows the score and both teams’ Power. More Power means a better chance to win.',
  },
  drill: {
    page: 'home',
    spot: 'drills',
    opens: 'drills',
    title: 'Run a drill',
    text: 'Every duel in a match checks one of five stats. Pick one and press its price to train the whole team in it.',
    deed: 'drill',
  },
  drilled: {
    page: 'home',
    spot: 'drills',
    title: 'What a drill does',
    text: 'One more point for the whole team, whoever plays. It counts from the next match, and the next drill in the same stat costs more.',
  },
  build: {
    page: 'home',
    spot: 'upgrades',
    opens: 'upgrades',
    title: 'Upgrade the club',
    text: 'Drills make the team stronger. Club upgrades make the club richer. Start with the Partnerships Desk.',
    deed: 'build',
    gift: 'The pizza place next door chips in',
  },
  built: {
    page: 'home',
    spot: 'upgrades',
    title: 'What an upgrade does',
    text: 'Sponsors pay every second, and now they pay more. Other upgrades open as you climb: more prize money, more fans, cheaper drills.',
  },
  report: {
    page: 'scouts',
    spot: 'report',
    opens: 'scouts',
    title: 'A scouting report',
    text: 'Your scouts found these players. The big number is their Power, the small one is what they would add to your team. A new report comes in every ten minutes.',
    way: 'Drills only get you so far. Open Scouts to see who else is out there.',
  },
  sign: {
    page: 'scouts',
    spot: 'report',
    title: 'Sign a player',
    text: 'Pick somebody with a plus and press their price.',
    deed: 'sign',
    gift: 'Somebody’s uncle pays for this one',
  },
  swap: {
    page: 'squad',
    spot: 'bench',
    opens: 'squad',
    title: 'Send them in',
    text: 'New players start on the bench. Tap {new}, then tap {old} to swap the two.',
    way: '{new} has signed and is waiting on the bench. Open Squad to send them in.',
    deed: 'assign',
  },
  swapped: {
    page: 'squad',
    spot: 'five',
    title: 'What a swap does',
    text: 'Everybody has a position they play best, and is worth less in any other. When somebody better sits on the bench, a button in the middle sends in your best five.',
  },
  level: {
    page: 'scouts',
    spot: 'level',
    opens: 'level',
    title: 'Better scouts',
    text: 'So far your scouts only find Commons. From level 2, about one player in seven is Uncommon. There are ten levels, and each takes money and time.',
    way: 'One more thing. Open Scouts again.',
    deed: 'upgradeScouts',
    gift: 'The landlord believes in you',
  },
  done: {
    page: 'home',
    spot: null,
    opens: 'everything',
    title: 'The rest is up to you',
    text: 'Your scouts are on a course for two minutes. Everything else is open now.',
  },
} as const satisfies Record<string, StepDef>;

export type StepId = keyof typeof STEPS;
export const STEP_IDS = Object.keys(STEPS) as StepId[];
