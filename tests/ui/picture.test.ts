import { describe, expect, it, vi } from 'vitest';
import { MAP_IDS } from '../../src/content/maps.ts';
import { playMatch, type Round } from '../../src/engine/index.ts';
import { stage } from '../../src/narration/staging.ts';
import { drawAction, drawBoard, drawPeople } from '../../src/ui/action.ts';
import { paintMap } from '../../src/ui/scenery.ts';
import { plainTeam } from '../helpers.ts';

/**
 * A canvas that draws nothing, but is stricter than a real one: that one says
 * nothing about a number that is none, and the picture just stays empty. It
 * keeps a list of what it was asked for.
 */
function strictCanvas() {
  const log: string[] = [];
  const settings: Record<string, unknown> = {};
  let saved = 0;
  const fine = (name: string, values: unknown[]) => {
    for (const value of values) {
      if (typeof value === 'number' ? !Number.isFinite(value) : /NaN|undefined|Infinity/.test(String(value))) throw new Error(`${name} got ${values.join(', ')}`);
    }
    log.push(name + ' ' + values.map((value) => (typeof value === 'number' ? value.toFixed(3) : String(value))).join(' '));
  };
  /** Where the radii are among the numbers. A real canvas refuses those below zero. */
  const radii: Record<string, number[]> = { arc: [2], ellipse: [2, 3], createRadialGradient: [2, 5], roundRect: [4] };
  const gradient = { addColorStop: (at: number, colour: string) => fine('addColorStop', [at, colour]), toString: () => 'gradient' };
  const g = new Proxy(settings, {
    set(_, name: string, value) {
      fine(name, [value]);
      settings[name] = value;
      return true;
    },
    get(_, name: string) {
      if (name in settings) return settings[name];
      return (...values: unknown[]) => {
        fine(name, values.map((value) => (value === canvas ? 'canvas' : value)));
        for (const i of radii[name] ?? []) if ((values[i] as number) < 0) throw new Error(`${name} got a radius of ${values[i]}`);
        if (name === 'save') saved++;
        if (name === 'restore' && --saved < 0) throw new Error('restored more than was saved');
        return gradient;
      };
    },
  }) as unknown as CanvasRenderingContext2D;
  const canvas = { width: 0, height: 0, getContext: () => g, toString: () => 'canvas' } as unknown as HTMLCanvasElement;
  return { canvas, g, log, open: () => saved };
}

describe('the picture of the match', () => {
  it.each(MAP_IDS)('has %s painted, with the same stones and stains every time', (map) => {
    const sheets: ReturnType<typeof strictCanvas>[] = [];
    vi.stubGlobal('document', { createElement: () => (sheets.push(strictCanvas()), sheets.at(-1)!.canvas) });
    const scenery = paintMap(map, 400, 188);
    const painted = sheets.map(({ log }) => log.join('\n'));
    expect(painted.join('').length).toBeGreaterThan(10_000);
    for (const sheet of sheets) expect(sheet.open()).toBe(0);
    for (const canvas of [scenery.below, scenery.above]) expect([canvas.width, canvas.height]).toEqual([400, 188]);

    sheets.length = 0;
    paintMap(map, 400, 188);
    expect(sheets.map(({ log }) => log.join('\n'))).toEqual(painted);
  });

  it('can be drawn at any moment of any round, at every speed', () => {
    const ends = new Map<Round['end'], number>();
    for (let seed = 1; seed < 40 && ends.size < 4; seed++) {
      const match = { home: plainTeam(50), away: plainTeam(50), map: MAP_IDS[seed % MAP_IDS.length]!, seed };
      for (const [index, round] of playMatch({ ...match, favours: null }, true).log.entries()) {
        if (ends.has(round.end)) continue;
        ends.set(round.end, seed);
        const scene = stage(match, round, index);
        const words = new Set<string>();
        for (const seconds of [4, 8, 16, 1e6]) {
          for (let t = 0; t <= 1; t += 0.004) {
            const sheet = strictCanvas();
            const moment = { scene, t, seconds, calm: seconds === 8 };
            drawPeople(sheet.g, moment);
            drawAction(sheet.g, moment);
            drawBoard(sheet.g, moment, 6.25, 12);
            expect(sheet.open()).toBe(0);
            const [word, ...more] = sheet.log.filter((line) => line.startsWith('fillText'));
            expect(more).toHaveLength(0);
            words.add(word!.split(' ')[1]!);
          }
        }
        // First the clock, and then whose round it was.
        const [result, ...times] = [...words].reverse();
        expect(result).toBe(round.winner === 0 ? 'Won' : 'Lost');
        for (const time of times) expect(time).toMatch(/^[01]:[0-5]\d$/);
        expect(times.length).toBeGreaterThan(30);
      }
    }
    expect(ends.size).toBe(4);
  });
});
