import { describe, expect, it } from 'vitest';
import { DAILY } from '../../src/content/daily.ts';
import { CHECKPOINT, MISSION_IDS, MISSIONS, type MissionDef } from '../../src/content/missions.ts';
import {
  advance,
  checkpointClout,
  checkpointsReady,
  dailyClout,
  missionProgress,
  newGame,
  rewardsReady,
  run,
  type GameState,
} from '../../src/engine/index.ts';
import { playCareer, PROFILES } from '../../tools/bot.ts';
import { clubAt, DAY } from '../helpers.ts';

describe('missions', () => {
  it('pay once for every step, and only when it is done', () => {
    const state = newGame(3);
    expect(run(state, { type: 'claim', mission: 'wins' }).ok).toBe(false);
    state.career.wins = 120;
    const { ready, clout, next } = missionProgress(state, 'wins');
    expect(ready).toBe(2);
    expect(next).toEqual({ goal: 500, clout: 10 });
    expect(run(state, { type: 'claim', mission: 'wins' }).ok).toBe(true);
    expect(state.clout).toBe(clout);
    expect(run(state, { type: 'claim', mission: 'wins' }).ok).toBe(false);
    expect(missionProgress(state, 'wins')).toMatchObject({ claimed: 2, ready: 0, now: 120 });
  });

  it('are all within reach of the first hour or the first month', () => {
    const state = newGame(4);
    for (const id of MISSION_IDS) {
      const def: MissionDef = MISSIONS[id];
      if (def.tour) expect(def.steps).toHaveLength(1);
      expect(missionProgress(state, id).ready, id).toBe(0);
    }
  });

  it('keep counting from one era to the next', () => {
    const state = clubAt(14, 2);
    advance(state, 1000);
    const before = MISSION_IDS.map((id) => missionProgress(state, id).now);
    run(state, { type: 'newEra', keep: [] });
    MISSION_IDS.forEach((id, i) => expect(missionProgress(state, id).now, id).toBeGreaterThanOrEqual(before[i]!));
  });
});

describe('checkpoints', () => {
  it('pay for every division passed, and more for a new league', () => {
    expect(checkpointClout(1)).toBe(CHECKPOINT.division);
    expect(checkpointClout(3)).toBe(CHECKPOINT.league);
    const state = clubAt(4, 1);
    expect(checkpointsReady(state)).toEqual({ count: 4, clout: 3 * CHECKPOINT.division + CHECKPOINT.league });
    expect(run(state, { type: 'claimCheckpoints' }).ok).toBe(true);
    expect(state.clout).toBe(3 * CHECKPOINT.division + CHECKPOINT.league);
    expect(run(state, { type: 'claimCheckpoints' }).ok).toBe(false);
  });
});

describe('the daily login', () => {
  const claim = (state: GameState, day: number) => run(state, { type: 'claimDaily', day }).ok;

  it('pays once a day, and a missed day costs nothing but that day', () => {
    const state = newGame(1);
    expect(claim(state, 100)).toBe(true);
    expect(claim(state, 100)).toBe(false);
    expect(state.clout).toBe(DAILY[0]);
    expect(claim(state, 101)).toBe(true);
    expect(claim(state, 140)).toBe(true); // Six weeks later, on with day three.
    expect(state.clout).toBe(DAILY[0] + DAILY[1] + DAILY[2]);
    for (let i = 0; i < 4; i++) claim(state, 141 + i);
    expect(state.clout).toBe(DAILY.reduce((a, b) => a + b, 0));
  });

  it('pays nothing for turning the clock back', () => {
    const state = newGame(1);
    claim(state, 100);
    expect(claim(state, 99)).toBe(false);
    expect(claim(state, 100)).toBe(false);
  });

  it('shows up in the count of things to collect', () => {
    const state = newGame(1);
    expect(rewardsReady(state, 5)).toBe(1);
    claim(state, 5);
    expect(rewardsReady(state, 5)).toBe(0);
    state.career.wins = 1000;
    state.career.bestRank = 3;
    expect(rewardsReady(state, 5)).toBe(2);
  });
});

it('clout comes from goals and from nowhere else', () => {
  // A regular player for three days, who spends whatever they get.
  const { state } = playCareer(PROFILES.regular, 3, 11);
  let paid = 0;
  for (const id of MISSION_IDS) {
    for (const [, clout] of (MISSIONS[id] as MissionDef).steps.slice(0, state.missions[id] ?? 0)) paid += clout;
  }
  for (let rank = 1; rank <= state.checkpoints; rank++) paid += checkpointClout(rank);
  for (let i = 0; i < state.daily.count; i++) paid += dailyClout(i);
  expect(paid).toBeGreaterThan(200);
  expect(state.clout).toBeGreaterThanOrEqual(0);
  expect(state.clout).toBeLessThan(paid);

  // Time alone pays none.
  const idle = newGame(11);
  advance(idle, DAY);
  expect(idle.clout).toBe(0);
});
