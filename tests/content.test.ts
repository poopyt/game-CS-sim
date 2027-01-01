import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FACILITIES } from '../src/content/facilities.ts';
import { NAMED_RANKS, rankName } from '../src/content/leagues.ts';
import { MAPS } from '../src/content/maps.ts';
import { makeHandle, makeTag, makeTeamName } from '../src/content/names.ts';
import { ATTRIBUTES, ROLES } from '../src/content/roles.ts';
import { TIERS } from '../src/content/tiers.ts';
import { Rng } from '../src/engine/index.ts';

describe('content tables', () => {
  it('have role weights that add up to one', () => {
    for (const role of Object.values(ROLES)) {
      expect(ATTRIBUTES.reduce((sum, a) => sum + role.weights[a], 0)).toBeCloseTo(1, 9);
    }
  });

  it('make better talent stronger, rarer, dearer and later', () => {
    for (let i = 1; i < TIERS.length; i++) {
      expect(TIERS[i]!.strength).toBeGreaterThan(TIERS[i - 1]!.strength);
      expect(TIERS[i]!.odds).toBeLessThan(TIERS[i - 1]!.odds);
      expect(TIERS[i]!.feeMinutes).toBeGreaterThan(TIERS[i - 1]!.feeMinutes);
      expect(TIERS[i]!.unlockRank).toBeGreaterThanOrEqual(TIERS[i - 1]!.unlockRank);
    }
  });

  it('name every rank once', () => {
    const names = Array.from({ length: NAMED_RANKS + 5 }, (_, r) => rankName(r));
    expect(new Set(names).size).toBe(names.length);
  });

  it('have facilities that get more expensive and maps with callouts', () => {
    for (const f of Object.values(FACILITIES)) expect(f.costGrowth).toBeGreaterThan(1);
    for (const m of Object.values(MAPS)) expect(m.spots.length).toBeGreaterThanOrEqual(4);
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
    for (let i = 0; i < 20_000; i++) expect(real.has(plain(makeHandle(rng)))).toBe(false);
  });

  it('never produce a famous team, and always a usable tag', () => {
    const real = REAL_TEAMS.split('|').map(plain);
    const rng = new Rng(4);
    for (let i = 0; i < 5_000; i++) {
      const name = makeTeamName(rng, rng.next());
      expect(real).not.toContain(plain(name));
      expect(makeTag(name)).toMatch(/^[A-Z]{2,4}$/);
    }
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
