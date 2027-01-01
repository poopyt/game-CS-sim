import { describe, expect, it } from 'vitest';
import { PLAN_IDS } from '../../src/content/plans.ts';
import { ROLE_IDS } from '../../src/content/roles.ts';
import { STAT_IDS } from '../../src/content/stats.ts';
import { STYLE_IDS, STYLES } from '../../src/content/styles.ts';
import {
  advance,
  bestPlan,
  chanceWith,
  formFor,
  gatekeeper,
  matchUps,
  nextFixture,
  opponent,
  planFor,
  prepare,
  readyPower,
  Rng,
  run,
  squadPower,
  type Fixture,
  type GameState,
} from '../../src/engine/index.ts';
import { rollPlayer } from '../../src/engine/players.ts';
import { clubAt, HOUR } from '../helpers.ts';

const against = (state: GameState, index: number): Fixture => ({
  opponent: index,
  rival: opponent(state, index),
  map: 'tramline',
  seed: 77 + index,
});
const clubs = Array.from({ length: 20 }, (_, i) => clubAt(6 + i, i + 1));
const fixturesOf = (state: GameState) => Array.from({ length: 7 }, (_, i) => against(state, i));

/** Standing orders that go for every soft spot. */
function order(state: GameState): void {
  for (const style of STYLE_IDS) {
    const { soft } = STYLES[style];
    if (soft) run(state, { type: 'plan', against: style, plan: planFor(soft) });
  }
}

describe('standing orders', () => {
  it('are followed against every team of that style, also while the game is closed', () => {
    const state = clubAt(9, 4);
    order(state);
    expect(state.career.planChanges).toBe(3); // Closers were already being outgunned.
    for (let i = 0; i < 200; i++) {
      advance(state, 40, () => {}, true);
      if (!state.match || state.match.opponent === null) continue;
      const { style } = opponent(state, state.match.opponent);
      expect(state.match.us.plan).toBe(state.plans[style]);
    }
    expect(state.career.counters).toBeGreaterThan(20);
  });

  it('pay when they go for the soft spot, and cost when they play into a strength', () => {
    let good = 0;
    let bad = 0;
    let n = 0;
    for (const state of clubs) {
      for (const fixture of fixturesOf(state)) {
        const { soft, strong } = STYLES[fixture.rival.style];
        if (!soft || !strong) continue;
        good += chanceWith(state, fixture, planFor(soft));
        bad += chanceWith(state, fixture, planFor(strong));
        n++;
      }
    }
    expect((good - bad) / n).toBeGreaterThan(0.15);
  });

  it('count towards promotion', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const state = clubAt(12, seed);
      const before = matchUps(state);
      order(state);
      expect(matchUps(state)).toBeGreaterThan(before);
      expect(readyPower(state)).toBe(squadPower(state) + matchUps(state));
    }
  });
});

describe('the coach', () => {
  it('finds the best plan there is for every opponent', () => {
    for (const state of clubs) {
      for (const fixture of fixturesOf(state)) {
        const best = chanceWith(state, fixture, bestPlan(state, fixture));
        for (const plan of PLAN_IDS) expect(best).toBeGreaterThanOrEqual(chanceWith(state, fixture, plan) - 1e-9);
      }
    }
  });

  it('makes every page of the chapter worth having', () => {
    const average = (pages: GameState['pages']) => {
      let sum = 0;
      for (const club of clubs) {
        const state = structuredClone(club);
        const rng = new Rng(club.seed);
        for (let i = 0; i < 6; i++) {
          state.players.push(rollPlayer(rng, state.nextPlayerId++, rng.pick(ROLE_IDS), state.players[0]!.rarity, state.players));
        }
        order(state);
        state.pages = pages;
        sum += matchUps(state);
      }
      return sum / clubs.length;
    };
    const none = average([]);
    const tempo = average(['flex', 'tempo']);
    const answers = average(['flex', 'tempo', 'answers']);
    const rotation = average(['flex', 'tempo', 'answers', 'rotation']);
    expect(tempo).toBeGreaterThan(none + 2);
    expect(answers).toBeGreaterThan(tempo);
    expect(rotation).toBeGreaterThan(answers + 2);
  });

  it('only gets a job when it is handed over, and gives it back', () => {
    const state = clubAt(12, 3);
    state.pages = ['flex', 'tempo', 'answers', 'rotation'];
    const fixture = against(state, 0);
    run(state, { type: 'auto', job: 'plan', on: false });
    run(state, { type: 'auto', job: 'five', on: false });
    expect(prepare(state, fixture)).toEqual({ lineup: state.lineup, plan: state.plans[fixture.rival.style] });
    run(state, { type: 'auto', job: 'plan', on: true });
    expect(prepare(state, fixture).plan).toBe(bestPlan(state, fixture));
  });

  it('reads the mood once it knows how', () => {
    const state = clubAt(12, 3);
    const fixture = nextFixture(state)!;
    const plain = chanceWith(state, fixture, 'slow');
    state.pages = ['film', 'odds', 'form'];
    const form = ROLE_IDS.map((role) => formFor(fixture.seed, state.lineup[role]));
    const mood = form.reduce((a, b) => a + b, 0);
    expect(Math.sign(chanceWith(state, fixture, 'slow') - plain)).toBe(Math.sign(mood));
  });
});

it('gatekeepers are best met with the right plan', () => {
  let gain = 0;
  let n = 0;
  for (let gate = 1; gate <= 9; gate++) {
    const state = clubAt(gate * 3, gate);
    const rival = gatekeeper(state, gate * 3);
    const { soft, strong } = STYLES[rival.style];
    if (!soft || !strong) continue;
    const fixture: Fixture = { opponent: null, rival, map: 'tramline', seed: gate };
    gain += chanceWith(state, fixture, planFor(soft)) - chanceWith(state, fixture, planFor(strong));
    n++;
  }
  expect(gain / n).toBeGreaterThan(0.25);
});

it('a day of play leaves no stat out of the story', () => {
  const state = clubAt(10, 6);
  advance(state, HOUR);
  for (const stat of STAT_IDS) expect(state.career.bestStat).toBeGreaterThanOrEqual(state.drills[stat]);
});
