import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/balance/config.ts';
import { HABIT_IDS, HABITS, type HabitDef } from '../../src/content/habits.ts';
import { RARITIES, TOP_RARITY } from '../../src/content/rarities.ts';
import { ROLE_IDS, ROLES } from '../../src/content/roles.ts';
import { eachStat, STAT_IDS } from '../../src/content/stats.ts';
import {
  exactPower,
  habitLevel,
  habitLevels,
  habitPrice,
  habitsOpen,
  powerIn,
  rankPower,
  run,
  sellPrice,
  squadPower,
  starter,
  teamStats,
  squadSheet,
  type GameState,
  type Player,
} from '../../src/engine/index.ts';
import { clubAt } from '../helpers.ts';

const { unlockRank, levels, baseCost } = BALANCE.habits;

let state: GameState;
let player: Player;
beforeEach(() => {
  state = clubAt(unlockRank, 3);
  state.cash = 1e15;
  player = starter(state, 'entry');
});

const upgrade = (habit = HABIT_IDS[0]!, playerId = player.id) => run(state, { type: 'upgradePlayer', playerId, habit });

/** Everything there is to buy for a player. */
function finish(who: Player): void {
  for (const habit of HABIT_IDS) for (let i = 0; i < levels; i++) expect(upgrade(habit, who.id).ok).toBe(true);
}

describe('player upgrades', () => {
  it('open at a rank, and stay open in every era after that', () => {
    const early = clubAt(unlockRank - 1, 3);
    early.cash = 1e15;
    expect(habitsOpen(early)).toBe(false);
    expect(run(early, { type: 'upgradePlayer', playerId: early.players[0]!.id, habit: 'focus' }).ok).toBe(false);
    expect(run(state, { type: 'newEra', keep: [] }).ok).toBe(true);
    expect(state.league.rank).toBe(0);
    expect(habitsOpen(state)).toBe(true);
  });

  it('cost cash, more for every level, and end after five', () => {
    const before = state.cash;
    expect(upgrade().ok).toBe(true);
    expect(before - state.cash).toBe(baseCost);
    for (let level = 1; level < levels; level++) {
      expect(habitPrice(level)).toBeGreaterThan(habitPrice(level - 1));
      expect(upgrade().ok).toBe(true);
    }
    const left = state.cash;
    expect(upgrade().ok).toBe(false);
    expect(state.cash).toBe(left);
    expect(habitLevel(player, HABIT_IDS[0]!)).toBe(levels);
    expect(upgrade('focus', 999_999).ok).toBe(false);
    state.cash = baseCost - 1;
    expect(upgrade('focus').ok).toBe(false);
    expect(habitLevels(player)).toBe(levels);
  });

  it('make a finished player 1.1 to 1.5 times as good as a new one of the next rarity', () => {
    for (let rarity = 0; rarity < TOP_RARITY; rarity++) {
      for (const role of ROLE_IDS) {
        const fresh = starter(state, role);
        const average = { ...fresh, rarity, matches: 0, habits: undefined, stats: eachStat(() => RARITIES[rarity]!.power) };
        state.players[state.players.indexOf(fresh)] = average;
        finish(average);
        const times = exactPower(state, average, role) / RARITIES[rarity + 1]!.power;
        expect(times).toBeGreaterThan(1.1);
        expect(times).toBeLessThan(1.5);
      }
    }
  });

  it('are all worth something in every position, and each position has a favourite', () => {
    const favourites = new Set<string>();
    for (const stat of STAT_IDS) {
      const all = HABIT_IDS.reduce((sum, id) => sum + (HABITS[id] as HabitDef).adds[stat], 0);
      expect(all).toBe(7);
    }
    for (const role of ROLE_IDS) {
      const worth = HABIT_IDS.map((id) => STAT_IDS.reduce((sum, stat) => sum + HABITS[id].adds[stat] * ROLES[role].weights[stat], 0));
      expect(Math.min(...worth)).toBeGreaterThan(0.5);
      favourites.add(HABIT_IDS[worth.indexOf(Math.max(...worth))]!);
    }
    expect(favourites.size).toBe(HABIT_IDS.length);
  });

  it('count in matches, and in a second position', () => {
    const power = squadPower(state);
    const { attack } = teamStats(squadSheet(state));
    player.second = 'sniper';
    const second = powerIn(state, player, 'sniper');
    finish(player);
    expect(squadPower(state)).toBeGreaterThan(power + 10);
    expect(teamStats(squadSheet(state)).attack).toBeGreaterThan(attack);
    expect(powerIn(state, player, 'sniper') / second).toBeCloseTo(1.35, 1);
  });

  it('bring nothing when the player is sold, and come along into a new era', () => {
    const price = sellPrice(state, player);
    finish(player);
    expect(sellPrice(state, player)).toBe(price);
    expect(run(state, { type: 'newEra', keep: [player.id] }).ok).toBe(true);
    expect(habitLevels(starter(state, 'entry'))).toBe(levels * HABIT_IDS.length);
  });

  it('are matched by opponents from the rank where they open, and only from there', () => {
    const { base, step, bend, habits, habitsMax } = BALANCE.ladder;
    const plain = (rank: number) => base + step * rank ** bend;
    for (let rank = 0; rank <= unlockRank; rank++) expect(rankPower(rank)).toBe(plain(rank));
    expect(rankPower(unlockRank + 3) - plain(unlockRank + 3)).toBeCloseTo(3 * habits, 9);
    expect(rankPower(200) - plain(200)).toBeCloseTo(habitsMax, 9);
  });
});
