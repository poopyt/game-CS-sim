import { FACILITY_IDS, type FacilityId } from '../src/content/facilities.ts';
import { HABIT_IDS } from '../src/content/habits.ts';
import { MISSION_IDS } from '../src/content/missions.ts';
import { PAGE_IDS, type PageId } from '../src/content/pages.ts';
import { ROLE_IDS } from '../src/content/roles.ts';
import type { Speed } from '../src/content/speeds.ts';
import { STAT_IDS } from '../src/content/stats.ts';
import { STYLE_IDS, STYLES } from '../src/content/styles.ts';
import { BALANCE } from '../src/balance/config.ts';
import {
  advance,
  bench,
  canStartEra,
  cheapestDrill,
  coreSlots,
  drillPower,
  drillPrice,
  facilityLevel,
  facilityMax,
  facilityPrice,
  facilityUnlocked,
  exactPower,
  habitLevel,
  habitPrice,
  habitsOpen,
  improvement,
  kept,
  matchPrize,
  missionProgress,
  newGame,
  nextPages,
  nextScouts,
  pagesToLearn,
  planFor,
  powerIn,
  rosterMax,
  run,
  rushPrice,
  sponsorRate,
  squadPower,
  starter,
  totalBonus,
  upgraded,
  withHabit,
  type GameState,
  type Player,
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
  /**
   * 'planner' reads the opponent, 'sensible' spends well but never touches the
   * game plan, 'tapper' just taps whatever is affordable.
   */
  style: 'planner' | 'sensible' | 'tapper';
  /** New ranks they want to have gained before starting a new era. Infinity never does. */
  eraGain: number;
  /** How fast they watch matches, if not at the normal speed. */
  speed?: Speed;
}

const range = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const SIX = [8, 11, 14, 17, 20, 22.5];

export const PROFILES = {
  casual: { name: 'Casual', checkIns: [8, 13, 21], minutes: 3, firstSession: 20, style: 'planner', eraGain: 2 },
  regular: { name: 'Regular', checkIns: SIX, minutes: 5, firstSession: 45, style: 'planner', eraGain: 2 },
  devoted: { name: 'Devoted', checkIns: range(8, 23.5, 0.75), minutes: 6, firstSession: 120, style: 'planner', eraGain: 2 },
  noplan: { name: 'No plan', checkIns: SIX, minutes: 5, firstSession: 45, style: 'sensible', eraGain: 2 },
  tapper: { name: 'Tapper', checkIns: SIX, minutes: 5, firstSession: 45, style: 'tapper', eraGain: 2 },
  onelife: { name: 'Never resets', checkIns: SIX, minutes: 5, firstSession: 45, style: 'planner', eraGain: Infinity },
} satisfies Record<string, Profile>;

export interface Career {
  /** Seconds at which each rank was first reached. */
  reached: number[];
  /** When each new era began, the rank banked by the one before it, and when that record fell again. */
  eras: { at: number; banked: number }[];
  /** When each scouting level was first reached. */
  scouts: number[];
  days: {
    rank: number;
    best: number;
    power: number;
    /** Share of that Power that comes from drills. */
    drilled: number;
    /** Cash per second from sponsors. */
    rate: number;
    winRate: number;
    /** Average rarity of the starting five, 1 to 5. */
    rarity: number;
    /** Clout earned so far. */
    clout: number;
    pages: number;
  }[];
  /** Check-ins after the first session, and how many had nothing worth doing. */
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
/** What people seem to want first: being told things, then being helped. */
const PAGE_ORDER: PageId[] = [
  'film', 'flex', 'watchlist', 'tempo', 'odds', 'answers', 'core', 'wanted', 'rotation', 'contacts', 'night', 'form', 'dynasty',
];

export function playCareer(profile: Profile, days: number, seed = 1): Career {
  const state = newGame(seed);
  if (profile.speed) run(state, { type: 'speed', speed: profile.speed });
  const log: Career = {
    reached: [0],
    eras: [],
    scouts: [0, 0],
    days: [],
    sessions: 0,
    emptySessions: 0,
    purchases: 0,
    state,
  };
  const end = days * DAY;
  let dayMark = { matches: 0, wins: 0 };
  let lastPromotion = 0;
  const wallet = { earned: 0 };

  const pass = (beats: number, away: boolean) => {
    advance(
      state,
      beats,
      (e) => {
        if (e.type === 'scouts') log.scouts[e.level] ??= state.beat;
        if (e.type !== 'promoted') return;
        lastPromotion = state.beat;
        for (let r = log.reached.length; r <= e.to; r++) log.reached[r] = state.beat;
      },
      away,
    );
  };
  const closeDays = () => {
    while ((log.days.length + 1) * DAY <= state.beat) {
      const { matches, wins } = state.career;
      const played = matches - dayMark.matches;
      log.days.push({
        rank: state.league.rank,
        best: state.career.bestRank,
        power: squadPower(state),
        drilled: drillPower(state) / squadPower(state),
        rate: sponsorRate(state),
        winRate: played ? (wins - dayMark.wins) / played : 0,
        rarity: ROLE_IDS.reduce((sum, role) => sum + starter(state, role).rarity + 1, 0) / ROLE_IDS.length,
        clout: wallet.earned,
        pages: state.pages.length,
      });
      dayMark = { matches, wins };
    }
  };
  const session = (minutes: number): number => {
    let done = 0;
    for (let t = 0; t < minutes * 60; t += ACT_EVERY) {
      done += collect(state, wallet);
      if (profile.style === 'planner') writePlans(state);
      done += spend(state, profile.style);
      if (worthNewEra(state, lastPromotion, profile.eraGain)) {
        log.eras.push({ at: state.beat, banked: state.era.bestRank });
        run(state, { type: 'newEra', keep: favourites(state) });
        lastPromotion = state.beat;
      }
      pass(ACT_EVERY, false);
    }
    return done;
  };

  log.purchases += session(profile.firstSession);
  while (state.beat < end) {
    pass(untilNextCheckIn(profile, state.beat), true);
    closeDays();
    const done = session(profile.minutes);
    closeDays();
    log.sessions++;
    log.purchases += done;
    if (done === 0) log.emptySessions++;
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
  if (!canStartEra(state) || state.beat - lastPromotion < STALLED || gain === Infinity) return false;
  return state.legacy === null || state.era.bestRank >= state.legacy + gain;
}

const ownPower = (state: GameState, player: Player) => powerIn(state, player, player.role);

function favourites(state: GameState): number[] {
  return [...state.players]
    .sort((a, b) => ownPower(state, b) - ownPower(state, a))
    .slice(0, coreSlots(state))
    .map((p) => p.id);
}

/** Pick up every reward, and learn whatever pages there are. */
function collect(state: GameState, wallet: { earned: number }): number {
  let done = 0;
  const before = state.clout;
  for (const mission of MISSION_IDS) {
    if (missionProgress(state, mission).ready && run(state, { type: 'claim', mission }).ok) done++;
  }
  if (run(state, { type: 'claimCheckpoints' }).ok) done++;
  if (run(state, { type: 'claimDaily', day: Math.floor((state.beat + START_HOUR * HOUR) / DAY) }).ok) done++;
  wallet.earned += state.clout - before;
  while (pagesToLearn(state) > 0) {
    const open = nextPages(state);
    const page = PAGE_ORDER.find((id) => open.includes(id)) ?? PAGE_IDS.find((id) => open.includes(id))!;
    if (!run(state, { type: 'learn', page }).ok) break;
    done++;
  }
  return done;
}

/** One plan for every style: the one that goes for its soft spot. */
function writePlans(state: GameState): void {
  for (const style of STYLE_IDS) {
    const { soft } = STYLES[style];
    if (soft) run(state, { type: 'plan', against: style, plan: planFor(soft) });
  }
}

interface Option {
  price: number;
  buy: () => boolean;
  /** Points of Team Power. */
  power: number;
  /** Extra cash per second. */
  income: number;
}

function spend(state: GameState, style: Profile['style']): number {
  let bought = 0;
  if (state.clout >= 30 && state.scouting.upgradeDoneAt !== null && rushPrice(state) <= state.clout / 2) {
    if (run(state, { type: 'rushScouts' }).ok) bought++;
  } else if (state.clout >= 60 && run(state, { type: 'newReport' }).ok) bought++;

  for (let guard = 0; guard < 2000; guard++) {
    bought += signBetterPlayers(state);
    if (run(state, { type: 'upgradeScouts' }).ok) bought++;
    const options = listOptions(state).filter((o) => o.price <= state.cash);
    if (options.length === 0 || savingUp(state, style)) break;
    const pick = style === 'tapper' ? options.reduce((a, b) => (b.price < a.price ? b : a)) : sensible(state, options);
    if (!pick || !pick.buy()) break;
    bought++;
  }
  return bought;
}

/** Hold the purse shut when better scouts are only a few minutes away. */
function savingUp(state: GameState, style: Profile['style']): boolean {
  const next = nextScouts(state);
  if (style === 'tapper' || !next || state.scouting.upgradeDoneAt !== null) return false;
  return next.cost < state.cash + sponsorRate(state) * 15 * 60;
}

/** Invest in income while it pays back soon, otherwise buy the cheapest Power. */
function sensible(state: GameState, options: Option[]): Option | null {
  const age = state.beat - state.era.startedAt;
  const horizon = Math.max(10 * 60, Math.min(12 * HOUR, age * 0.5));
  let invest: Option | null = null;
  let train: Option | null = null;
  for (const o of options) {
    if (o.income > 0 && o.price / o.income < horizon) {
      if (!invest || o.price / o.income < invest.price / invest.income) invest = o;
    }
    if (o.power > 0 && (!train || o.price / o.power < train.price / train.power)) train = o;
  }
  return invest ?? train;
}

function listOptions(state: GameState): Option[] {
  const stat = cheapestDrill(state.drills);
  const options: Option[] = [
    {
      price: drillPrice(state, state.drills[stat]),
      buy: () => run(state, { type: 'drill', stat, levels: 1 }).ok,
      power: 1,
      income: 0,
    },
  ];
  for (const id of FACILITY_IDS) {
    if (facilityUnlocked(state, id) && facilityLevel(state, id) < facilityMax(id)) options.push(facilityOption(state, id));
  }
  if (habitsOpen(state)) options.push(...habitOptions(state));
  return options;
}

/** Upgrades for the five who start. */
function habitOptions(state: GameState): Option[] {
  const options: Option[] = [];
  for (const role of ROLE_IDS) {
    const player = starter(state, role);
    for (const habit of HABIT_IDS) {
      const level = habitLevel(player, habit);
      const price = habitPrice(level);
      if (level >= BALANCE.habits.levels || price > state.cash) continue;
      options.push({
        price,
        buy: () => run(state, { type: 'upgradePlayer', playerId: player.id, habit }).ok,
        power: exactPower(state, withHabit(player, habit), role) - exactPower(state, player, role),
        income: 0,
      });
    }
  }
  return options;
}

function facilityOption(state: GameState, id: FacilityId): Option {
  const level = facilityLevel(state, id);
  const after = upgraded(state, id, 1);
  const gain = (of: (s: GameState) => number) => of(after) - of(state);
  const perMatch = 72;
  const income =
    gain(sponsorRate) +
    gain((s) => (matchPrize(s, true) * 0.6) / perMatch) +
    // Cheaper drills are worth about as much as having that much more to spend on them.
    gain((s) => (sponsorRate(state) * 0.7) / totalBonus(s, 'drillDiscount')) * totalBonus(state, 'drillDiscount');
  return {
    price: facilityPrice(id, level),
    buy: () => run(state, { type: 'build', facility: id, levels: 1 }).ok,
    power: 0,
    income,
  };
}

/** Sign whoever beats a starter at a fair price, then send out the best five. */
function signBetterPlayers(state: GameState): number {
  let signed = 0;
  const perPoint = drillPrice(state, state.drills[cheapestDrill(state.drills)]);
  for (const listing of [...state.scouting.report, ...kept(state)]) {
    const gain = improvement(state, listing);
    if (gain < 1 || listing.price > state.cash || listing.price > 2 * gain * perPoint) continue;
    if (state.players.length >= rosterMax(state)) {
      const worst = bench(state).reduce((a, b) => (ownPower(state, b) < ownPower(state, a) ? b : a));
      run(state, { type: 'sell', playerId: worst.id });
    }
    if (!run(state, { type: 'sign', playerId: listing.player.id }).ok) continue;
    run(state, { type: 'bestFive' });
    signed++;
  }
  return signed;
}

/** Which stats a career has drilled, for the reports. */
export function drillLevels(state: GameState): string {
  return STAT_IDS.map((stat) => state.drills[stat]).join('/');
}
