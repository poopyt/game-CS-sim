import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHECKS, PLAN_IDS, PLANS } from '../src/content/plans.ts';
import { FACILITIES } from '../src/content/facilities.ts';
import { GATEKEEPERS } from '../src/content/gatekeepers.ts';
import { LEAGUES, NAMED_RANKS, rankName } from '../src/content/leagues.ts';
import { MAP_IDS, MAPS } from '../src/content/maps.ts';
import { METRICS, MISSIONS, type MissionDef } from '../src/content/missions.ts';
import { makeHandle, makeTag, makeTeamName, nameKey, OUR_WORDS, RIVAL_WORDS } from '../src/content/names.ts';
import { CHAPTER_IDS, PAGE_IDS, PAGES } from '../src/content/pages.ts';
import { RARITIES } from '../src/content/rarities.ts';
import { ROLES } from '../src/content/roles.ts';
import { SCOUT_LEVELS } from '../src/content/scouts.ts';
import { STAT_IDS, STATS } from '../src/content/stats.ts';
import { STYLES, type StyleDef } from '../src/content/styles.ts';
import { pagesFor, playMatch, Rng } from '../src/engine/index.ts';
import { tellRound } from '../src/narration/commentary.ts';
import { compact, percent } from '../src/narration/format.ts';
import { plainTeam } from './helpers.ts';

const sum = (numbers: readonly number[]) => numbers.reduce((a, b) => a + b, 0);

describe('content tables', () => {
  it('weigh positions so that Power adds up both ways: by player and by stat', () => {
    const roles = Object.values(ROLES);
    for (const role of roles) expect(sum(STAT_IDS.map((stat) => role.weights[stat]))).toBeCloseTo(1, 9);
    for (const stat of STAT_IDS) expect(sum(roles.map((role) => role.weights[stat]))).toBeCloseTo(1, 9);
  });

  it('give every style one soft spot, one plan against it, and no free Power', () => {
    for (const style of Object.values(STYLES) as StyleDef[]) {
      expect(sum(Object.values(style.skew)), style.name).toBeCloseTo(0, 9);
      if (!style.soft) continue;
      const stats = style.soft === 'fight' ? (['attack', 'defense'] as const) : [style.soft];
      for (const stat of stats) expect(style.skew[stat], style.name).toBeLessThan(-5);
      expect(style.strong).not.toBe(style.soft);
      // They never walk into their own weakness.
      expect(PLANS[style.plan!].check).toBe(style.strong);
    }
    expect(new Set(PLAN_IDS.map((id) => PLANS[id].check))).toEqual(new Set(CHECKS));
    expect(new Set(Object.values(STYLES).flatMap((s: StyleDef) => s.soft ?? []))).toEqual(new Set(CHECKS));
  });

  it('find better players, for more money and a longer wait, at every scouting level', () => {
    expect(SCOUT_LEVELS[0].odds).toEqual([100, 0, 0, 0, 0]);
    expect(SCOUT_LEVELS[1].odds).toEqual([85, 15, 0, 0, 0]);
    expect(SCOUT_LEVELS[2].odds).toEqual([75, 20, 5, 0, 0]);
    const average = (odds: readonly number[]) => sum(odds.map((share, i) => (share / 100) * RARITIES[i]!.power));
    SCOUT_LEVELS.forEach((level, i) => {
      expect(sum(level.odds)).toBeCloseTo(100, 9);
      if (i === 0) return;
      const before = SCOUT_LEVELS[i - 1]!;
      expect(average(level.odds)).toBeGreaterThan(average(before.odds));
      expect(level.cost).toBeGreaterThan(before.cost);
      expect(level.minutes).toBeGreaterThan(before.minutes);
    });
    RARITIES.forEach((r, i) => i && expect(r.power).toBeGreaterThan(RARITIES[i - 1]!.power + 5));
  });

  it('pay for missions in steps that only go up', () => {
    const missions = Object.values(MISSIONS) as MissionDef[];
    expect(new Set(missions.map((m) => m.name)).size).toBe(missions.length);
    for (const m of missions) {
      expect(METRICS).toContain(m.metric);
      if (m.steps.length > 1) expect(m.task).toMatch(/\{n\}|\{rarity\}/);
      m.steps.forEach(([goal, clout], i) => {
        expect(clout).toBeGreaterThan(0);
        if (i > 0) expect(goal).toBeGreaterThan(m.steps[i - 1]![0]);
      });
    }
  });

  it('have a gatekeeper for every league after the first, all with names of their own', () => {
    expect(GATEKEEPERS).toHaveLength(LEAGUES.length - 1);
    expect(new Set(GATEKEEPERS.map((g) => g.tag)).size).toBe(GATEKEEPERS.length);
  });

  it('have a page for every chapter, and a climb long enough to read them all', () => {
    for (const chapter of CHAPTER_IDS) expect(PAGE_IDS.some((id) => PAGES[id].chapter === chapter)).toBe(true);
    expect(pagesFor(null)).toBe(0);
    expect(pagesFor(12)).toBe(2);
    expect(pagesFor(NAMED_RANKS - 1)).toBe(PAGE_IDS.length);
  });

  it('name every rank once', () => {
    const names = Array.from({ length: NAMED_RANKS + 5 }, (_, r) => rankName(r));
    expect(new Set(names).size).toBe(names.length);
  });

  it('have facilities that get more expensive, maps with callouts and short stat names', () => {
    for (const f of Object.values(FACILITIES)) expect(f.costGrowth).toBeGreaterThan(1);
    for (const m of Object.values(MAPS)) expect(m.spots.length).toBeGreaterThanOrEqual(4);
    for (const stat of STAT_IDS) expect(STATS[stat].short).toHaveLength(3);
  });
});

describe('commentary', () => {
  it('tells every round to its end, and whose it was', () => {
    const [home, away] = [plainTeam(50), plainTeam(50)];
    const ends = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const match = { home, away, map: MAP_IDS[seed % MAP_IDS.length]!, seed };
      for (const [i, round] of playMatch({ ...match, favours: null }, true).log.entries()) {
        const { lines } = tellRound(match, round, i);
        const last = lines.at(-1)!;
        ends.add(round.end);
        expect(last.side).toBe(round.winner === 0 ? 'us' : 'them');
        // The last duel says it all, or else there is a line about the charge or the clock.
        expect(last.check === null).toBe(round.end !== 'elimination');
        for (const { text } of lines) expect(text).toMatch(/^[^{}]{6,60}$/);
      }
    }
    expect(ends.size).toBe(4);
  });
});

describe('numbers on screen', () => {
  it('stay short, and never round up to money you do not have', () => {
    expect([0, 999.9, 9999.9, 12_345, 999_999, 1.5e6, 2e33, 1e40].map(compact)).toEqual([
      '0', '999', '9,999', '12.3K', '999K', '1.50M', '2.00Dc', '1.00e40',
    ]);
    for (let n = 1; n < 1e36; n *= 1.37) expect(compact(n).length).toBeLessThanOrEqual(6);
  });

  it('round chances to whole percents', () => {
    expect([0, 0.004, 0.5, 0.996].map(percent)).toEqual(['0%', '0%', '50%', '100%']);
  });
});

describe('invented names', () => {
  // Real people and organisations have no business turning up in here.
  const REAL_HANDLES =
    's1mple zywoo niko device dupreeh magisk gla1ve xyp9x electronic perfecto b1t jl im aleksib w0nderful ropz rain karrigan broky frozen twistzz elige naf stewie2k tarik coldzera fallen fer taco fnx boltz kscerato yuurih art olofmeister krimz flusha jw pronax getright f0rest xizt friberg allu snax byali pashabiceps neo taz kennys shox nbk apex happy scream hunter nexa amanek jks m0nesy hooxi donk sh1ro zont1x chopper magixx ax1le hobbit nafany boombl4 flamie edward zeus guardian markeloff starix cadian stavn blamef xantares woxic spinx flamez mezii torzsi siuhy brollan snappi maden floppy grim jt shroud summit1g tenz faker';
  const REAL_TEAMS =
    'natus vincere|faze|g2|vitality|astralis|team liquid|fnatic|ninjas in pyjamas|mousesports|mouz|heroic|cloud9|virtus|furia|team spirit|sk gaming|luminosity|ence|big clan|complexity|og esports|paper rex|the mongolz|falcons|aurora|eternal fire';
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

  it('never produce a famous handle', () => {
    const real = new Set(REAL_HANDLES.split(' '));
    const rng = new Rng(4);
    const words = [...OUR_WORDS, ...RIVAL_WORDS];
    for (let i = 0; i < 20_000; i++) expect(real.has(plain(makeHandle(rng, words)))).toBe(false);
  });

  it('can be told apart: no word is mistaken for one on the other side', () => {
    const ours = new Set(OUR_WORDS.map(nameKey));
    for (const word of RIVAL_WORDS) expect(ours.has(nameKey(word)), word).toBe(false);
    for (const word of [...OUR_WORDS, ...RIVAL_WORDS]) expect(word).toMatch(/^[a-z]{4,}$/);
    const rng = new Rng(4);
    for (let i = 0; i < 5_000; i++) {
      const word = rng.pick(OUR_WORDS);
      expect(nameKey(makeHandle(rng, [word]))).toBe(nameKey(word));
    }
  });

  it('never produce a famous team, and always a usable tag', () => {
    const real = REAL_TEAMS.split('|').map(plain);
    const rng = new Rng(4);
    for (let i = 0; i < 400; i++) {
      const group = rng.int(1e9);
      const polish = rng.next();
      const names = Array.from({ length: 12 }, (_, nth) => makeTeamName(new Rng(group), polish, nth));
      for (const name of names) {
        expect(real).not.toContain(plain(name));
        expect(name.length).toBeLessThanOrEqual(24);
        expect(makeTag(name)).toMatch(/^[A-Z]{2,4}$/);
      }
      // Up to seven of them share a group, and no two of those share a word.
      for (let at = 0; at + 7 <= names.length; at++) {
        const words = names.slice(at, at + 7).flatMap((t) => t.split(/ (?=[^ ]+$)/));
        expect(new Set(words).size).toBe(words.length);
      }
    }
    for (const gate of GATEKEEPERS) expect(real).not.toContain(plain(gate.name));
  });
});

it('the engine never reads the clock or rolls unseeded dice', () => {
  const files = ['engine', 'content', 'balance', 'narration'].flatMap((dir) => {
    const root = join(import.meta.dirname, '../src', dir);
    return readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.ts'))
      .map((f) => join(root, f));
  });
  expect(files.length).toBeGreaterThan(10);
  for (const file of files) {
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    expect(code, file).not.toMatch(/Math\.random|Date\.now|new Date|performance\.now/);
  }
});
