import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/balance/config.ts';
import { GATEKEEPERS } from '../../src/content/gatekeepers.ts';
import { DIVISIONS, NAMED_RANKS } from '../../src/content/leagues.ts';
import { nameKey } from '../../src/content/names.ts';
import { STAT_IDS, type StatId } from '../../src/content/stats.ts';
import { STYLE_IDS, STYLES, type StyleId } from '../../src/content/styles.ts';
import {
  advance,
  gatekeeper,
  gatekeeperDef,
  groupSize,
  leagueIndex,
  newGame,
  nextFixture,
  opponent,
  opponentPower,
  powerToEnter,
  rankPower,
  readyPower,
  rematchBeats,
  rivalIn,
  sheetPower,
  squadPower,
  standings,
  teamStats,
  type GameEvent,
} from '../../src/engine/index.ts';
import { fixtures } from '../../src/engine/league.ts';
import { clubAt, DAY, HOUR } from '../helpers.ts';

describe('a group', () => {
  it.each([4, 6, 8])('of %i has everybody meet everybody once', (teams) => {
    const met = new Set<string>();
    for (let day = 0; day < teams - 1; day++) {
      const pairs = fixtures(teams, day);
      expect(new Set(pairs.flat()).size).toBe(teams);
      for (const [a, b] of pairs) met.add([a, b].sort((x, y) => x - y).join('-'));
    }
    expect(met.size).toBe((teams * (teams - 1)) / 2);
  });

  it('saves its toughest team for last', () => {
    const state = clubAt(9, 5);
    const powers = Array.from({ length: groupSize(9) - 1 }, (_, i) => opponentPower(state, i));
    expect(powers.at(-1)).toBeGreaterThan(powers[0]! + 20);
  });

  it('fields teams that are exactly as strong as advertised, in the style they are known for', () => {
    for (const rank of [0, 4, 12, 20, 29, 60]) {
      const state = clubAt(rank, 5);
      for (let i = 0; i < groupSize(rank) - 1; i++) {
        const rival = opponent(state, i);
        expect(sheetPower(rival.sheet)).toBeCloseTo(opponentPower(state, i), 6);
        expect(new Set(rival.sheet.fighters.map((f) => f.handle)).size).toBe(5);
        expect(opponent(state, i)).toEqual(rival);
        const { plan } = STYLES[rival.style];
        if (plan) expect(rival.sheet.plan).toBe(plan);
      }
    }
  });

  it('has soft spots that are really there', () => {
    // How far a team's stat is from an even share of its Power, per style.
    const gaps = Object.fromEntries(
      STYLE_IDS.map((id) => [id, Object.fromEntries(STAT_IDS.map((stat) => [stat, [] as number[]]))]),
    ) as Record<StyleId, Record<StatId, number[]>>;
    for (let seed = 1; seed <= 25; seed++) {
      const state = clubAt(8 + seed, seed);
      for (let i = 0; i < 7; i++) {
        const rival = opponent(state, i);
        const stats = teamStats(rival.sheet);
        for (const stat of STAT_IDS) gaps[rival.style][stat].push(stats[stat] - rival.power / STAT_IDS.length);
      }
    }
    const average = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0) / numbers.length;
    for (const id of STYLE_IDS) {
      const { soft } = STYLES[id];
      if (!soft) continue;
      for (const stat of soft === 'fight' ? (['attack', 'defense'] as const) : [soft]) {
        expect(average(gaps[id][stat]), `${id} ${stat}`).toBeLessThan(average(gaps.allrounders[stat]) - 6);
      }
    }
  });

  it('has every style in it once there is room for them all', () => {
    for (let seed = 1; seed < 30; seed++) {
      const state = clubAt(9 + (seed % 15), seed);
      const styles = Array.from({ length: 7 }, (_, i) => opponent(state, i).style);
      expect(new Set(styles).size).toBeGreaterThanOrEqual(STYLE_IDS.length - 1);
    }
  });

  it('changes one team at a time, and slowly enough to get to know them', () => {
    const state = clubAt(10, 4);
    const names = () => Array.from({ length: 7 }, (_, i) => opponent(state, i).name);
    let seasonsTogether = 0;
    for (let season = 0; season < 100; season++) {
      state.league.season = season;
      const now = names();
      state.league.season = season + 1;
      const next = names();
      const changed = now.filter((name) => !next.includes(name)).length;
      expect(changed).toBeLessThanOrEqual(1);
      if (changed === 0) seasonsTogether++;
    }
    expect(seasonsTogether).toBeGreaterThan(60);
  });

  it('never has two people or two teams you could mix up', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const state = clubAt(seed % 30, seed);
      advance(state, HOUR);
      const ours = [...state.players, ...state.scouting.report.map((l) => l.player)].map((p) => nameKey(p.handle));
      expect(new Set(ours).size).toBe(ours.length);
      const teams = Array.from({ length: groupSize(state.league.rank) - 1 }, (_, i) => opponent(state, i));
      for (const { sheet } of teams) {
        const theirs = sheet.fighters.map((f) => nameKey(f.handle));
        expect(new Set([...ours, ...theirs]).size).toBe(ours.length + 5);
      }
      const words = teams.flatMap((t) => t.name.split(/ (?=[^ ]+$)/));
      expect(new Set(words).size).toBe(words.length);
    }
  });
});

describe('fixtures', () => {
  it('announce the next opponent early, unless it still depends on a result', () => {
    const state = clubAt(7, 2);
    for (let i = 0; i < 300; i++) {
      const fixture = nextFixture(state);
      const last = state.match && state.league.played === groupSize(state.league.rank) - 2;
      if (!state.league.playoff) expect(fixture === null).toBe(Boolean(last));
      const before = state.match;
      advance(state, 20);
      if (fixture && state.match && state.match !== before) {
        expect(state.match.seed).toBe(fixture.seed);
        expect(rivalIn(state, state.match)).toEqual(fixture.rival);
      }
    }
  });
});

describe('going up', () => {
  const events = (state: ReturnType<typeof newGame>, beats: number) => {
    const seen: (GameEvent & { at: number })[] = [];
    advance(state, beats, (e) => seen.push({ ...e, at: state.beat }));
    return seen;
  };

  it('takes a top-two finish and the Power to hold our own, match-ups included', () => {
    const state = clubAt(4, 11);
    advance(state, 4 * DAY, (e) => {
      if (e.type !== 'season') return;
      if (e.then === 'stay') expect(e.place).toBeGreaterThanOrEqual(2);
      else expect(e.place).toBeLessThan(2);
      const strong = readyPower(state) >= powerToEnter(e.rank + 1);
      if (e.then === 'tooWeak') expect(strong).toBe(false);
      if (e.then === 'promoted' || e.then === 'playoff') expect(strong).toBe(true);
    });
    expect(powerToEnter(8)).toBeLessThan(rankPower(8));
  });

  it('never goes the other way', () => {
    const state = newGame(8);
    let rank = 0;
    advance(state, 2 * DAY, () => {
      expect(state.league.rank).toBeGreaterThanOrEqual(rank);
      rank = state.league.rank;
    });
  });

  it('means beating the same gatekeeper in every era before a new league opens', () => {
    const state = clubAt(5, 3);
    for (const stat of STAT_IDS) state.drills[stat] += 6;
    const seen = events(state, 6 * HOUR);
    const entered = seen.filter((e) => e.type === 'promoted' && leagueIndex(e.from) < leagueIndex(e.to));
    expect(entered.length).toBeGreaterThan(0);
    for (const e of entered) {
      const before = seen[seen.indexOf(e) - 1]!;
      expect(before).toMatchObject({ type: 'playoff', won: true });
    }
    for (let gate = 1; gate <= GATEKEEPERS.length; gate++) {
      const target = gate * DIVISIONS;
      expect(gatekeeperDef(target)).toBe(GATEKEEPERS[gate - 1]);
      const now = gatekeeper(state, target);
      state.era.number++;
      expect(gatekeeper(state, target)).toEqual(now);
      expect(sheetPower(now.sheet)).toBeCloseTo(now.power, 6);
    }
    expect(NAMED_RANKS / DIVISIONS).toBe(GATEKEEPERS.length + 1);
  });

  it('means waiting for a rematch after a lost play-off', () => {
    let checked = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const state = clubAt(8, seed);
      const seen = events(state, 12 * HOUR);
      const lost = seen.findIndex((e) => e.type === 'playoff' && !e.won);
      if (lost < 0) continue;
      const { at, target } = seen[lost] as GameEvent & { type: 'playoff'; at: number };
      const wait = rematchBeats(target);
      expect(wait).toBe(BALANCE.ladder.rematchMinutes * 60 * leagueIndex(target));
      for (const e of seen.slice(lost + 1)) {
        if (e.type !== 'season') continue;
        if (e.at < at + wait) expect(e.then).not.toBe('playoff');
        else break;
      }
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('skips divisions that would be a walk in the park', () => {
    const state = clubAt(1, 6);
    for (const stat of STAT_IDS) state.drills[stat] += 40;
    const jump = events(state, HOUR).find((e) => e.type === 'promoted') as Extract<GameEvent, { type: 'promoted' }>;
    expect(jump.to - jump.from).toBeGreaterThan(3);
    expect(rankPower(jump.to)).toBeGreaterThan(squadPower(state) - 60);
  });
});

it('the table sorts by wins, then by rounds', () => {
  const row = (won: number, diff: number) => ({ won, lost: 3 - won, diff });
  expect(standings([row(1, 9), row(3, 2), row(1, 12), row(2, -4)])).toEqual([1, 3, 2, 0]);
});
