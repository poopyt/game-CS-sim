import { beforeEach, describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/balance/config.ts';
import { NORMAL_SPEED, SPEEDS, type Speed } from '../../src/content/speeds.ts';
import { STAT_IDS } from '../../src/content/stats.ts';
import {
  advance,
  baseIncome,
  breakBeats,
  catchUp,
  fansWon,
  groupSize,
  matchInput,
  matchPrize,
  playMatch,
  readSave,
  Rng,
  roundBeats,
  run,
  seasonPrize,
  standings,
  stretchAt,
  writeSave,
  type GameEvent,
  type GameState,
} from '../../src/engine/index.ts';
import { clubAt, DAY, HOUR } from '../helpers.ts';

/** A finished match, with the season's prize if it was the last one. Money in seconds of base income. */
interface Played {
  at: number;
  score: [number, number];
  prize: number;
  fans: number;
  payout: number;
}

/** A club that stays as it is: nobody takes it up and nobody has anything left to learn, so every speed plays the same matches. */
function settled(seed: number): GameState {
  const state = clubAt(11, seed);
  state.league.rematchAt = Number.MAX_SAFE_INTEGER;
  for (const player of state.players) player.matches = 1e6;
  for (const stat of STAT_IDS) state.drills[stat] -= BALANCE.players.experienceMax;
  return state;
}

/** Play on, and let somebody choose the speed at the start of every round and every break. */
function play(state: GameState, matches: number, choose: (state: GameState) => Speed): Played[] {
  const seen: Played[] = [];
  const base = baseIncome(state.league.rank);
  while (seen.length < matches) {
    run(state, { type: 'speed', speed: choose(state) });
    advance(state, state.match ? roundBeats(state.speed) : BALANCE.time.breakBeats, (e) => {
      if (e.type === 'match') seen.push({ at: state.beat, score: e.score, prize: e.prize / base, fans: e.fans, payout: 0 });
      if (e.type === 'season') seen.at(-1)!.payout = e.payout / base;
    });
  }
  return seen;
}

const rounds = ({ score }: Played) => score[0] + score[1];
const normal = (m: Played) => BALANCE.time.breakBeats + rounds(m) * BALANCE.time.beatsPerRound;

it('a round takes 4, 8 or 16 seconds', () => {
  expect(SPEEDS.map(roundBeats).sort((a, b) => a - b)).toEqual([4, 8, 16]);
  expect(roundBeats(NORMAL_SPEED)).toBe(4);
});

it('at the normal speed every match takes and pays exactly what it should, to the last digit', () => {
  for (const away of [false, true]) {
    const state = clubAt(7, 3);
    const pay = away ? BALANCE.time.awayPay : 1;
    let whistle = 0;
    let before = structuredClone(state);
    let matches = 0;
    while (state.beat < 3 * DAY) {
      const events: GameEvent[] = [];
      advance(state, (state.match?.endsAt ?? state.nextMatchAt) - state.beat, (e) => events.push(e), away);
      for (const e of events) {
        if (e.type === 'match') {
          expect(e.prize).toBe(matchPrize(before, e.won) * pay);
          expect(e.fans).toBe(fansWon(before, e.won));
          expect(state.beat - whistle).toBe(breakBeats(NORMAL_SPEED) + (e.score[0] + e.score[1]) * roundBeats(NORMAL_SPEED));
          whistle = state.beat;
          matches++;
        }
        if (e.type === 'season') expect(e.payout).toBe(seasonPrize(before, e.place) * pay);
      }
      before = structuredClone(state);
    }
    expect(matches).toBeGreaterThan(2500);
  }
});

describe.each(SPEEDS)('at %s×', (speed) => {
  const stretch = stretchAt(speed);

  it('a season takes exactly as much longer as it pays more', () => {
    const usual = play(settled(4), 35, () => NORMAL_SPEED);
    const slow = play(settled(4), 35, () => speed);
    expect(slow.map((m) => m.score)).toEqual(usual.map((m) => m.score));
    // From the third season on: the very first match has a normal break before it, and the second season goes by the first.
    for (let i = 14; i < usual.length; i++) {
      expect(slow[i]!.at - slow[i - 1]!.at).toBe(stretch * (usual[i]!.at - usual[i - 1]!.at));
      expect(slow[i]!.prize).toBe(stretch * usual[i]!.prize);
      expect(slow[i]!.fans).toBe(stretch * usual[i]!.fans);
      expect(slow[i]!.payout).toBe(stretch * usual[i]!.payout);
    }
  });

  it('the break and the rounds take as long as they say', () => {
    const state = clubAt(4, 2);
    state.speed = speed;
    while (!state.match) advance(state, 1);
    while (state.match) advance(state, 1);
    const { beat } = state;
    expect(state.nextMatchAt - beat).toBe(breakBeats(speed));
    advance(state, breakBeats(speed));
    expect(state.match).toMatchObject({ startedAt: beat + breakBeats(speed), speed });
    const { score, startedAt, endsAt } = state.match!;
    expect(endsAt - startedAt).toBe((score[0] + score[1]) * roundBeats(speed));
  });

  it('what a place pays is settled when the season begins', () => {
    const state = settled(6);
    play(state, 14, () => speed);
    const { league } = structuredClone(state);
    expect(league).toMatchObject({ played: 0, stretch });
    const places = [0, 1, 2, 3, 4, 5, 6, 7].map((place) => (seasonPrize(state, place) * league.stretch) / baseIncome(11));
    expect(places).toContain(play(state, 7, () => 1).at(-1)!.payout);
  });
});

describe('changing speed', () => {
  /** Rounds played, with the fraction of the one that is on. */
  const at = ({ match, beat }: GameState) => (beat - match!.startedAt) / roundBeats(match!.speed);

  it('at random moments never moves the score, never goes back, and never beats the normal speed', () => {
    const rng = new Rng(12);
    const usual = play(settled(5), 60, () => NORMAL_SPEED);
    const state = settled(5);
    const seen: Played[] = [];
    let position = 0;
    let matchSeed = 0;
    while (seen.length < 60) {
      // Sometimes several times in the same second, sometimes not for a while.
      while (rng.chance(0.4)) {
        const { beat, match } = structuredClone(state);
        run(state, { type: 'speed', speed: rng.pick(SPEEDS) });
        expect(state.beat).toBe(beat);
        expect(state.match?.score).toEqual(match?.score);
      }
      advance(state, 1 + rng.int(4), (e) => {
        if (e.type === 'match') seen.push({ at: state.beat, score: e.score, prize: 0, fans: 0, payout: 0 });
      });
      if (!state.match) continue;
      if (state.match.seed === matchSeed) expect(at(state)).toBeGreaterThan(position);
      matchSeed = state.match.seed;
      position = at(state);
    }
    expect(seen.map((m) => m.score)).toEqual(usual.map((m) => m.score));
    for (let i = 1; i < seen.length; i++) {
      const took = seen[i]!.at - seen[i - 1]!.at;
      expect(took).toBeGreaterThanOrEqual(normal(seen[i]!));
      expect(took).toBeLessThanOrEqual(4 * normal(seen[i]!) + 1);
    }
  });

  it('never jumps on screen: a second that has begun goes by at the speed it began with', () => {
    const rng = new Rng(4);
    const state = settled(5);
    for (let second = 0; second < 2000; second++) {
      // The screen runs ahead of the clock by up to a second, at the speed of the match.
      const shown = state.match && at(state) + 1 / roundBeats(state.match.speed);
      run(state, { type: 'speed', speed: rng.pick(SPEEDS) });
      advance(state, 1);
      if (shown && state.match) expect(at(state)).toBeCloseTo(shown, 9);
    }
  });

  it('back and forth all the time holds nothing up', () => {
    const state = settled(5);
    while (!state.match) advance(state, 1);
    const { startedAt, endsAt } = state.match;
    while (state.match) {
      run(state, { type: 'speed', speed: 0.5 });
      advance(state, 1);
      run(state, { type: 'speed', speed: 2 });
      advance(state, 1);
    }
    // Every other second counted for a quarter.
    expect(state.beat).toBe(Math.ceil(startedAt + ((endsAt - startedAt) * 2) / 1.25));
  });

  it('makes a break shorter at once, and never longer', () => {
    const state = settled(5);
    state.speed = 0.5;
    play(state, 1, () => 0.5);
    expect(state.match).toBeNull();
    const whistle = state.lastMatchAt;
    expect(state.nextMatchAt).toBe(whistle + breakBeats(0.5));
    run(state, { type: 'speed', speed: 2 });
    advance(state, 1);
    const due = state.nextMatchAt;
    expect(due - whistle).toBeLessThanOrEqual(breakBeats(0.5) / 2);
    run(state, { type: 'speed', speed: 0.5 });
    advance(state, 1);
    expect(state.nextMatchAt).toBe(due);
  });
});

describe('money', () => {
  const CLUBS = [1, 2, 3, 4];
  /** Prize money per second, for every club. */
  const perSecond = (choose: (state: GameState) => Speed) =>
    CLUBS.map((seed) => {
      const seen = play(settled(seed), 420, choose);
      return seen.reduce((sum, m) => sum + m.prize + m.payout, 0) / seen.at(-1)!.at;
    });
  const usual = perSecond(() => NORMAL_SPEED);
  /** How much better a club does than one that leaves the speed alone. */
  const gain = (choose: (state: GameState) => Speed) =>
    perSecond(choose).reduce((sum, rate, i) => sum + rate / usual[i]! - 1, 0) / CLUBS.length;

  /** The score on screen right now. */
  const score = (() => {
    let of = 0;
    let log: [number, number][] = [];
    return (state: GameState) => {
      const match = state.match!;
      if (match.seed !== of) log = playMatch(matchInput(state, match), true).log.map((round) => round.score);
      of = match.seed;
      return log[Math.floor((state.beat - match.startedAt) / roundBeats(match.speed)) - 1] ?? [0, 0];
    };
  })();
  const ahead = (state: GameState) => (state.match ? score(state)[0] - score(state)[1] : 0);

  it.each([0.5, 1] as const)('comes in as fast at %s× as at the normal speed', (speed) => {
    expect(Math.abs(gain(() => speed))).toBeLessThan(0.01);
  });

  const TRICKS: Record<string, (state: GameState) => Speed> = {
    'slowing down the wins': ({ match }) => (match && match.score[0] > match.score[1] ? 0.5 : 2),
    'slowing down the losses': ({ match }) => (match && match.score[0] < match.score[1] ? 0.5 : 2),
    'slowing down when ahead': (state) => (ahead(state) >= 3 ? 0.5 : 2),
    'giving up early': (state) => (ahead(state) <= -3 ? 2 : 0.5),
    'long breaks': ({ match }) => (match ? 2 : 0.5),
    'short breaks': ({ match }) => (match ? 0.5 : 2),
    'slowing down a good season': ({ league }) => (league.played >= 4 && standings(league.table)[0] === 0 ? 0.5 : 2),
    'slowing down before an easy match': ({ league }) => (league.played === groupSize(league.rank) - 2 ? 0.5 : 2),
    'switching at random': ({ beat }) => new Rng(beat).pick(SPEEDS),
  };
  // Over a great many matches, the best of them gains five percent. If a match were
  // paid by its own length, slowing down when ahead would gain twenty.
  it.each(Object.entries(TRICKS))('cannot be made by %s', (_, choose) => {
    expect(gain(choose)).toBeLessThan(0.1);
  });
});

describe('closing the game', () => {
  let state: GameState;
  beforeEach(() => {
    state = settled(8);
    state.speed = 0.5;
    play(state, 3, () => 0.5);
    while (!state.match) advance(state, 1);
    advance(state, 60);
  });

  it('lets the match go on at the normal speed, and the rest after it', () => {
    const { score } = state.match!;
    const left = score[0] + score[1] - 61 / roundBeats(0.5);
    const whistles: number[] = [];
    const { beat } = state;
    advance(state, HOUR, (e) => e.type === 'match' && whistles.push(state.beat), true);
    expect(whistles[0]).toBe(beat + 1 + Math.ceil(left * roundBeats(NORMAL_SPEED)));
    expect(whistles.length).toBeGreaterThan(30);
  });

  it('hands the match that is on back at the speed of the player', () => {
    const report = catchUp(state, 6 * HOUR);
    expect(report.matches).toBeGreaterThan(200);
    // Back in the middle of a match.
    while (!state.match || state.match.endsAt < state.beat + 10) advance(state, 1, undefined, true);
    const { seed } = state.match;
    expect(state.match.speed).toBe(NORMAL_SPEED);
    advance(state, 1);
    expect(state.match).toMatchObject({ seed, speed: 0.5 });
  });

  it('pays in full for what was watched, and half for the rest', () => {
    const before = structuredClone(state);
    const prizes: number[] = [];
    advance(state, HOUR, (e) => e.type === 'match' && prizes.push(e.prize / matchPrize(before, e.won)), true);
    // The match before this one went at 0.5×: three parts watched on top of the usual one.
    expect(prizes[0]).toBeCloseTo(3.5, 9);
    // This one was watched for a minute of its time.
    expect(prizes[1]).toBeGreaterThan(0.5);
    expect(prizes[1]).toBeLessThan(3.5);
    for (const share of prizes.slice(2)) expect(share).toBeCloseTo(0.5, 9);
  });
});

it('a play-off and a new era go at the chosen speed too', () => {
  const state = clubAt(14, 2);
  state.speed = 0.5;
  state.league.playoff = { target: 15, won: 0, lost: 0 };
  const seen: (GameEvent & { at: number })[] = [];
  while (!seen.some((e) => e.type === 'playoff')) advance(state, 1, (e) => seen.push({ ...e, at: state.beat }));
  const games = seen.filter((e) => e.type === 'match');
  expect(games.length).toBeGreaterThanOrEqual(2);
  for (let i = 1; i < games.length; i++) {
    const { score } = games[i]! as GameEvent & { type: 'match' };
    expect(games[i]!.at - games[i - 1]!.at).toBe(breakBeats(0.5) + roundBeats(0.5) * (score[0] + score[1]));
  }

  // Half a match is thrown away. Nobody pays for it, and it does not count as a long one either.
  while (!state.match) advance(state, 1);
  advance(state, 100);
  expect(run(state, { type: 'newEra', keep: [] }).ok).toBe(true);
  const { beat } = state;
  expect(state).toMatchObject({ match: null, nextMatchAt: beat + breakBeats(0.5), speed: 0.5 });
  const [first] = play(state, 1, () => 0.5);
  expect(first!.at - beat).toBe(breakBeats(0.5) + roundBeats(0.5) * rounds(first!));
  expect(state.stretch).toBe(4);
});

it('a match that is thrown away after an update still counts as time played', () => {
  for (const speed of SPEEDS) {
    const state = settled(9);
    state.speed = speed;
    play(state, 2, () => speed);
    while (!state.match) advance(state, 1);
    advance(state, 30);
    const { state: loaded } = readSave(writeSave(state, 0).replace(/"sim":\d+/, '"sim":0'));
    expect(loaded.match).toBeNull();
    const [again] = play(loaded, 1, () => speed);
    expect(loaded.stretch).toBeCloseTo(stretchAt(speed) + 30 / normal(again!), 9);
  }
});
