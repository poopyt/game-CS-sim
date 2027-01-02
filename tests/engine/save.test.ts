import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/balance/config.ts';
import { ROLE_IDS } from '../../src/content/roles.ts';
import { NORMAL_SPEED, type Speed } from '../../src/content/speeds.ts';
import {
  advance,
  matchPrize,
  newGame,
  habitLevels,
  rankPower,
  readSave,
  run,
  SaveError,
  SAVE_VERSION,
  squadPower,
  starter,
  writeSave,
  type GameEvent,
} from '../../src/engine/index.ts';
import { clubAt, HOUR } from '../helpers.ts';

describe('saves', () => {
  it('survive a round trip and carry on exactly where they left off', () => {
    const state = newGame(9);
    run(state, { type: 'drill', stat: 'nerve', levels: 2 });
    run(state, { type: 'hold', playerId: state.scouting.report[0]!.player.id });
    advance(state, 50_000);
    const loaded = readSave(writeSave(state, 1234));
    expect(loaded.savedAt).toBe(1234);
    expect(loaded.state).toEqual(state);
    advance(state, 20_000);
    advance(loaded.state, 20_000);
    expect(loaded.state).toEqual(state);
  });

  it('stay small, however long the career', () => {
    const state = clubAt(28, 9);
    state.extraSlots = 8;
    state.scouting.level = 10;
    advance(state, 5 * 86_400);
    expect(writeSave(state, 0).length).toBeLessThan(14_000);
  });

  it.each([
    ['nonsense', 'hello'],
    ['another game', '{"game":"chess","version":1,"state":{}}'],
    ['a missing state', '{"game":"eco-round","version":1}'],
    ['a newer version', '{"game":"eco-round","version":999,"state":{}}'],
    ['null', 'null'],
  ])('reject %s with a readable message', (_, text) => {
    expect(() => readSave(text)).toThrow(SaveError);
  });

  it('replay a half-finished match if the match rules have changed since', () => {
    const state = newGame(9);
    advance(state, 20);
    expect(state.match).not.toBeNull();
    const old = writeSave(state, 0).replace(/"sim":\d+/, '"sim":0');
    const { state: loaded } = readSave(old);
    expect(loaded.match).toBeNull();
    expect(loaded.league.played).toBe(state.league.played);
    advance(loaded, 1);
    expect(loaded.match).not.toBeNull();
  });

  it('play at the normal speed if this version does not know theirs', () => {
    const state = newGame(9);
    run(state, { type: 'speed', speed: 0.5 });
    advance(state, 50);
    for (const unknown of [-1, 0, 4, null]) {
      const { state: loaded } = readSave(writeSave({ ...state, speed: unknown as Speed }, 0));
      expect(loaded).toEqual({ ...state, speed: NORMAL_SPEED });
      advance(loaded, HOUR);
      expect(loaded.league.played + loaded.league.season).toBeGreaterThan(0);
    }
  });
});

describe('careers from version 1', () => {
  it.each(['hour', 'day1', 'day9'])('carry on after %s: same club, same people, same place on the ladder', (name) => {
    const text = readFileSync(new URL(`../fixtures/v1-${name}.json`, import.meta.url), 'utf8');
    const old = JSON.parse(text).state;
    const { state } = readSave(text);

    expect(state.org).toEqual(old.org);
    expect(state.beat).toBe(old.beat);
    expect(state.league.rank).toBe(old.league.rank);
    expect(state.legacy).toBe(old.legacy);
    expect(state.career).toMatchObject({ matches: old.career.matches, wins: old.career.wins, titles: old.career.seasonsWon });
    expect(state.players.map((p) => [p.id, p.handle, p.role, p.kills])).toEqual(
      old.players.map((p: { id: number; handle: string; role: string; kills: number }) => [p.id, p.handle, p.role, p.kills]),
    );
    expect(state.lineup).toEqual(old.lineup);
    for (const found of Object.values(old.scouting.shortlist) as { id: number }[]) {
      expect(state.scouting.report.some((l) => l.player.id === found.id)).toBe(true);
    }
    expect(state.scouting.report.length).toBeLessThanOrEqual(BALANCE.scouting.most);

    // At home where they are: not outclassed, and not walking over everybody either.
    const gap = squadPower(state) - rankPower(state.league.rank);
    expect(gap).toBeGreaterThan(-35);
    expect(gap).toBeLessThan(60);
    // Every goal reached along the way can still be collected.
    expect(state.clout).toBe(0);
    expect(run(state, { type: 'claimCheckpoints' }).ok).toBe(old.career.bestRank > 0);

    expect(() => advance(state, 6 * HOUR)).not.toThrow();
    expect(state.league.rank).toBeGreaterThanOrEqual(old.league.rank);
    expect(new Set(ROLE_IDS.map((role) => state.lineup[role])).size).toBe(5);
    expect(JSON.parse(writeSave(state, 0)).version).toBe(SAVE_VERSION);
    expect(JSON.stringify(state)).not.toContain('null,null');
  });
});

describe('careers from version 2', () => {
  it.each(['hour', 'playoff'])('carry on after %s as if nothing had changed', (name) => {
    const text = readFileSync(new URL(`../fixtures/v2-${name}.json`, import.meta.url), 'utf8');
    const old = JSON.parse(text).state;
    const { state } = readSave(text);

    // Nothing is lost, and nobody who is under way gets a tutorial. Opponents have
    // changed a little since, so a match that was on kicks off again.
    expect(state).toMatchObject({ ...old, match: null, nextMatchAt: old.match ? old.beat : old.nextMatchAt });
    expect(state.tutorial).toBeNull();
    expect(state.speed).toBe(NORMAL_SPEED);

    // The match or break it stopped in pays what it always did.
    const before = state.career.earned;
    const events: GameEvent[] = [];
    while (!events.some((e) => e.type === 'match')) advance(state, 1, (e) => events.push(e));
    const match = events.find((e) => e.type === 'match')!;
    expect(match.prize).toBe(matchPrize(readSave(text).state, match.won));
    expect(state.career.earned).toBeGreaterThan(before);

    expect(() => advance(state, 6 * HOUR)).not.toThrow();
    expect(JSON.parse(writeSave(state, 0)).version).toBe(SAVE_VERSION);
  });
});

describe('careers from version 3', () => {
  const load = (name: string) => {
    const text = readFileSync(new URL(`../fixtures/v3-${name}.json`, import.meta.url), 'utf8');
    return { old: JSON.parse(text).state, state: readSave(text).state };
  };

  it('carry on below the ranks that got harder as if nothing had changed', () => {
    const { old, state } = load('day1');
    expect(state).toEqual({ ...old, match: null, nextMatchAt: old.beat });
    expect(() => advance(state, 6 * HOUR)).not.toThrow();
  });

  it('get the upgrades it takes to keep up further on, and not many more', () => {
    const { old, state } = load('day14');
    const { rank } = old.league;
    expect(rank).toBe(24);
    expect(state).toMatchObject({ cash: old.cash, drills: old.drills, lineup: old.lineup, league: old.league });
    const harder = rankPower(rank) - (BALANCE.ladder.base + BALANCE.ladder.step * rank ** BALANCE.ladder.bend);
    expect(harder).toBeCloseTo(6 * BALANCE.ladder.habits, 9);
    const without = { ...state, players: state.players.map((p) => ({ ...p, habits: undefined })) };
    const gained = squadPower(state) - squadPower(without);
    expect(gained).toBeGreaterThanOrEqual(harder);
    expect(gained).toBeLessThan(harder + 5);
    for (const role of ROLE_IDS) expect(habitLevels(starter(state, role))).toBeGreaterThan(0);
    expect(() => advance(state, 6 * HOUR)).not.toThrow();
  });
});
