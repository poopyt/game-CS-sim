import { describe, expect, it } from 'vitest';
import { FACILITY_IDS } from '../../src/content/facilities.ts';
import { MISSION_IDS } from '../../src/content/missions.ts';
import { PAGE_IDS } from '../../src/content/pages.ts';
import { PLAN_IDS } from '../../src/content/plans.ts';
import { ROLE_IDS } from '../../src/content/roles.ts';
import { SCOUT_LEVELS } from '../../src/content/scouts.ts';
import { SPEEDS } from '../../src/content/speeds.ts';
import { STAT_IDS, wholeStat } from '../../src/content/stats.ts';
import { STYLE_IDS } from '../../src/content/styles.ts';
import { STEP_IDS, STEPS, type StepDef, type StepId } from '../../src/content/tutorial.ts';
import {
  advance,
  askingPrice,
  catchUp,
  effects,
  facilityPrice,
  improvement,
  isOpen,
  kept,
  newcomer,
  newGame,
  nextFixture,
  nextScouts,
  notYet,
  paperChance,
  powerIn,
  readSave,
  Rng,
  run,
  sponsorRate,
  squadPower,
  squadSheet,
  swapNames,
  teamStats,
  writeSave,
  type Command,
  type GameState,
  type Listing,
} from '../../src/engine/index.ts';
import { DAY, HOUR } from '../helpers.ts';

const next: Command = { type: 'tutorial', go: 'next' };
const skip: Command = { type: 'tutorial', go: 'skip' };
const start: Command = { type: 'tutorial', go: 'start' };

const wantsDeed = (step: StepId) => (STEPS[step] as StepDef).deed !== undefined;
const copy = (state: GameState) => readSave(writeSave(state, 0)).state;

function begin(seed: number): GameState {
  const state = newGame(seed);
  expect(run(state, start).ok).toBe(true);
  return state;
}

/** Players with a plus, best first. */
function finds(state: GameState): (Listing & { gain: number })[] {
  return state.scouting.report
    .map((l) => ({ ...l, gain: improvement(state, l) }))
    .filter((l) => l.gain > 0)
    .sort((a, b) => b.gain - a.gain);
}

/** Everything that ends the step that is on. */
function waysOn(state: GameState): Command[] {
  switch (state.tutorial) {
    case 'drill':
      return STAT_IDS.map((stat) => ({ type: 'drill', stat, levels: 1 }));
    case 'build':
      return [{ type: 'build', facility: 'partnerships', levels: 1 }];
    case 'sign':
      return finds(state).map((l) => ({ type: 'sign', playerId: l.player.id }));
    case 'swap':
      return [{ type: 'assign', role: newcomer(state)!.role, playerId: newcomer(state)!.id }];
    case 'level':
      return [{ type: 'upgradeScouts' }];
    default:
      return [next];
  }
}

/** Straight to a step, without a second's rest, signing the best there is. */
function upTo(step: StepId, seed: number): GameState {
  const state = begin(seed);
  while (state.tutorial !== step) expect(run(state, waysOn(state)[0]!).ok).toBe(true);
  return state;
}

const everyone = (state: GameState) => [...state.players, ...state.scouting.report.map((l) => l.player)].map((p) => p.id);

/** Some of every command there is. The compiler complains when one is missing. */
const SAMPLES: { [T in Command['type']]: (state: GameState) => Extract<Command, { type: T }>[] } = {
  drill: () => STAT_IDS.flatMap((stat) => [0, 1, 10].map((levels) => ({ type: 'drill', stat, levels }))),
  drillEvenly: () => [{ type: 'drillEvenly' }],
  build: () => FACILITY_IDS.flatMap((facility) => [1, 10].map((levels) => ({ type: 'build', facility, levels }))),
  upgradePlayer: (state) => everyone(state).map((playerId) => ({ type: 'upgradePlayer', playerId, habit: 'focus' })),
  assign: (state) => everyone(state).flatMap((playerId) => ROLE_IDS.map((role) => ({ type: 'assign', role, playerId }))),
  bestFive: () => [{ type: 'bestFive' }],
  plan: () => STYLE_IDS.flatMap((against) => PLAN_IDS.map((plan) => ({ type: 'plan', against, plan }))),
  auto: () => [{ type: 'auto', job: 'five', on: false }],
  sell: (state) => everyone(state).map((playerId) => ({ type: 'sell', playerId })),
  sign: (state) => everyone(state).map((playerId) => ({ type: 'sign', playerId })),
  hold: (state) => everyone(state).map((playerId) => ({ type: 'hold', playerId })),
  drop: (state) => kept(state).map((l) => ({ type: 'drop', playerId: l.player.id })),
  want: () => [{ type: 'want', role: 'entry' }],
  upgradeScouts: () => [{ type: 'upgradeScouts' }],
  newReport: () => [{ type: 'newReport' }, { type: 'newReport', role: 'captain' }],
  rushScouts: () => [{ type: 'rushScouts' }],
  teach: (state) => everyone(state).map((playerId) => ({ type: 'teach', playerId, role: 'support' })),
  addSlot: () => [{ type: 'addSlot' }],
  claim: () => MISSION_IDS.map((mission) => ({ type: 'claim', mission })),
  claimCheckpoints: () => [{ type: 'claimCheckpoints' }],
  claimDaily: () => [{ type: 'claimDaily', day: 20_000 }],
  learn: () => PAGE_IDS.map((page) => ({ type: 'learn', page })),
  newEra: () => [{ type: 'newEra', keep: [] }],
  rename: () => [{ type: 'rename', name: 'Night Herons', tag: 'NH' }],
  speed: () => SPEEDS.map((speed) => ({ type: 'speed', speed })),
  tutorial: () => [start, next],
};
const everything = (state: GameState) => (Object.values(SAMPLES) as ((state: GameState) => Command[])[]).flatMap((some) => some(state));

const same = (a: Command, b: Command) => JSON.stringify(a) === JSON.stringify(b);

/** Refused with a reason to show, and nothing has changed. */
function expectRefused(state: GameState, command: Command): void {
  const before = JSON.stringify(state);
  const outcome = run(state, command);
  expect(outcome, JSON.stringify(command)).toMatchObject({ ok: false, reason: expect.stringMatching(/^.{8,70}\.$/) });
  expect(JSON.stringify(state)).toBe(before);
}

/** What has to be true at any moment of a tutorial, and is not. */
function wrongWith(state: GameState): string[] {
  const { tutorial, cash } = state;
  const wrong = waysOn(state).some((way) => notYet(state, way) !== null) ? ['There is no way on.'] : [];
  const costs = (price: number) => cash < price && wrong.push('There is no money for it.');
  if (tutorial === 'build') costs(facilityPrice('partnerships', 0));
  if (tutorial === 'level') costs(nextScouts(state)!.cost);
  if (tutorial === 'swap' && improvement(state, { player: newcomer(state)! }) < 1) wrong.push('The new player is no better than the one they replace.');
  if (tutorial === 'report' || tutorial === 'sign') {
    const plus = finds(state);
    if (tutorial === 'sign') costs(Math.max(...plus.map((l) => l.price)));
    if (plus.length < 2 || plus[0]!.gain < 3) wrong.push('There is hardly anybody worth signing.');
  }
  return wrong;
}

describe('the tutorial', () => {
  it('goes through its steps in order, each ended by what it asks for', () => {
    const state = begin(1);
    const seen: StepId[] = [];
    while (state.tutorial) {
      seen.push(state.tutorial);
      if (wantsDeed(state.tutorial)) expectRefused(state, next);
      expect(run(state, waysOn(state)[0]!).ok).toBe(true);
    }
    expect(seen).toEqual(STEP_IDS);
    expect(state.career).toMatchObject({ drills: 1, signings: 1, swaps: 1 });
    expect(state.facilities).toEqual({ partnerships: 1 });
    expect(state.scouting.upgradeDoneAt).toBe(SCOUT_LEVELS[1].minutes * 60);
    // Pressing on after the end changes nothing.
    const before = copy(state);
    for (const command of [next, skip]) expect(run(state, command).ok).toBe(true);
    expect(state).toEqual(before);
  });

  it('opens the game bit by bit', () => {
    const features = ['drills', 'upgrades', 'scouts', 'squad', 'level', 'everything'] as const;
    const open = STEP_IDS.map((step) => features.filter((f) => isOpen(upTo(step, 2), f)).length);
    expect(open).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6]);
    expect(features.every((f) => isOpen(newGame(2), f))).toBe(true);
  });

  it.each(STEP_IDS)('lets nothing but what it asks for happen at "%s", however rich the club is', (step) => {
    const state = upTo(step, 3);
    state.cash = 1e9;
    state.clout = 1e6;
    state.league.rank = state.era.bestRank = state.career.bestRank = 13;
    // Somebody put aside is no way around the plus either.
    const weak = state.scouting.report.find((l) => improvement(state, l) <= 0)!;
    state.scouting.held = [weak];
    state.scouting.report = state.scouting.report.filter((l) => l !== weak);

    const ways = waysOn(state);
    for (const command of [...everything(state), { type: 'sign', playerId: weak.player.id } as const]) {
      if (command.type === 'rename' || ways.some((way) => same(way, command))) expect(notYet(state, command)).toBeNull();
      else if (step === 'done') expect(notYet(state, command)).toBeNull();
      else expectRefused(state, command);
    }
  });

  it('does not count a deed that fails', () => {
    for (const step of ['drill', 'build', 'sign', 'level'] as const) {
      const state = upTo(step, 4);
      state.cash = 1;
      for (const way of waysOn(state)) expectRefused(state, way);
    }
  });

  it.each([
    [1000, 'a minute', 60],
    [600, 'ten minutes', 10 * 60],
    [120, 'an hour', HOUR],
    [5, 'a day', DAY],
  ])('can be finished by anybody: %i careers that press anything, wait up to %s at a time and move their save about', (careers, _, longest) => {
    for (let seed = 1; seed <= careers; seed++) {
      const rng = new Rng(seed * longest);
      let state = begin(seed);
      state.speed = rng.pick(SPEEDS);
      const seen: StepId[] = [];
      while (state.tutorial) {
        const dice = rng.next();
        if (dice < 0.25) {
          // Mostly moments, now and then as long as it gets.
          const seconds = Math.ceil(longest ** rng.next());
          if (rng.chance(0.5)) advance(state, seconds);
          else catchUp(state, seconds);
        } else if (dice < 0.35) {
          state = copy(state);
        } else if (dice < 0.5) {
          const command = rng.pick(everything(state));
          if (notYet(state, command)) expectRefused(state, command);
        } else {
          seen.push(state.tutorial);
          run(state, rng.pick(waysOn(state)));
        }
        expect(wrongWith(state)).toEqual([]);
      }
      expect(seen).toEqual(STEP_IDS);

      // What is left is a career like any other.
      expect(state.players).toHaveLength(6);
      expect(state.career).toMatchObject({ drills: 1, signings: 1, swaps: 1 });
      if (seed % 30) continue;
      advance(state, HOUR);
      expect(state.scouting.level).toBe(2);
      for (const type of ['drillEvenly', 'hold', 'speed'] as const) expect(SAMPLES[type](state).some((c) => run(state, c).ok)).toBe(true);
      expect(writeSave(copy(state), 0)).toBe(writeSave(state, 0));
    }
  });

  it.each([
    ['sign', 2 * DAY],
    ['swap', 21 * DAY],
  ] as const)('still makes sense when the game was closed for days at "%s"', (step, seconds) => {
    const state = upTo(step, 8);
    catchUp(state, seconds);
    expect(state.tutorial).toBe(step);
    while (state.tutorial !== 'swapped') {
      expect(wrongWith(state)).toEqual([]);
      expect(run(state, waysOn(state)[0]!).ok).toBe(true);
    }
    // The five have thousands of matches behind them, and still somebody new makes the team better.
    const power = effects(state).find((e) => e.what === 'power')!;
    expect(power.after).toBeGreaterThan(power.before);
  });

  it('shows a report like any other, even to a squad that has played for weeks', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const state = upTo('built', seed);
      const before = state.scouting.report.map((l) => l.player);
      for (const player of state.players) player.matches = seed * 30;
      run(state, next);
      const { report } = state.scouting;
      expect(report.map((l) => l.player.handle)).toEqual(before.map((p) => p.handle));
      expect(report.filter((l, i) => l.player !== before[i]).length).toBeLessThanOrEqual(2);
      for (const { player, price } of report) {
        expect([player.rarity, price]).toEqual([0, askingPrice(state, player)]);
        expect(powerIn(state, player, player.role)).toBeLessThan(58);
      }
      expect(wrongWith(state)).toEqual([]);
    }
  });

  it('gives the same save however time is sliced, in the middle of every step', () => {
    for (const step of STEP_IDS) {
      for (const away of [false, true]) {
        for (const cash of [null, 0]) {
          const state = upTo(step, 11);
          advance(state, 250);
          // Broke, so that somebody has to chip in on the way.
          if (cash !== null) state.cash = cash;
          const [whole, seconds, uneven] = [copy(state), copy(state), copy(state)];
          const beats = 950;
          advance(whole, beats, undefined, away);
          for (let i = 0; i < beats; i++) advance(seconds, 1, undefined, away);
          for (let left = beats, i = 1; left > 0; left -= i, i += 7) advance(uneven, Math.min(i, left), undefined, away);
          expect(seconds).toEqual(whole);
          expect(uneven).toEqual(whole);
        }
      }
    }
  });
});

describe('gifts in the tutorial', () => {
  it('cover what is missing and not a cent more, and count as earned', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const state = begin(seed);
      let given = 0;
      while (state.tutorial) {
        const { cash } = state;
        const { earned } = state.career;
        run(state, waysOn(state)[0]!);
        const costs = { build: facilityPrice('partnerships', 0), sign: Math.max(...finds(state).map((l) => l.price)), level: SCOUT_LEVELS[1].cost };
        const price = costs[state.tutorial as keyof typeof costs];
        const gift = price ? Math.max(0, price - cash) : 0;
        expect(state.career.earned - earned).toBeCloseTo(gift, 9);
        if (price) expect(state.cash).toBe(Math.max(price, cash));
        given += gift;
      }
      // For somebody who does it all in the first second: about what three wins pay.
      expect(given).toBeGreaterThan(900);
      expect(given).toBeLessThan(1_450);
    }
  });

  it('stay away when there is money enough', () => {
    const state = begin(4);
    state.cash = 5_000;
    while (state.tutorial) run(state, waysOn(state)[0]!);
    expect(state.career.earned).toBe(0);
  });

  it('come once: no second start, whoever asks and whenever', () => {
    const state = newGame(5);
    for (let i = 0; i < 40; i++) {
      run(state, waysOn(state)[0]!);
      if (i > 0) expectRefused(state, start);
      else expect(run(state, start).ok).toBe(true);
    }
    for (const spoil of [() => run(state, skip), () => advance(state, 1), () => (state.beat = 0)]) {
      spoil();
      expectRefused(state, start);
    }
    // Skipping straight away gives nothing away, so it can be taken back.
    const second = begin(5);
    expectRefused(second, start);
    run(second, skip);
    expect(second).toEqual(newGame(5));
    expect(run(second, start).ok).toBe(true);
  });
});

describe('before and after', () => {
  /** The numbers on the rest of the screen: the drills on Home, the match bar, the header. */
  const onScreen = (state: GameState) => {
    const fixture = nextFixture(state);
    return {
      power: squadPower(state),
      chance: fixture && paperChance(squadPower(state), fixture.rival.power),
      sponsors: sponsorRate(state),
      stats: teamStats(squadSheet(state)),
    };
  };
  const stat = (stats: ReturnType<typeof teamStats>, id: (typeof STAT_IDS)[number]) => wholeStat(stats[id]);

  it('are the numbers on the rest of the screen, before the deed and after it', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const rng = new Rng(seed);
      const state = begin(seed);
      while (state.tutorial) {
        if (rng.chance(0.5)) advance(state, rng.int(200));
        const was = onScreen(state);
        run(state, rng.pick(waysOn(state)));
        const now = onScreen(state);
        const shown = effects(state);
        const expected = { drilled: ['stat', 'power', 'chance'], built: ['sponsors'], swapped: ['power', 'chance'] };
        const kinds = expected[state.tutorial as keyof typeof expected] ?? [];
        expect(shown.map((e) => e.what)).toEqual(now.chance === null ? kinds.filter((k) => k !== 'chance') : kinds);
        for (const { what, stat: id, before, after } of shown) {
          if (what === 'stat') {
            expect([before, after]).toEqual([stat(was.stats, id!), stat(now.stats, id!)]);
            expect(after).toBe(before + 1);
          } else {
            expect(before).toBeCloseTo(was[what]!, 9);
            expect(after).toBe(now[what]);
            expect(after).toBeGreaterThan(before);
          }
        }
      }
    }
  });

  it('read as one point more even for a stat that ends in a half', () => {
    // Sums like these come out a hair above or below it, before the drill or after.
    for (const [seed, id] of [[25, 'reaction'], [50, 'defense'], [104, 'attack'], [188, 'nerve']] as const) {
      const state = upTo('drill', seed);
      const before = stat(teamStats(squadSheet(state)), id);
      run(state, { type: 'drill', stat: id, levels: 1 });
      expect(effects(state)[0]).toEqual({ what: 'stat', stat: id, before, after: before + 1 });
    }
  });

  it.each(['drilled', 'built', 'swapped'] as const)('still add up at "%s" after matches, a promotion and a last match of the season', (step) => {
    const state = upTo(step, 4);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      advance(state, 61);
      const now = onScreen(state);
      seen.add(now.chance === null ? 'nobody knows who is next' : 'known').add('rank ' + Math.min(1, state.league.rank));
      const shown = effects(state);
      expect(shown.some((e) => e.what === 'chance')).toBe(now.chance !== null && step !== 'built');
      for (const { what, before, after } of shown) {
        if (what !== 'stat') expect(after).toBe(now[what]);
        if (what === 'sponsors') expect(after / before).toBeCloseTo(1.1, 9);
        else expect(after).toBeGreaterThan(before);
      }
    }
    expect([...seen].sort()).toEqual(['known', 'nobody knows who is next', 'rank 0', 'rank 1']);
  });

  it('name who comes in and who makes room', () => {
    const state = upTo('swap', 6);
    const player = newcomer(state)!;
    const old = state.players.find((p) => p.id === state.lineup[player.role])!;
    expect(swapNames(state)).toMatchObject({ new: player.handle, old: old.handle });
    run(state, waysOn(state)[0]!);
    expect(newcomer(state)).toBe(old);
    expect(swapNames(newGame(6))).toBeNull();
  });
});

describe('leaving the tutorial', () => {
  it.each(STEP_IDS)('works at "%s", and everything is open from then on', (step) => {
    const state = upTo(step, 9);
    advance(state, 400);
    const before = copy(state);
    expect(run(state, skip).ok).toBe(true);
    expect(copy(state)).toEqual({ ...before, tutorial: null });
    expect(everything(state).every((command) => notYet(state, command) === null)).toBe(true);
    advance(state, HOUR);
    expect(run(state, { type: 'drillEvenly' }).ok).toBe(true);
    expect(effects(state)).toEqual([]);
  });

  it('happens by itself when a save names a step that this version does not know', () => {
    for (const unknown of ['league', 'toString', 7, undefined]) {
      const save = writeSave({ ...upTo('sign', 7), tutorial: unknown as StepId }, 0);
      expect(readSave(save).state.tutorial).toBeNull();
    }
  });
});
