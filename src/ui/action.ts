import { FIELD, FLOORS, type Spot } from '../content/floors.ts';
import { ROLE_IDS } from '../content/roles.ts';
import type { Buy } from '../engine/index.ts';
import { clock } from '../narration/format.ts';
import { clockAt, facing, where, type Scene, type Shot, type Work } from '../narration/staging.ts';
import { grey } from './scenery.ts';

/**
 * Draws the people on a map and what they do to each other. Everything follows
 * from the scene and the time, so any moment can be drawn on its own.
 *
 * Who is where goes by shares of the round. How long a shot or a flash can be
 * seen goes by real seconds, whatever the speed.
 */
export interface Moment {
  scene: Scene;
  /** How far into the round, from 0 to 1. */
  t: number;
  /** How long the round takes. */
  seconds: number;
  /** Without flashes and shakes, for those who asked their device for less of that. */
  calm: boolean;
}

type Ctx = CanvasRenderingContext2D;

/** Ours are yellow, like everywhere. Theirs are lighter than anything on the maps. */
const SHADES = ['#ffd21a', '#f0eee4'] as const;

type Gun = 'pistol' | 'short' | 'long' | 'scoped';
/** How far it sticks out, in steps. */
const BARREL: Record<Gun, number> = { pistol: 1, short: 1.35, long: 1.75, scoped: 2.3 };

/** What somebody carries: what the team could pay for, and what they are good at. */
function gunOf(buy: Buy, index: number): Gun {
  if (buy === 'pistol' || buy === 'save') return 'pistol';
  if (buy === 'half') return 'short';
  return ROLE_IDS[index % 5] === 'sniper' ? 'scoped' : 'long';
}

/** What is on the ground, and everybody who walks there. */
export function drawPeople(g: Ctx, { scene, t, seconds, calm }: Moment): void {
  const since = (at: number) => (t - at) * seconds;
  const { actors, plant, defuse, round, over } = scene;
  const charge = FLOORS[scene.map].sites[scene.site];
  const blown = round.end === 'detonation' && t >= over;

  if (blown) disc(g, charge, 5.5, g.createRadialGradient(...charge, 0.5, ...charge, 5.5), [0, grey(0, 0.85)], [0.5, grey(0, 0.5)], [1, grey(0, 0)]);

  actors.forEach((actor) => {
    if (actor.dies > t) return;
    const [x, y] = where(actor, t).at;
    const age = since(actor.dies);
    g.globalAlpha = Math.min(1, age * 5) * 0.75;
    for (const [width, stroke] of [[0.62, grey(0, 0.7)], [0.26, SHADES[actor.team]]] as const) {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x - 0.5, y - 0.5);
      g.lineTo(x + 0.5, y + 0.5);
      g.moveTo(x + 0.5, y - 0.5);
      g.lineTo(x - 0.5, y + 0.5);
      g.stroke();
    }
    g.globalAlpha = 1;
  });

  if (plant && t >= plant.at && !blown) {
    const [x, y] = charge;
    g.fillStyle = grey(0.06);
    g.fillRect(x - 0.6, y - 0.42, 1.2, 0.84);
    g.strokeStyle = grey(0.8);
    g.lineWidth = 0.1;
    g.strokeRect(x - 0.6, y - 0.42, 1.2, 0.84);
    if (!(defuse && t >= defuse.at)) {
      // It beeps faster and faster.
      const beat = (since(plant.at) * (1.5 + (3 * (t - plant.at)) / (over - plant.at))) % 1;
      g.fillStyle = beat < 0.5 ? SHADES[round.attackers] : grey(0.25);
      g.fillRect(x - 0.25, y - 0.2, 0.5, 0.4);
      hoop(g, charge, 0.7 + beat * 2.6, 0.16, SHADES[round.attackers], (1 - beat) * 0.8);
    }
  }

  actors.forEach((actor, i) => {
    const age = since(actor.dies);
    if (age > 0.3) return;
    const { at, heading } = where(actor, t);
    const shade = SHADES[actor.team];
    const gun = gunOf(actor.buy, i);
    const kneels = [plant, defuse].some((work) => work?.by === i && t >= work.from && t <= work.at);
    const stride = heading === null ? 0 : Math.sin((at[0] + at[1]) * 2.2);
    const shot = scene.shots.find((one) => one.by === i && since(one.at) >= 0 && since(one.at) < 0.07);
    g.save();
    g.translate(...at);
    if (age > 0) {
      // Down they go.
      g.globalAlpha = 1 - age / 0.3;
      g.rotate(age * 3);
    }
    disc(g, [0.2, 0.35], 1.15, grey(0, 0.38));
    g.rotate(facing(actor, t) + stride * 0.1);
    if (shot && !calm) g.translate(-0.14, 0);
    if (kneels) g.scale(0.88, 0.88);
    figure(g, shade, gun, stride);
    g.restore();
  });
}

/** Somebody from above, facing right. */
function figure(g: Ctx, shade: string, gun: Gun, stride: number): void {
  const long = BARREL[gun];
  g.lineCap = 'round';
  // Feet, while they walk.
  if (stride) for (const side of [1, -1]) oval(g, side * stride * 0.62, side * 0.4, 0.34, 0.2, grey(0.05));
  // A pack on their back, shoulders, and both arms on the gun.
  box(g, -0.86, -0.44, 0.6, 0.88, grey(0.2), grey(0.02));
  oval(g, 0, 0, 0.52, 0.98, grey(0.26), grey(0.02));
  for (const side of [-1, 1]) oval(g, 0, side * 0.74, 0.3, 0.2, shade);
  for (const [width, stroke] of [[0.5, grey(0.02)], [0.3, grey(0.36)]] as const) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(0.1, 0.74);
    g.lineTo(0.72, 0.34);
    g.moveTo(0.1, -0.74);
    g.lineTo(Math.min(long, 1.25) - 0.1, 0.16);
    g.stroke();
  }
  for (const [width, stroke] of [[0.42, grey(0.02)], [0.16, grey(0.62)]] as const) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(0.5, 0.3);
    g.lineTo(long, 0.24);
    g.stroke();
  }
  if (gun === 'scoped') oval(g, 1.05, 0.2, 0.3, 0.16, grey(0.02), grey(0.5));
  // The helmet says whose side they are on.
  oval(g, 0.04, 0, 0.52, 0.5, shade, grey(0.02));
  g.strokeStyle = grey(0, 0.55);
  g.lineWidth = 0.16;
  g.beginPath();
  g.arc(0.04, 0, 0.34, -0.9, 0.9);
  g.stroke();
}

/** What goes on above everybody's head, and should never be missed: whose side they are on, and who shoots. */
export function drawAction(g: Ctx, moment: Moment): void {
  const { scene, t, seconds, calm } = moment;
  const since = (at: number) => (t - at) * seconds;
  const { actors, plant, defuse, round, over } = scene;

  for (const { at, spot } of scene.smoke) {
    const age = since(at);
    const last = 1.1;
    if (age < 0 || age > last) continue;
    const size = Math.min(1, age * 4);
    g.globalAlpha = Math.min(1, (last - age) * 2.5) * 0.8;
    for (let n = 0; n < 7; n++) {
      const a = n * 0.9 + age * 0.3;
      const puff = [spot[0] + Math.cos(a) * (n ? 1.5 : 0) * size, spot[1] + Math.sin(a) * (n ? 1.2 : 0) * size] as const;
      const r = (1.5 + (n % 3) * 0.3) * size + 0.1;
      disc(g, puff, r, g.createRadialGradient(...puff, 0, ...puff, r), [0, grey(0.82, 0.85)], [0.6, grey(0.7, 0.55)], [1, grey(0.6, 0)]);
    }
    g.globalAlpha = 1;
  }

  actors.forEach((actor) => {
    const { at } = where(actor, t);
    const age = since(actor.dies);
    if (age > 0.4) return;
    if (age > 0) {
      hoop(g, at, 1.35 + age * 5, 0.24, SHADES[actor.team], 1 - age / 0.4);
      if (!calm && age < 0.1) disc(g, at, 1.1, grey(1, 0.8));
      return;
    }
    // A ring in three parts, open to the front.
    const a = facing(actor, t);
    for (const [width, stroke] of [[0.46, grey(0, 0.5)], [0.24, SHADES[actor.team]]] as const) {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      g.lineCap = 'butt';
      for (const [from, to] of [[0.75, 1.95], [2.25, 4.03], [4.33, 5.53]] as const) {
        g.beginPath();
        g.arc(...at, 1.35, a + from, a + to);
        g.stroke();
      }
    }
  });

  for (const work of [plant, defuse]) if (work) drawWork(g, moment, work);
  for (const shot of scene.shots) drawShot(g, shot, since(shot.at), BARREL[gunOf(actors[shot.by]!.buy, shot.by)], SHADES[actors[shot.by]!.team]);

  if (round.end === 'detonation' && t >= over) drawBlast(g, FLOORS[scene.map].sites[scene.site], since(over), SHADES[round.attackers], calm);
}

/** The charge goes off: a flash, a ball of fire, bits of the floor, and the smoke that is left. */
function drawBlast(g: Ctx, [x, y]: Spot, age: number, shade: string, calm: boolean): void {
  if (age > 1.8) return;
  const reach = (time: number) => 1 - (1 - Math.min(1, age / time)) ** 3;
  // One direction after another, which fills a circle without looking drawn with compasses.
  const away = (n: number, far: number): Spot => [x + Math.cos(n * 2.4) * far, y + Math.sin(n * 2.4) * far];

  const smoke = Math.max(0, 1 - age / 1.8);
  for (let n = 0; n < 11; n++) {
    const puff = away(n, Math.sqrt(n) * 2.1 * reach(0.6));
    const r = 1 + (2.4 + (n % 3) * 0.8) * reach(0.9);
    disc(g, puff, r, g.createRadialGradient(...puff, 0, ...puff, r), [0, grey(0.12 + 0.5 * smoke, smoke * 0.8)], [0.6, grey(0.1 + 0.36 * smoke, smoke * 0.6)], [1, grey(0.1, 0)]);
  }
  const heat = Math.max(0, 1 - age / 0.34);
  for (let n = 0; n < 9 && heat; n++) {
    g.globalAlpha = heat;
    disc(g, away(n + 3, Math.sqrt(n) * 1.9 * reach(0.25)), (2.6 - n * 0.14) * reach(0.12), n % 2 ? shade : grey(1));
  }
  g.globalAlpha = 1;

  const fall = Math.max(0, 1 - age / 0.7);
  g.lineCap = 'round';
  for (let n = 0; n < 20 && fall; n++) {
    const far = (6 + ((n * 7) % 11)) * reach(0.7);
    g.globalAlpha = Math.min(1, fall * 1.6);
    g.strokeStyle = n % 3 ? grey(0.94) : shade;
    g.lineWidth = 0.2 + (n % 4) * 0.07;
    g.beginPath();
    g.moveTo(...away(n + 0.5, Math.max(0, far - 2.6 * fall)));
    g.lineTo(...away(n + 0.5, far));
    g.stroke();
  }
  g.globalAlpha = 1;
  hoop(g, [x, y], 15 * reach(0.5), 0.5, grey(1), Math.max(0, 1 - age / 0.4) * 0.8);

  if (!calm && age < 0.14) {
    g.fillStyle = grey(1, 0.6 * (1 - age / 0.14));
    g.fillRect(-1, -1, FIELD.width + 2, FIELD.height + 2);
  }
}

/** A bar around whoever plants or defuses. */
function drawWork(g: Ctx, { scene, t }: Moment, { by, from, at }: Work): void {
  if (t < from || t > at) return;
  const actor = scene.actors[by]!;
  const spot = where(actor, t).at;
  hoop(g, spot, 2, 0.5, grey(0, 0.6), 1);
  g.strokeStyle = SHADES[actor.team];
  g.lineWidth = 0.34;
  g.beginPath();
  g.arc(...spot, 2, -Math.PI / 2, -Math.PI / 2 + ((t - from) / (at - from)) * Math.PI * 2);
  g.stroke();
}

/** A short streak from the gun to whatever it hits. */
function drawShot(g: Ctx, { from, to, hit }: Shot, age: number, barrel: number, shade: string): void {
  const flight = 0.1;
  if (age < 0 || age > flight + 0.08) return;
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  const [dx, dy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const at = (far: number) => [from[0] + dx * far, from[1] + dy * far] as const;
  if (age < 0.05) {
    const muzzle = at(barrel + 0.25);
    disc(g, muzzle, 0.75, g.createRadialGradient(...muzzle, 0, ...muzzle, 0.75), [0, grey(1, 1)], [0.3, grey(1, 0.8)], [1, grey(1, 0)]);
  }
  if (age > flight) {
    if (!hit) disc(g, to, 0.26, grey(0.95, 1 - (age - flight) / 0.08));
    return;
  }
  const head = barrel + (length - barrel) * (age / flight);
  const tail = Math.max(barrel, head - 3.4);
  for (const [back, width, alpha] of [[tail, 0.16, 0.45], [Math.max(barrel, head - 1.5), 0.24, 1]] as const) {
    g.globalAlpha = alpha;
    g.strokeStyle = shade;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(...at(back));
    g.lineTo(...at(head));
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** On the wall at the top: the clock, and how many are still standing. Measured in pixels, for the sake of the letters. */
export function drawBoard(g: Ctx, { scene, t, seconds }: Moment, unit: number, smallest: number): void {
  const { actors, over, round, plant } = scene;
  const middle = 32 * unit;
  const high = 2.9 * unit;
  const decided = t >= over;
  const slant = (x: number, w: number, y: number, h: number, lean: number, fill: string) => {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w, y);
    g.lineTo(x + w - lean, y + h);
    g.lineTo(x + lean, y + h);
    g.fill();
  };
  slant(middle - 15.6 * unit, 31.2 * unit, 0, high, 1.2 * unit, grey(0.05, 0.82));
  slant(middle - 4.6 * unit, 9.2 * unit, 0, high, 0.8 * unit, decided && round.winner === 0 ? SHADES[0] : decided ? grey(0.55) : grey(0.05));

  for (const team of [0, 1] as const) {
    const alive = actors.filter((actor) => actor.team === team && actor.dies > t).length;
    for (let n = 0; n < 5; n++) {
      // They go out from the outside.
      const x = team === 0 ? middle - (6.6 + n * 1.75) * unit : middle + (5.4 + n * 1.75) * unit;
      g.fillStyle = n < alive ? SHADES[team] : grey(0.3);
      g.fillRect(x, high * 0.32, 1.25 * unit, high * 0.32);
    }
  }

  g.font = `700 ${Math.max(2.5 * unit, smallest)}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = decided ? grey(0.05) : grey(0.96);
  const fuse = plant && t >= plant.at && !decided;
  const words = decided ? (round.winner === 0 ? 'Won' : 'Lost') : clock(Math.ceil(clockAt(scene, t)));
  g.fillText(words, middle + (fuse ? 0.8 * unit : 0), high * 0.54);
  if (fuse && ((t - plant.at) * seconds * 3) % 1 < 0.6) disc(g, [middle - 2.7 * unit, high * 0.48], 0.55 * unit, SHADES[round.attackers]);
}

// --- Shapes -------------------------------------------------------------------

function disc(g: Ctx, [x, y]: readonly [number, number], r: number, fill: string | CanvasGradient, ...stops: [number, string][]): void {
  if (typeof fill !== 'string') for (const [at, shade] of stops) fill.addColorStop(at, shade);
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
}

function hoop(g: Ctx, [x, y]: readonly [number, number], r: number, width: number, stroke: string, alpha: number): void {
  g.globalAlpha = alpha;
  g.strokeStyle = stroke;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.stroke();
  g.globalAlpha = 1;
}

function oval(g: Ctx, x: number, y: number, rx: number, ry: number, fill: string, edge?: string): void {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, 7);
  paint(g, fill, edge);
}

function box(g: Ctx, x: number, y: number, w: number, h: number, fill: string, edge?: string): void {
  g.beginPath();
  g.rect(x, y, w, h);
  paint(g, fill, edge);
}

function paint(g: Ctx, fill: string, edge?: string): void {
  if (edge) {
    g.strokeStyle = edge;
    g.lineWidth = 0.2;
    g.stroke();
  }
  g.fillStyle = fill;
  g.fill();
}
