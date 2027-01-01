import { NAMED_RANKS } from '../src/content/leagues.ts';
import { FACILITIES, FACILITY_IDS, type FacilityId } from '../src/content/facilities.ts';
import { ROLE_IDS, type RoleId } from '../src/content/roles.ts';
import {
  advance,
  bench,
  canStartEra,
  facilityBonus,
  facilityLevel,
  facilityPrice,
  facilityUnlocked,
  matchPrize,
  newGame,
  ratingIn,
  run,
  signingFee,
  sponsorRate,
  squadPower,
  starter,
  trainingBonus,
  trainingPrice,
  type GameState,
} from '../src/engine/index.ts';

/**
 * A stand-in player. It opens the game on a human schedule, spends its money
 * the way people do, and writes down when things happened. This is how the
 * scaling is checked: not by looking at formulas, but by playing a month.
 */
export interface Profile {
  name: string;
  /** Hours of the day at which the game is opened. */
  checkIns: number[];
  /** Minutes spent each time. */
  minutes: number;
  /** Length of the very first session, in minutes. */
  firstSession: number;
  /** 'sensible' weighs up value; 'cheapest' just taps whatever is affordable. */
  style: 'sensible' | 'cheapest';
  /** New ranks they want to have gained before starting a new era. */
  eraGain: number;
}

const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

export const PROFILES = {
  casual: { name: 'Casual', checkIns: [8, 13, 21], minutes: 3, firstSession: 20, style: 'sensible', eraGain: 2 },
  regular: { name: 'Regular', checkIns: [8, 11, 14, 17, 20, 22.5], minutes: 5, firstSession: 45, style: 'sensible', eraGain: 2 },
  devoted: { name: 'Devoted', checkIns: range(8, 23.5, 0.75), minutes: 6, firstSession: 120, style: 'sensible', eraGain: 2 },
  tapper: { name: 'Tapper', checkIns: [8, 11, 14, 17, 20, 22.5], minutes: 5, firstSession: 45, style: 'cheapest', eraGain: 2 },
} satisfies Record<string, Profile>;

export interface Career {
  /** Seconds at which each rank was first reached. */
  reached: number[];
  /** When each new era began, and the rank banked by the one before it. */
  eras: { at: number; banked: number }[];
  days: {
    rank: number;
    best: number;
    power: number;
    rate: number;
    winRate: number;
    /** Average talent tier of the starting five, 1 to 6. */
    talent: number;
  }[];
  /** Check-ins after the first session, and how many had nothing worth buying. */
  sessions: number;
  emptySessions: number;
  purchases: number;
  state: GameState;
}

const ACT_EVERY = 15;
const HOUR = 3600;
const DAY = 24 * HOUR;
/** No promotion for this long counts as stuck. */
const STALLED = 8 * HOUR;
/** Careers start in the evening, like most new games do. */
const START_HOUR = 19;

export function playCareer(profile: Profile, days: number, seed = 1): Career {
  const state = newGame(seed);
  const log: Career = {
    reached: [0],
    eras: [],
    days: [],
    sessions: 0,
    emptySessions: 0,
    purchases: 0,
    state,
  };
  const end = days * DAY;
  let dayMark = { matches: 0, wins: 0 };
  let lastPromotion = 0;

  const pass = (beats: number) => {
    advance(state, beats, (e) => {
      if (e.type !== 'season' || e.promotedTo === null) return;
      lastPromotion = state.beat;
      for (let r = log.reached.length; r <= e.promotedTo; r++) log.reached[r] = state.beat;
    });
  };
  const closeDays = () => {
    while ((log.days.length + 1) * DAY <= state.beat) {
      const { matches, wins } = state.career;
      const played = matches - dayMark.matches;
      log.days.push({
        rank: state.league.rank,
        best: state.career.bestRank,
        power: squadPower(state),
        rate: sponsorRate(state),
        winRate: played ? (wins - dayMark.wins) / played : 0,
        talent: ROLE_IDS.reduce((sum, role) => sum + starter(state, role).tier + 1, 0) / ROLE_IDS.length,
      });
      dayMark = { matches, wins };
    }
  };
  const session = (minutes: number): number => {
    let bought = 0;
    for (let t = 0; t < minutes * 60; t += ACT_EVERY) {
      bought += spend(state, profile.style);
      if (worthNewEra(state, lastPromotion, profile.eraGain)) {
        log.eras.push({ at: state.beat, banked: state.era.bestRank });
        run(state, { type: 'newEra' });
      }
      pass(ACT_EVERY);
    }
    return bought;
  };

  log.purchases += session(profile.firstSession);
  while (state.beat < end) {
    pass(untilNextCheckIn(profile, state.beat));
    closeDays();
    const bought = session(profile.minutes);
    closeDays();
    log.sessions++;
    log.purchases += bought;
    if (bought === 0) log.emptySessions++;
  }
  return log;
}

function untilNextCheckIn(profile: Profile, beat: number): number {
  const clock = (beat + START_HOUR * HOUR) % DAY;
  for (const hour of profile.checkIns) if (hour * HOUR > clock + 60) return Math.round(hour * HOUR - clock);
  return Math.round(DAY - clock + profile.checkIns[0]! * HOUR);
}

/** Start over when the climb has stalled for hours and there is a decent record to bank. */
function worthNewEra(state: GameState, lastPromotion: number, gain: number): boolean {
  if (!canStartEra(state) || state.beat - lastPromotion < STALLED) return false;
  return state.legacy === null || state.era.bestRank >= state.legacy + gain;
}

interface Option {
  price: number;
  buy: () => boolean;
  /** Growth in log-strength. */
  strength: number;
  /** Extra cash per second. */
  income: number;
}

function spend(state: GameState, style: Profile['style']): number {
  let bought = 0;
  for (let guard = 0; guard < 2000; guard++) {
    bought += signBetterPlayers(state);
    const options = listOptions(state).filter((o) => o.price <= state.cash);
    if (options.length === 0) break;
    const pick = style === 'cheapest' ? cheapest(options) : sensible(state, options);
    if (!pick || !pick.buy()) break;
    bought++;
  }
  return bought;
}

function cheapest(options: Option[]): Option {
  return options.reduce((a, b) => (b.price < a.price ? b : a));
}

/** Invest in income while it pays back soon, otherwise buy the cheapest strength. */
function sensible(state: GameState, options: Option[]): Option | null {
  const age = state.beat - state.era.startedAt;
  const horizon = Math.max(10 * 60, Math.min(12 * HOUR, age * 0.5));
  let invest: Option | null = null;
  let train: Option | null = null;
  for (const o of options) {
    if (o.income > 0 && o.price / o.income < horizon) {
      if (!invest || o.price / o.income < invest.price / invest.income) invest = o;
    }
    if (o.strength > 0 && (!train || o.price / o.strength < train.price / train.strength)) train = o;
  }
  return invest ?? train;
}

function listOptions(state: GameState): Option[] {
  const options: Option[] = ROLE_IDS.map((role) => {
    const level = state.training[role];
    return {
      price: trainingPrice(level),
      buy: () => run(state, { type: 'train', role, levels: 1 }).ok,
      strength: Math.log(trainingBonus(level + 1) / trainingBonus(level)) / ROLE_IDS.length,
      income: 0,
    };
  });
  for (const id of FACILITY_IDS) {
    if (facilityUnlocked(state, id)) options.push(facilityOption(state, id));
  }
  return options;
}

function facilityOption(state: GameState, id: FacilityId): Option {
  const def = FACILITIES[id];
  const level = facilityLevel(state, id);
  const growth = facilityBonus(def, level + 1) / facilityBonus(def, level);
  const perMatch = 75;
  let income = 0;
  if (def.stat === 'sponsorIncome') income = sponsorRate(state) * (growth - 1);
  if (def.stat === 'prizeMoney') income = (matchPrize(state, true) / perMatch) * (growth - 1);
  if (def.stat === 'fanGain') income = sponsorRate(state) * 0.3 * (growth - 1);
  // Nobody can price scouting exactly; people buy it when it looks cheap.
  if (def.stat === 'scoutSpeed' || def.stat === 'scoutEye') income = sponsorRate(state) * 0.01;
  return {
    price: facilityPrice(id, level),
    buy: () => run(state, { type: 'build', facility: id, levels: 1 }).ok,
    strength: def.stat === 'strength' ? Math.log(growth) : 0,
    income,
  };
}

function signBetterPlayers(state: GameState): number {
  let signed = 0;
  for (const role of Object.keys(state.scouting.shortlist) as RoleId[]) {
    const found = state.scouting.shortlist[role]!;
    const better = ratingIn(found, role) > ratingIn(starter(state, role), role) * 1.03;
    if (!better || signingFee(state, found) > state.cash) continue;
    for (const spare of bench(state)) run(state, { type: 'release', playerId: spare.id });
    if (run(state, { type: 'sign', role }).ok) signed++;
  }
  return signed;
}

export { NAMED_RANKS };
