import { describe, expect, it } from 'vitest';
import { FIELD, FLOORS, PIECES, type Floor, type PieceDef, type Spot } from '../src/content/floors.ts';
import { MAP_IDS, MAPS, type MapId } from '../src/content/maps.ts';
import { playMatch, type Round } from '../src/engine/index.ts';
import { tellRound } from '../src/narration/commentary.ts';
import { distance, GIRTH, groundOf, outline } from '../src/narration/ground.ts';
import { clockAt, stage, where, type Scene } from '../src/narration/staging.ts';
import { plainTeam } from './helpers.ts';

/** Nobody covers more steps in a round than this, and a little for rounding. */
const FASTEST = 150.5;

interface Shown {
  match: { home: ReturnType<typeof plainTeam>; away: ReturnType<typeof plainTeam>; map: MapId; seed: number };
  round: Round;
  index: number;
  scene: Scene;
  /** To find it again. */
  name: string;
}

/** Every round of a few matches on a map, acted out. */
function watch(map: MapId, matches: number): Shown[] {
  return Array.from({ length: matches }, (_, n) => {
    const match = { home: plainTeam(50), away: plainTeam(50), map, seed: 11 + n * 7919 };
    return playMatch({ ...match, favours: null }, true).log.map((round, index): Shown => {
      return { match, round, index, scene: stage(match, round, index), name: `${map}, seed ${match.seed}, round ${index + 1}` };
    });
  }).flat();
}

/** How far a spot is from the closest thing people cannot walk through. Worked out here, without the code it checks. */
function roomAt(map: MapId, [x, y]: Spot): number {
  let least = Infinity;
  for (const corners of SOLIDS[map]) {
    let [inside, away] = [true, Infinity];
    corners.forEach(([ax, ay], i) => {
      const [bx, by] = corners[(i + 1) % corners.length]!;
      const [dx, dy] = [bx - ax, by - ay];
      if ((x - ax) * dy > (y - ay) * dx) inside = false;
      const along = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      away = Math.min(away, (ax + dx * along - x) ** 2 + (ay + dy * along - y) ** 2);
    });
    least = Math.min(least, inside ? -1 : Math.sqrt(away));
  }
  return least;
}
const SOLIDS = Object.fromEntries(
  MAP_IDS.map((map) => [map, FLOORS[map].pieces.filter(([what]) => ['tall', 'low'].includes((PIECES[what] as PieceDef).is)).map((piece) => outline(piece))]),
) as Record<MapId, Spot[][]>;

describe.each(MAP_IDS)('the floor plan of %s', (map) => {
  const floor: Floor = FLOORS[map];
  const ground = groundOf(map);
  const { attack, defend, sites, spots } = floor;

  it('has room for everybody where a round starts, and for somebody next to every place it talks about', () => {
    for (const start of [attack, defend]) expect(ground.near(start, 7, () => true).length).toBeGreaterThan(40);
    for (const site of Object.values(sites)) expect(roomAt(map, site)).toBeGreaterThan(GIRTH - 0.01);
    for (const [name, spot] of Object.entries(spots)) expect(distance(ground.nearest(spot), spot), name).toBeLessThan(4);
  });

  it('has no corner that somebody could stand in but never get to', () => {
    const fromStart = ground.far(attack);
    for (const { at } of ground.places) expect(fromStart(at), String(at)).toBeLessThan(FIELD.width * 2);
  });

  it('sends the attackers in from the left, and gives the defenders the shorter way', () => {
    for (const site of Object.values(sites)) {
      expect(attack[0]).toBeLessThan(site[0] - 20);
      expect(ground.far(defend)(site)).toBeLessThan(ground.far(attack)(site) * 0.75);
    }
  });
});

describe.each(MAP_IDS)('a round on %s', (map) => {
  const shown = watch(map, 3);

  it('goes the way the log says', () => {
    for (const { round, scene, name } of shown) {
      const { kills, plant, defuse, over, actors } = scene;
      const times = [0.2, ...kills.map(({ at }) => at)];
      for (let i = 1; i < times.length; i++) expect(times[i], name).toBeGreaterThan(times[i - 1]!);
      expect(over, name).toBeGreaterThanOrEqual(times.at(-1)!);
      expect(over, name).toBeLessThan(0.95);
      round.kills.forEach(({ team, victim }, i) => expect(actors[(1 - team) * 5 + victim]!.dies, name).toBe(kills[i]!.at));
      expect(actors.filter(({ dies }) => dies < Infinity), name).toHaveLength(round.kills.length);

      expect(plant !== null, name).toBe(round.plantedAfter >= 0);
      if (plant) expect(kills.filter(({ at }) => at < plant.at), name).toHaveLength(round.plantedAfter);
      expect(defuse !== null, name).toBe(round.end === 'defuse');
    }
  });

  it('has nobody walk through a wall, run faster than people can, or move once they are down', () => {
    const step = 1 / 80;
    for (const { scene, name } of shown) {
      let [fastest, closest] = [0, Infinity];
      for (const actor of scene.actors) {
        let last = where(actor, 0).at;
        for (let t = step; t <= 1; t += step) {
          const { at } = where(actor, t);
          const moved = distance(last, at);
          if (!moved) continue;
          // On the way, and also right after they fell, if that was in between.
          fastest = Math.max(fastest, t - step < actor.dies ? moved / step : Infinity);
          closest = Math.min(closest, roomAt(map, at));
          last = at;
        }
      }
      expect(fastest, name).toBeLessThan(FASTEST);
      expect(closest, name).toBeGreaterThan(GIRTH - 0.01);
    }
  });

  it('gives whoever shoots somebody a clear line, and says where it was', () => {
    const closest = (at: Spot) => Object.entries<Spot>(FLOORS[map].spots).sort(([, a], [, b]) => distance(a, at) - distance(b, at))[0]![0];
    for (const { round, scene, name } of shown) {
      round.kills.forEach(({ team, killer, victim }, i) => {
        const { at, spot } = scene.kills[i]!;
        const from = where(scene.actors[team * 5 + killer]!, at).at;
        const to = where(scene.actors[(1 - team) * 5 + victim]!, at).at;
        expect(groundOf(map).sees(from, to), name).toBe(true);
        expect([closest(from), closest(to)], name).toContain(spot);
      });
    }
  });

  it('has somebody at the charge to plant and to defuse it, and nobody when it goes off', () => {
    for (const { round, scene, name } of shown) {
      const { actors, plant, defuse, over } = scene;
      const charge = FLOORS[map].sites[scene.site];
      for (const work of [plant, defuse]) {
        if (!work) continue;
        const { team, dies } = actors[work.by]!;
        expect(team === round.attackers, name).toBe(work === plant);
        expect(dies, name).toBeGreaterThan(work.at);
        for (const t of [work.from, work.at]) expect(distance(where(actors[work.by]!, t).at, charge), name).toBeLessThan(0.1);
      }
      if (round.end !== 'detonation') continue;
      for (const actor of actors) if (actor.dies > over) expect(distance(where(actor, over).at, charge), name).toBeGreaterThan(8);
    }
  });

  it('hardly ever has two enemies walk through each other', () => {
    const bumps = shown.filter(({ scene: { actors, over } }) => {
      for (let t = 0; t < over; t += 0.01) {
        const standing = actors.filter(({ dies }) => dies > t).map((actor) => ({ team: actor.team, at: where(actor, t).at }));
        if (standing.some((a) => standing.some((b) => a.team < b.team && distance(a.at, b.at) < 2.2))) return true;
      }
      return false;
    });
    expect(bumps.length / shown.length, bumps.map(({ name }) => name).join('; ')).toBeLessThan(0.05);
  });

  it('runs the clock down, and starts it again once the charge is down', () => {
    for (const { round, scene, name } of shown) {
      expect(clockAt(scene, 0), name).toBe(105);
      let last = Infinity;
      for (let t = 0; t <= 1; t += 0.01) {
        if (scene.plant && t >= scene.plant.at && t < scene.plant.at + 0.01) last = 40;
        const left = clockAt(scene, t);
        expect(left, name).toBeLessThanOrEqual(last);
        expect(left, name).toBeGreaterThanOrEqual(0);
        last = left;
      }
      expect(last === 0, name).toBe(round.end === 'detonation' || round.end === 'time');
    }
  });

  it('is told where it happens and when, and gets around the whole map', () => {
    const heard = new Set<string>();
    for (const { match, round, index, scene, name } of shown) {
      const lines = tellRound(match, round, index);
      lines.forEach(({ at }, i) => expect(at, name).toBeGreaterThanOrEqual(lines[i - 1]?.at ?? 0));
      const moments = [...scene.kills, ...(scene.plant ? [scene.plant] : [])];
      for (const { text, at } of lines) {
        const spot = MAPS[map].spots.find((callout) => text.includes(callout));
        if (!spot) continue;
        expect(moments.find((moment) => moment.at === at)?.spot, text).toBe(spot);
        heard.add(spot);
      }
    }
    expect([...heard].sort()).toEqual([...MAPS[map].spots].sort());
  });
});

it('a round looks the same every time', () => {
  const [once, again] = [watch('tramline', 1), watch('tramline', 1)];
  expect(once.length).toBeGreaterThan(12);
  once.forEach(({ round, scene }, i) => {
    expect(again[i]!.round).not.toBe(round);
    expect(again[i]!.scene).toEqual(scene);
  });
});
