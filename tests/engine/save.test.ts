import { describe, expect, it } from 'vitest';
import { advance, newGame, readSave, run, SaveError, writeSave } from '../../src/engine/index.ts';

describe('saves', () => {
  it('survive a round trip and carry on exactly where they left off', () => {
    const state = newGame(9);
    run(state, { type: 'train', role: 'lurker', levels: 2 });
    advance(state, 50_000);
    const loaded = readSave(writeSave(state, 1234));
    expect(loaded.savedAt).toBe(1234);
    expect(loaded.state).toEqual(state);
    advance(state, 20_000);
    advance(loaded.state, 20_000);
    expect(loaded.state).toEqual(state);
  });

  it('stay small, however long the career', () => {
    const state = newGame(9);
    advance(state, 5 * 86_400);
    expect(writeSave(state, 0).length).toBeLessThan(12_000);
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
});
