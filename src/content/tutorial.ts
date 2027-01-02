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
  /** Who pays when the club is short of the price. {gift} is how much. */
  gift?: string;
}

export const STEPS = {
  match: {
    page: 'home',
    spot: 'live',
    title: 'Your first match',
    text: 'It plays by itself, like every match after it. Your team is in yellow. The bar on top shows the score and both teams’ Power. More Power wins more often.',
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
    gift: 'The pizza place next door chips in {gift}.',
  },
  built: {
    page: 'home',
    spot: 'upgrades',
    title: 'What an upgrade does',
    text: 'Sponsors pay every second, and now they pay more. Other upgrades open as you climb: bigger prizes, even more cash per second, cheaper drills.',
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
    way: 'Open Scouts again and pick somebody from the report.',
    deed: 'sign',
    gift: 'Somebody’s uncle chips in {gift}.',
  },
  swap: {
    page: 'squad',
    spot: 'bench',
    opens: 'squad',
    title: 'Send them in',
    text: '{new} plays best as {role}, and so does {old}. Tap {new}, then tap {old} to swap the two.',
    way: '{new} has signed and is waiting on the bench. Open Squad to send them in.',
    deed: 'assign',
  },
  swapped: {
    page: 'squad',
    spot: 'five',
    title: 'What a swap does',
    text: 'In any other position a player is worth less. When somebody better sits on the bench, a button in the middle sends in your best five.',
    way: 'Open Squad again to see what the swap did.',
  },
  level: {
    page: 'scouts',
    spot: 'level',
    opens: 'level',
    title: 'Better scouts',
    text: 'So far your scouts only find Commons. From level 2, about one player in seven is Uncommon. There are ten levels, and each takes money and time.',
    way: 'One more thing. Open Scouts again.',
    deed: 'upgradeScouts',
    gift: 'The landlord believes in you and chips in {gift}.',
  },
  done: {
    page: 'home',
    spot: null,
    opens: 'everything',
    title: 'The rest is yours',
    text: 'Everything else is open now, and the squad plays on when you close the game.',
  },
} as const satisfies Record<string, StepDef>;

/** The last page goes through the tabs, and what each of them has that the tutorial did not show. */
export const REST = [
  { page: 'home', name: 'Home', text: 'A game plan for every kind of opponent.' },
  { page: 'league', name: 'League', text: 'The table, and what it takes to go up.' },
  { page: 'goals', name: 'Goals', text: 'Missions, and some rewards to collect.' },
  { page: 'club', name: 'Club', text: 'What the club learns, and your records.' },
  { page: 'settings', name: 'Settings', text: 'Slower rounds, and a copy of your save.' },
] as const;

export type StepId = keyof typeof STEPS;
export const STEP_IDS = Object.keys(STEPS) as StepId[];
