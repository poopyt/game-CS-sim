import { FIELD, FLOORS, PIECES, type Floor, type Piece, type PieceId } from '../content/floors.ts';
import type { MapId } from '../content/maps.ts';
import { mixSeed, Rng } from '../engine/index.ts';
import { outline } from '../narration/ground.ts';

/**
 * Paints the maps, from above and in greys: yellow is for our own players.
 *
 * The camera hangs over the middle of the map, so whatever is tall leans
 * outwards. Everything is measured in steps, like the floor plans.
 */
export interface Scenery {
  /** What the players walk on and around. */
  below: HTMLCanvasElement;
  /** What they walk under. */
  above: HTMLCanvasElement;
}

type Ctx = CanvasRenderingContext2D;

/** A shade between black (0) and white (1), a little warm like the rest of the page. */
export function grey(shade: number, alpha = 1): string {
  const v = Math.max(0, Math.min(1, shade));
  return `rgba(${Math.round(v * 255)},${Math.round(v * 252)},${Math.round(v * 238)},${alpha})`;
}

/** How light the ground, the walls and the rooms are, and how dark it gets away from the lamps. */
interface Look {
  ground: number;
  wall: number;
  room: number;
  dark: number;
}

const LOOKS: Record<Floor['ground'], Look> = {
  concrete: { ground: 0.36, wall: 0.62, room: 0.27, dark: 0 },
  cobbles: { ground: 0.42, wall: 0.5, room: 0.46, dark: 0.58 },
  tiles: { ground: 0.36, wall: 0.5, room: 0.36, dark: 0 },
  steel: { ground: 0.29, wall: 0.5, room: 0.38, dark: 0 },
  snow: { ground: 0.58, wall: 0.68, room: 0.3, dark: 0 },
  asphalt: { ground: 0.3, wall: 0.54, room: 0.4, dark: 0 },
};

/** How high things are, in steps. What is not here lies flat. */
const HEIGHT: Partial<Record<PieceId, number>> = {
  wall: 3, brick: 3, roof: 3.4, container: 2.4, column: 3, tank: 2.8, salt: 3.2, cart: 2.2, arcade: 1.9, hedge: 2, hull: 3.6, tram: 2.8, truck: 2.6, cabin: 2.4,
  crate: 1.1, barrel: 1, machine: 1.3, belt: 0.9, pipes: 0.7, rail: 0.8, glass: 2.6, stall: 0.9, plants: 0.8, planter: 0.7, table: 0.7, counter: 0.9,
  bench: 0.5, beam: 1, car: 1.4, trunk: 1, snowdrift: 0.8,
  tarp: 3.2, parasol: 2, bulbs: 3, fronds: 3.4, pine: 3, walkway: 3.4, gantry: 4, jib: 5, cable: 3, tunnel: 0.4, telescope: 4,
};

const LEAN = 0.02;
const MIDDLE = [FIELD.width / 2, FIELD.height / 2] as const;

class Painter {
  readonly g: Ctx;
  /** Pixels per step. */
  readonly unit: number;
  readonly look: Look;
  readonly ground: Floor['ground'];
  /** The same stains and stones every time. */
  readonly rng: Rng;

  constructor(g: Ctx, unit: number, ground: Floor['ground'], seed: number) {
    this.g = g;
    this.unit = unit;
    this.ground = ground;
    this.look = LOOKS[ground];
    this.rng = new Rng(seed);
    g.setTransform(unit, 0, 0, unit, 0, 0);
    g.lineJoin = 'round';
  }

  /** A number between two others. */
  some(from: number, to: number): number {
    return from + this.rng.next() * (to - from);
  }

  box(x: number, y: number, w: number, h: number, fill: string | CanvasGradient, round = 0): void {
    const { g } = this;
    g.fillStyle = fill;
    g.beginPath();
    if (round) g.roundRect(x, y, w, h, round);
    else g.rect(x, y, w, h);
    g.fill();
  }

  frame(x: number, y: number, w: number, h: number, width: number, stroke: string, round = 0): void {
    const { g } = this;
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.beginPath();
    g.roundRect(x, y, w, h, round);
    g.stroke();
  }

  disc(x: number, y: number, r: number, fill: string | CanvasGradient): void {
    const { g } = this;
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x, y, r, r, 0, 0, 7);
    g.fill();
  }

  hoop(x: number, y: number, r: number, width: number, stroke: string): void {
    const { g } = this;
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.beginPath();
    g.ellipse(x, y, r, r, 0, 0, 7);
    g.stroke();
  }

  line(x1: number, y1: number, x2: number, y2: number, width: number, stroke: string): void {
    const { g } = this;
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }

  /** From one shade to another, across or down. */
  fade(x: number, y: number, x2: number, y2: number, ...stops: string[]): CanvasGradient {
    const fade = this.g.createLinearGradient(x, y, x2, y2);
    stops.forEach((stop, i) => fade.addColorStop(i / (stops.length - 1), stop));
    return fade;
  }

  glow(x: number, y: number, r: number, ...stops: string[]): CanvasGradient {
    const glow = this.g.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach((stop, i) => glow.addColorStop(i / (stops.length - 1), stop));
    return glow;
  }

  trace(corners: readonly (readonly [number, number])[]): void {
    const { g } = this;
    g.beginPath();
    for (const [x, y] of corners) g.lineTo(x, y);
    g.closePath();
  }

  /** Draw at a height: closer to the camera is bigger, and further out. */
  raised(height: number, draw: () => void): void {
    const { g } = this;
    const scale = 1 + height * LEAN;
    g.save();
    g.translate(...MIDDLE);
    g.scale(scale, scale);
    g.translate(-MIDDLE[0], -MIDDLE[1]);
    draw();
    g.restore();
  }

  /** The sides of something that stands up, each as light as the sun from the top left makes it. */
  sides(corners: readonly (readonly [number, number])[], height: number, shade: number, alpha = 1): void {
    const scale = 1 + height * LEAN;
    const up = ([x, y]: readonly [number, number]) => [MIDDLE[0] + (x - MIDDLE[0]) * scale, MIDDLE[1] + (y - MIDDLE[1]) * scale] as const;
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % corners.length]!;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const lit = ((b[1] - a[1]) * -0.5 + (a[0] - b[0]) * -0.8) / length;
      this.trace([a, b, up(b), up(a)]);
      this.g.fillStyle = grey(shade * (0.5 + 0.28 * lit), alpha);
      this.g.fill();
    });
  }

  shadow(corners: readonly (readonly [number, number])[], height: number): void {
    const { g, unit } = this;
    g.save();
    g.fillStyle = grey(0, 0.5);
    // Dark where things meet the ground, and a longer shadow away from the sun.
    g.shadowColor = grey(0, 0.8);
    g.shadowBlur = unit * (0.5 + height * 0.25);
    g.shadowOffsetX = unit * height * 0.1;
    g.shadowOffsetY = unit * height * 0.2;
    this.trace(corners);
    g.fill();
    g.restore();
  }

  /** Small random marks all over, to make a surface out of a colour. */
  specks(x: number, y: number, w: number, h: number, each: number, size: number, strength: number): void {
    const { g } = this;
    for (let n = Math.round(w * h * each); n > 0; n--) {
      const r = this.some(size * 0.3, size);
      g.fillStyle = this.rng.chance(0.5) ? grey(1, strength * this.rng.next()) : grey(0, strength * 1.5 * this.rng.next());
      g.fillRect(x + this.rng.next() * w, y + this.rng.next() * h, r, r);
    }
  }

  /** Something soft and uneven: a stain, a drift, a bush. */
  blob(x: number, y: number, rx: number, ry: number, rough: number, fill: string | CanvasGradient): void {
    const { g } = this;
    const n = 14;
    const reach = Array.from({ length: n }, () => 1 - rough * this.rng.next());
    const at = (i: number) => {
      const a = (i / n) * Math.PI * 2;
      return [x + Math.cos(a) * rx * reach[i % n]!, y + Math.sin(a) * ry * reach[i % n]!] as const;
    };
    g.fillStyle = fill;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const [ax, ay] = at(i);
      const [bx, by] = at(i + 1);
      if (i === 0) g.moveTo((ax + bx) / 2, (ay + by) / 2);
      const [cx, cy] = at(i + 2);
      g.quadraticCurveTo(bx, by, (bx + cx) / 2, (by + cy) / 2);
    }
    g.fill();
  }
}

// --- The ground --------------------------------------------------------------

const GROUNDS: Record<Floor['ground'], (p: Painter) => void> = {
  concrete(p) {
    for (let y = 0; y < 30; y += 6) {
      for (let x = (y % 12) / 2 - 3; x < 64; x += 8) p.box(x, y, 8, 6, grey(p.look.ground + p.some(-0.025, 0.025)));
    }
    for (let y = 0; y < 30; y += 6) {
      p.line(0, y, 64, y, 0.08, grey(0, 0.35));
      for (let x = (y % 12) / 2 - 3; x < 64; x += 8) p.line(x, y, x, y + 6, 0.08, grey(0, 0.35));
    }
    // Salt, blown into every corner.
    for (let i = 0; i < 46; i++) p.blob(p.some(0, 64), p.some(0, 30), p.some(0.8, 4), p.some(0.5, 2), 0.5, grey(0.9, p.some(0.02, 0.09)));
    p.specks(0, 0, 64, 30, 3, 0.14, 0.25);
  },
  cobbles(p) {
    p.box(0, 0, 64, 30, grey(0.07));
    for (let y = 0, row = 0; y < 30; y += 0.78, row++) {
      for (let x = row % 2 ? -0.6 : 0; x < 64; x += 1.22) {
        const shade = p.look.ground + p.some(-0.05, 0.05);
        p.box(x + 0.06, y + 0.05, 1.08, 0.66, grey(shade), 0.2);
        p.box(x + 0.2, y + 0.12, 0.6, 0.14, grey(shade + 0.1, 0.6), 0.07);
      }
    }
    for (let i = 0; i < 20; i++) p.blob(p.some(0, 64), p.some(0, 30), p.some(0.8, 3.4), p.some(0.4, 1.2), 0.5, grey(0.02, p.some(0.2, 0.5)));
  },
  tiles(p) {
    for (let y = 0; y < 30; y += 2) {
      for (let x = 0; x < 64; x += 2) p.box(x, y, 2, 2, grey(p.look.ground + ((x + y) % 4 ? -0.035 : 0.02) + p.some(-0.02, 0.02)));
    }
    for (let y = 0; y < 30; y += 2) p.line(0, y, 64, y, 0.07, grey(0, 0.3));
    for (let x = 0; x < 64; x += 2) p.line(x, 0, x, 30, 0.07, grey(0, 0.3));
    for (let i = 0; i < 40; i++) p.blob(p.some(0, 64), p.some(0, 30), p.some(0.4, 2), p.some(0.3, 1.2), 0.5, grey(0.04, p.some(0.05, 0.2)));
    p.specks(0, 0, 64, 30, 1.5, 0.13, 0.2);
  },
  steel(p) {
    p.box(0, 0, 64, 30, grey(p.look.ground));
    for (let y = 0; y < 30; y += 5) {
      for (let x = (y % 10) * 0.9 - 4; x < 64; x += 9) {
        p.box(x, y, 9, 5, grey(p.look.ground + p.some(-0.03, 0.03)));
        p.frame(x + 0.06, y + 0.06, 8.88, 4.88, 0.07, grey(0, 0.45));
        for (const [dx, dy] of [[0.5, 0.5], [8.5, 0.5], [0.5, 4.5], [8.5, 4.5], [4.5, 0.5], [4.5, 4.5]] as const) p.disc(x + dx, y + dy, 0.1, grey(0.5, 0.6));
      }
    }
    for (let i = 0; i < 50; i++) p.blob(p.some(0, 64), p.some(0, 30), p.some(0.5, 3.5), p.some(0.3, 1.6), 0.6, grey(p.rng.chance(0.7) ? 0.05 : 0.6, p.some(0.04, 0.16)));
    p.specks(0, 0, 64, 30, 2.5, 0.14, 0.25);
  },
  snow(p) {
    p.box(0, 0, 64, 30, grey(p.look.ground));
    for (let i = 0; i < 90; i++) p.blob(p.some(0, 64), p.some(0, 30), p.some(1.5, 7), p.some(0.6, 2.4), 0.5, grey(p.rng.chance(0.5) ? 1 : 0.25, p.some(0.03, 0.09)));
    p.specks(0, 0, 64, 30, 2.5, 0.12, 0.4);
  },
  asphalt(p) {
    p.box(0, 0, 64, 30, grey(p.look.ground));
    for (let i = 0; i < 26; i++) p.blob(p.some(0, 64), p.some(0, 30), p.some(1, 5), p.some(0.6, 2.4), 0.5, grey(p.rng.chance(0.6) ? 0.06 : 0.5, p.some(0.04, 0.14)));
    p.specks(0, 0, 64, 30, 7, 0.12, 0.28);
    for (let i = 0; i < 9; i++) {
      let x = p.some(3, 60);
      let y = p.some(4, 27);
      for (let n = 0; n < 5; n++) {
        const [a, b] = [x + p.some(-0.4, 1.4), y + p.some(-0.8, 0.8)];
        p.line(x, y, a, b, 0.07, grey(0, 0.5));
        [x, y] = [a, b];
      }
    }
  },
};

// --- Things --------------------------------------------------------------

/** Draws the top of a piece in the box it fills. What stands up has had its shadow and sides painted already. */
type Art = (p: Painter, x: number, y: number, w: number, h: number) => void;

/** Walls are painted together, so that no seams show where they meet. This is what goes on top. */
const plain: Art = () => {};

const ART: Record<PieceId, Art> = {
  wall: plain,
  brick: plain,
  roof(p, x, y, w, h) {
    const { wall } = p.look;
    p.box(x, y, w, h, grey(wall + 0.1));
    p.box(x + 0.35, y + 0.35, w - 0.7, h - 0.7, p.fade(x, y, x + w, y + h, grey(wall), grey(wall - 0.08)));
    p.frame(x + 0.4, y + 0.4, w - 0.8, h - 0.8, 0.12, grey(0, 0.4));
    for (let at = x + 1.8; at < x + w - 1; at += 1.5) p.line(at, y + 0.5, at, y + h - 0.5, 0.06, grey(0, 0.28));
    // Something for the air conditioning, and a skylight if there is room.
    for (let at = x + p.some(1, 2); at < x + w - 2.4; at += p.some(3.4, 5.4)) {
      const top = y + p.some(0.9, Math.max(1, h - 2.3));
      if (top + 1.5 > y + h || top + 1.5 > FIELD.height) continue;
      p.box(at + 0.12, top + 0.2, 1.7, 1.3, grey(0, 0.5));
      if (p.rng.chance(0.6)) {
        p.box(at, top, 1.6, 1.2, grey(wall + 0.18), 0.1);
        p.disc(at + 0.6, top + 0.6, 0.42, grey(0.08));
        p.hoop(at + 0.6, top + 0.6, 0.24, 0.08, grey(wall + 0.2));
      } else {
        p.box(at, top, 1.7, 1.2, grey(0.75, 0.85));
        p.line(at + 0.85, top, at + 0.85, top + 1.2, 0.1, grey(0.15));
      }
    }
  },
  container(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.42));
    const long = w > h;
    for (let d = 0.3; d < (long ? w : h) - 0.2; d += 0.44) {
      if (long) p.box(x + d, y + 0.2, 0.2, h - 0.4, grey(0.28));
      else p.box(x + 0.2, y + d, w - 0.4, 0.2, grey(0.28));
    }
    p.frame(x + 0.1, y + 0.1, w - 0.2, h - 0.2, 0.2, grey(0.56));
  },
  column(p, x, y, w) {
    p.disc(x + w / 2, y + w / 2, w / 2, grey(p.look.wall + 0.12));
    p.disc(x + w / 2, y + w / 2, w * 0.3, grey(p.look.wall - 0.06));
  },
  tank(p, x, y, w) {
    const r = w / 2;
    const [cx, cy] = [x + r, y + r];
    p.disc(cx, cy, r, p.fade(x, y, x + w, y + w, grey(0.68), grey(0.3)));
    for (let a = 0; a < 12; a++) p.line(cx, cy, cx + Math.cos((a * Math.PI) / 6) * r * 0.94, cy + Math.sin((a * Math.PI) / 6) * r * 0.94, 0.06, grey(0, 0.3));
    p.hoop(cx, cy, r - 0.1, 0.16, grey(0.75, 0.7));
    p.disc(cx, cy, r * 0.34, grey(0.24));
    p.hoop(cx, cy, r * 0.34, 0.12, grey(0.66));
  },
  salt: (p, x, y, w, h) => heap(p, x, y, w, h, HEIGHT.salt!, 0.56),
  cart(p, x, y, w) {
    const r = w / 2;
    const [cx, cy] = [x + r, y + r];
    const { g } = p;
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      g.fillStyle = grey(i % 2 ? 0.86 : 0.3);
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, r, a, a + Math.PI / 6 + 0.01);
      g.fill();
    }
    p.disc(cx, cy, r, p.glow(cx - r * 0.3, cy - r * 0.4, r * 1.5, grey(1, 0.16), grey(0, 0.05), grey(0, 0.5)));
    p.hoop(cx, cy, r - 0.06, 0.12, grey(0.9, 0.6));
    p.disc(cx, cy, 0.28, grey(0.95));
  },
  arcade(p, x, y, w, h) {
    const long = w > h;
    const size = 1.5;
    for (let d = 0; d < (long ? w : h) - 0.5; d += size) {
      const [a, b] = long ? [x + d, y] : [x, y + d];
      const [cw, ch] = long ? [Math.min(size, w - d) - 0.1, h] : [w, Math.min(size, h - d) - 0.1];
      p.box(a, b, cw, ch, grey(0.12), 0.12);
      p.frame(a + 0.05, b + 0.05, cw - 0.1, ch - 0.1, 0.1, grey(0.42), 0.12);
      // The screen, and the light it throws.
      if (long) p.box(a + 0.25, b + ch * 0.45, cw - 0.5, ch * 0.34, p.fade(a, b, a + cw, b + ch, grey(1), grey(0.66)), 0.06);
      else p.box(a + cw * 0.2, b + 0.25, cw * 0.34, ch - 0.5, p.fade(a, b, a + cw, b + ch, grey(1), grey(0.66)), 0.06);
    }
  },
  hedge(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.13), 0.5);
    for (let n = Math.round(w * h * 5); n > 0; n--) p.disc(p.some(x + 0.3, x + w - 0.3), p.some(y + 0.3, y + h - 0.3), p.some(0.16, 0.42), grey(p.some(0.1, 0.36), 0.8));
  },
  hull(p, x, y, w, h) {
    const { g } = p;
    const ship: Piece = ['hull', x, y, w, h];
    p.trace(outline(ship));
    g.fillStyle = p.fade(x, y, x, y + h, grey(0.56), grey(0.4));
    g.fill();
    g.save();
    g.clip();
    for (let at = y + 0.9; at < y + h; at += 0.9) p.line(x, at, x + w, at, 0.05, grey(0, 0.3));
    for (let at = x + 3; at < x + w; at += 3.2) p.line(at, y, at, y + h, 0.05, grey(0, 0.22));
    // Bulwark, hatches, a windlass at the bow.
    p.trace(outline(ship));
    g.strokeStyle = grey(0.8);
    g.lineWidth = 0.7;
    g.stroke();
    g.strokeStyle = grey(0.1, 0.5);
    g.lineWidth = 0.9;
    g.setLineDash([0.12, 0.7]);
    g.stroke();
    g.setLineDash([]);
    for (const [at, size] of [[0.42, 3.6], [0.68, 3.6]] as const) {
      const hx = x + w * at;
      p.box(hx + 0.2, y + h / 2 - size / 2 + 0.3, size, size, grey(0, 0.4), 0.2);
      p.box(hx, y + h / 2 - size / 2, size, size, grey(0.3), 0.2);
      for (let i = 1; i < 4; i++) p.line(hx + (size * i) / 4, y + h / 2 - size / 2 + 0.2, hx + (size * i) / 4, y + h / 2 + size / 2 - 0.2, 0.1, grey(0.46));
      p.frame(hx + 0.1, y + h / 2 - size / 2 + 0.1, size - 0.2, size - 0.2, 0.16, grey(0.62), 0.2);
    }
    p.disc(x + h * 0.62, y + h / 2, 0.95, grey(0.24));
    p.hoop(x + h * 0.62, y + h / 2, 0.9, 0.16, grey(0.7));
    p.line(x + h * 0.62, y + h / 2, x + 1.6, y + h / 2, 0.16, grey(0.75));
    // Where the other half is missing: bare plates, cut off.
    p.box(x + w - 1.1, y, 1.1, h, grey(0.16));
    for (let at = y + 0.5; at < y + h; at += 0.72) p.box(x + w - 1.1, at, 1.1, 0.2, grey(0.6));
    g.restore();
  },
  tram(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.82), 0.9);
    p.box(x + 0.35, y + 0.5, w - 0.7, h - 1, p.fade(x, y, x + w, y, grey(0.5), grey(0.7), grey(0.46)), 0.6);
    for (let at = y + 1.6; at < y + h - 1.6; at += 1.05) p.line(x + 0.5, at, x + w - 0.5, at, 0.06, grey(0, 0.26));
    for (const at of [0.2, 0.72]) {
      p.box(x + w / 2 - 1, y + h * at, 2, 1.7, grey(0.3), 0.15);
      for (let i = 1; i < 5; i++) p.line(x + w / 2 - 0.8, y + h * at + i * 0.34, x + w / 2 + 0.8, y + h * at + i * 0.34, 0.08, grey(0.62));
    }
    // The arm that reaches for the wire.
    const arm = y + h * 0.5;
    p.line(x + 0.9, arm - 1.1, x + w - 0.9, arm + 1.1, 0.14, grey(0.1));
    p.line(x + w - 0.9, arm - 1.1, x + 0.9, arm + 1.1, 0.14, grey(0.1));
    p.line(x + 0.5, arm, x + w - 0.5, arm, 0.24, grey(0.95));
    for (const end of [y + 0.28, y + h - 0.28]) for (const side of [0.7, w - 0.7]) p.disc(x + side, end, 0.2, grey(1));
  },
  truck(p, x, y, w, h) {
    // An open bed full of salt, and the cab in front.
    p.box(x, y + h * 0.3, w, h * 0.7, grey(0.44), 0.15);
    p.box(x + 0.3, y + h * 0.3 + 0.3, w - 0.6, h * 0.7 - 0.6, grey(0.1));
    for (let i = 0; i < 9; i++) p.blob(x + w / 2 + p.some(-0.4, 0.4), y + h * p.some(0.44, 0.86), p.some(0.5, 0.9), p.some(0.5, 1), 0.3, grey(p.some(0.74, 0.97)));
    p.box(x + 0.1, y, w - 0.2, h * 0.27, grey(0.7), 0.4);
    p.box(x + 0.35, y + 0.3, w - 0.7, 0.55, grey(0.08), 0.15);
  },
  cabin(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.7), 0.5);
    p.box(x + 0.3, y + 0.3, w - 0.6, h - 0.6, p.fade(x, y, x, y + h, grey(0.5), grey(0.36)), 0.4);
    p.box(x + w / 2 - 0.5, y + h / 2 - 0.5, 1, 1, grey(0.15), 0.15);
    p.frame(x + w / 2 - 0.5, y + h / 2 - 0.5, 1, 1, 0.12, grey(0.85), 0.15);
  },

  crate(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.52));
    for (let at = y + h / 4; at < y + h - 0.1; at += h / 4) p.line(x, at, x + w, at, 0.05, grey(0, 0.4));
    p.line(x, y, x + w, y + h, 0.22, grey(0.64));
    p.frame(x + 0.12, y + 0.12, w - 0.24, h - 0.24, 0.24, grey(0.68));
    p.frame(x + 0.26, y + 0.26, w - 0.52, h - 0.52, 0.05, grey(0, 0.4));
  },
  barrel(p, x, y, w) {
    const r = w / 2;
    p.disc(x + r, y + r, r, p.fade(x, y, x + w, y + w, grey(0.66), grey(0.34)));
    p.hoop(x + r, y + r, r - 0.14, 0.1, grey(0.08, 0.6));
    p.disc(x + r * 1.3, y + r * 0.8, 0.14, grey(0.1));
  },
  machine(p, x, y, w, h) {
    p.box(x, y, w, h, p.fade(x, y, x, y + h, grey(0.5), grey(0.38)), 0.15);
    p.frame(x + 0.1, y + 0.1, w - 0.2, h - 0.2, 0.14, grey(0.66), 0.15);
    const r = Math.min(w, h) * 0.32;
    const cx = x + r + 0.4;
    const cy = y + h / 2;
    p.disc(cx, cy, r, grey(0.1));
    for (let a = 0; a < 6; a++) p.line(cx, cy, cx + Math.cos(a * 1.047) * r, cy + Math.sin(a * 1.047) * r, 0.14, grey(0.5));
    p.hoop(cx, cy, r, 0.14, grey(0.7));
    for (let at = cx + r + 0.4; at < x + w - 0.3; at += 0.34) p.line(at, y + 0.5, at, y + h - 0.5, 0.14, grey(0.14));
  },
  belt(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.56), 0.2);
    p.box(x + 0.15, y + 0.28, w - 0.3, h - 0.56, grey(0.1));
    for (let at = x + 0.7; at < x + w - 0.3; at += 0.7) p.line(at, y + 0.3, at, y + h - 0.3, 0.06, grey(0.34));
    // Salt on its way to the stacks.
    for (let at = x + 0.8; at < x + w - 0.6; at += p.some(0.5, 1.3)) p.blob(at, y + h / 2 + p.some(-0.16, 0.16), p.some(0.24, 0.5), p.some(0.16, 0.34), 0.4, grey(p.some(0.78, 0.97)));
    for (let at = x + 1.5; at < x + w; at += 5) {
      p.box(at, y - 0.12, 0.5, h + 0.24, grey(0.36));
      p.box(at, y - 0.12, 0.5, 0.2, grey(0.74));
    }
  },
  pipes(p, x, y, w, h) {
    const thick = h / 2;
    for (let i = 0; i < 2; i++) {
      const at = y + i * thick;
      p.box(x, at, w, thick - 0.06, p.fade(x, at, x, at + thick, grey(0.34), grey(0.78), grey(0.46), grey(0.16)));
      for (let d = 1.2; d + i * 0.9 < w - 0.6; d += 3.6) p.box(x + d + i * 0.9, at - 0.05, 0.42, thick + 0.06, p.fade(x, at, x, at + thick, grey(0.5), grey(0.92), grey(0.3)));
    }
    p.hoop(x + w * 0.56, y + thick, 0.5, 0.14, grey(0.86));
    p.line(x + w * 0.56 - 0.5, y + thick, x + w * 0.56 + 0.5, y + thick, 0.12, grey(0.86));
  },
  rail(p, x, y, w, h) {
    p.box(x, y, w, h, grey(p.look.wall + 0.16), 0.1);
    p.box(x + 0.15, y + 0.15, w - 0.3, h - 0.3, grey(p.look.wall - 0.04));
  },
  glass(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.95, 0.3));
    const long = w > h;
    p.box(x, y, long ? w : 0.14, long ? 0.14 : h, grey(0.96, 0.9));
    for (let d = 0; d <= (long ? w : h); d += 1.9) p.box(long ? x + d - 0.14 : x - 0.1, long ? y - 0.1 : y + d - 0.14, long ? 0.28 : w + 0.2, long ? h + 0.2 : 0.28, grey(0.8));
  },
  pond(p, x, y, w, h) {
    const { g } = p;
    if (p.ground === 'concrete') {
      // Brine, with a crust along the edge where it dries first.
      p.box(x, y, w, h, grey(0.2), 0.3);
      p.box(x + 0.3, y + 0.45, w - 0.5, h - 0.65, grey(0.9), 0.5);
      p.box(x + 0.65, y + 0.85, w - 1.25, h - 1.45, p.fade(x, y, x + w, y + h, grey(0.74), grey(0.56), grey(0.68)), 0.6);
      g.save();
      g.beginPath();
      g.rect(x + 0.65, y + 0.85, w - 1.25, h - 1.45);
      g.clip();
      for (let i = 0; i < 14; i++) p.blob(p.some(x, x + w), p.some(y, y + h), p.some(0.5, 2), p.some(0.15, 0.5), 0.4, grey(0.98, p.some(0.1, 0.35)));
      for (let i = 0; i < 7; i++) p.hoop(p.some(x, x + w), p.some(y, y + h), p.some(0.3, 1), 0.06, grey(0.3, 0.25));
      g.restore();
    } else {
      // Still water under glass.
      p.box(x, y, w, h, grey(0.62), 0.7);
      p.box(x + 0.35, y + 0.35, w - 0.7, h - 0.7, p.fade(x, y, x + w, y + h, grey(0.1), grey(0.2), grey(0.08)), 0.6);
      g.save();
      g.beginPath();
      g.rect(x + 0.4, y + 0.4, w - 0.8, h - 0.8);
      g.clip();
      for (let i = 0; i < 9; i++) p.line(x + i * 2 - 1, y + h, x + i * 2 + 2.4, y, p.some(0.1, 0.7), grey(0.9, 0.05));
      for (let i = 0; i < 12; i++) {
        const [cx, cy, r] = [p.some(x + 0.8, x + w - 0.8), p.some(y + 0.8, y + h - 0.8), p.some(0.3, 0.62)];
        const a = p.some(0, 6);
        g.fillStyle = grey(p.some(0.34, 0.5));
        g.beginPath();
        g.moveTo(cx, cy);
        g.arc(cx, cy, r, a, a + 5.6);
        g.fill();
        if (p.rng.chance(0.3)) p.disc(cx, cy, 0.16, grey(0.95));
      }
      g.restore();
    }
  },
  stall(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.84), 0.1);
    const long = w > h;
    const size = long ? w : h;
    // Fish on ice, and a striped awning along one side.
    for (let n = Math.round(size * 2.2); n > 0; n--) {
      const [fx, fy] = long ? [p.some(x + 0.4, x + w - 0.5), p.some(y + 0.35, y + h - 0.9)] : [p.some(x + 0.3, x + w - 0.9), p.some(y + 0.4, y + h - 0.4)];
      p.line(fx, fy, fx + 0.5, fy + p.some(-0.16, 0.16), 0.17, grey(p.some(0.2, 0.5)));
    }
    for (let d = 0; d < size - 0.1; d += 0.5) {
      const shade = grey(Math.round(d * 2) % 2 ? 0.92 : 0.26);
      if (long) p.box(x + d, y + h - 0.7, 0.5, 0.7, shade);
      else p.box(x + w - 0.7, y + d, 0.7, 0.5, shade);
    }
  },
  plants(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.56), 0.1);
    p.box(x + 0.14, y + 0.14, w - 0.28, h - 0.28, grey(0.2));
    for (let px = x + 0.5; px < x + w - 0.2; px += 0.62) {
      for (const py of [y + h * 0.32, y + h * 0.72]) {
        for (let a = 0; a < 5; a++) p.line(px, py, px + Math.cos(a * 1.26 + px) * 0.36, py + Math.sin(a * 1.26 + px) * 0.36, 0.13, grey(0.42));
        p.disc(px, py, 0.17, grey(0.97));
      }
    }
  },
  planter(p, x, y, w) {
    const r = w / 2;
    p.disc(x + r, y + r, r, grey(0.66));
    p.disc(x + r, y + r, r - 0.3, grey(0.12));
    p.disc(x + r, y + r, 0.34, grey(0.44));
  },
  table(p, x, y, w) {
    const r = w / 2;
    if (p.ground === 'snow') {
      // A lens on its stand.
      p.disc(x + r, y + r, r, grey(0.32));
      p.disc(x + r, y + r, r - 0.2, p.glow(x + r * 0.7, y + r * 0.6, r * 1.3, grey(1), grey(0.7), grey(0.36)));
      p.hoop(x + r, y + r, r - 0.5, 0.06, grey(1, 0.6));
      return;
    }
    for (let a = 0.5; a < 6; a += 1.57) p.box(x + r + Math.cos(a) * r * 0.86 - 0.24, y + r + Math.sin(a) * r * 0.86 - 0.24, 0.48, 0.48, grey(0.3), 0.1);
    p.disc(x + r, y + r, r * 0.66, grey(0.78));
    p.disc(x + r - 0.16, y + r - 0.1, 0.16, grey(0.98));
    p.disc(x + r + 0.2, y + r + 0.16, 0.13, grey(0.3));
  },
  counter(p, x, y, w, h) {
    p.box(x, y, w, h, p.fade(x, y, x + w, y + h, grey(0.6), grey(0.46)), 0.1);
    p.frame(x + 0.08, y + 0.08, w - 0.16, h - 0.16, 0.1, grey(0.76), 0.1);
    const long = w > h;
    for (let d = 0.7; d < (long ? w : h) - 0.5; d += p.some(0.9, 1.5)) {
      const [cx, cy] = long ? [x + d, y + h / 2] : [x + w / 2, y + d];
      if (p.rng.chance(0.5)) p.box(cx - 0.26, cy - 0.2, 0.52, 0.4, grey(0.16), 0.05);
      else p.disc(cx, cy, 0.2, grey(0.9));
    }
  },
  bench(p, x, y, w, h) {
    const long = w > h;
    for (let i = 0; i < 3; i++) {
      if (long) p.box(x, y + (h / 3) * i, w, h / 3 - 0.08, grey(0.6));
      else p.box(x + (w / 3) * i, y, w / 3 - 0.08, h, grey(0.6));
    }
  },
  beam(p, x, y, w, h) {
    for (let at = x + 0.5; at < x + w - 0.5; at += 1.5) p.box(at, y - 0.35, 0.7, h + 0.7, grey(0.3));
    p.box(x, y + 0.2, w, h - 0.4, p.fade(x, y, x, y + h, grey(0.84), grey(0.5)));
    p.line(x, y + h / 2, x + w, y + h / 2, 0.12, grey(0.14, 0.7));
  },
  car(p, x, y, w, h) {
    for (const wheel of [0.16, 0.7]) p.box(x - 0.08, y + h * wheel, w + 0.16, 0.8, grey(0.04), 0.1);
    p.box(x, y, w, h, p.fade(x, y, x + w, y, grey(0.66), grey(0.78), grey(0.5)), 0.7);
    p.box(x + 0.24, y + h * 0.26, w - 0.48, h * 0.56, grey(0.08), 0.5);
    p.box(x + 0.36, y + h * 0.37, w - 0.72, h * 0.34, p.fade(x, y, x + w, y, grey(0.62), grey(0.74), grey(0.5)), 0.3);
    for (const side of [x + 0.5, x + w - 0.5]) p.disc(side, y + 0.2, 0.2, grey(1));
  },
  trunk(p, x, y, w) {
    p.disc(x + w / 2, y + w / 2, w / 2, grey(0.2));
  },
  snowdrift: (p, x, y, w, h) => heap(p, x, y, w, h, HEIGHT.snowdrift!, 0.7),

  slab(p, x, y, w, h) {
    const shade = p.ground === 'snow' ? 0.42 : p.look.ground + 0.1;
    p.box(x, y, w, h, grey(shade));
    for (let at = x + 2.4; at < x + w; at += 2.4) p.line(at, y, at, y + h, 0.06, grey(0, 0.3));
    for (let at = y + 2.4; at < y + h; at += 2.4) p.line(x, at, x + w, at, 0.06, grey(0, 0.3));
    p.specks(x, y, w, h, 4, 0.12, 0.2);
    p.frame(x + 0.1, y + 0.1, w - 0.2, h - 0.2, 0.2, grey(0.75, 0.55));
  },
  indoors(p, x, y, w, h) {
    const { room } = p.look;
    p.box(x, y, w, h, grey(room));
    const size = 1.1;
    for (let j = 0; j * size < h; j++) {
      for (let i = j % 2; i * size < w; i += 2) p.box(x + i * size, y + j * size, Math.min(size, w - i * size), Math.min(size, h - j * size), grey(room + 0.055));
    }
    p.specks(x, y, w, h, 2, 0.12, 0.18);
  },
  deck(p, x, y, w) {
    const r = w / 2;
    p.disc(x + r, y + r, r, grey(p.look.room));
    for (let i = 1; i < 5; i++) p.hoop(x + r, y + r, (r * i) / 5 + 0.4, 0.08, grey(0.6, 0.45));
    for (let a = 0; a < 24; a++) p.line(x + r + Math.cos(a * 0.2618) * 2.4, y + r + Math.sin(a * 0.2618) * 2.4, x + r + Math.cos(a * 0.2618) * r, y + r + Math.sin(a * 0.2618) * r, 0.05, grey(0, 0.35));
  },
  basin(p, x, y, w, h) {
    const { g } = p;
    p.box(x, y, w, h, grey(p.look.ground * 0.66));
    p.specks(x, y, w, h, 2, 0.14, 0.2);
    // Steps down from the edge, darker under the one that is in the shade.
    p.box(x, y, w, 1.1, p.fade(x, y, x, y + 1.1, grey(0, 0.75), grey(0, 0)));
    p.box(x, y, 0.9, h, p.fade(x, y, x + 0.9, y, grey(0, 0.6), grey(0, 0)));
    p.frame(x, y, w, h, 0.28, grey(0.58));
    g.setLineDash([0.9, 0.9]);
    p.line(x + 1, y + h - 1, x + w - 1, y + h - 1, 0.12, grey(0.9, 0.3));
    g.setLineDash([]);
  },
  grating(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.1));
    for (let at = x + 0.4; at < x + w; at += 0.5) p.line(at, y, at, y + h, 0.14, grey(0.44));
    for (let at = y + 0.95; at < y + h; at += 0.95) p.line(x, at, x + w, at, 0.1, grey(0.5));
    p.frame(x + 0.1, y + 0.1, w - 0.2, h - 0.2, 0.26, grey(0.68));
  },
  planks(p, x, y, w, h) {
    for (let at = x; at < x + w - 0.05; at += 0.72) p.box(at, y, Math.min(0.66, x + w - at), h, grey(p.some(0.44, 0.56)));
    for (const edge of [y + 0.18, y + h - 0.18]) p.line(x, edge, x + w, edge, 0.24, grey(0.76));
  },
  stairs(p, x, y, w, h) {
    const n = Math.round(w / 0.4);
    for (let i = 0; i < n; i++) p.box(x + (w * i) / n, y, w / n + 0.02, h, grey(0.2 + (i % 2) * 0.16 + (i / n) * 0.1));
    p.frame(x, y, w, h, 0.14, grey(0.66));
  },
  spiral(p, x, y, w) {
    const { g } = p;
    const r = w / 2;
    const [cx, cy] = [x + r, y + r];
    const n = 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - 2.2;
      g.fillStyle = grey(0.2 + (i / n) * 0.5);
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, r, a, a + (Math.PI * 2) / n + 0.01);
      g.fill();
      p.line(cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.1, grey(0, 0.55));
    }
    p.hoop(cx, cy, r, 0.3, grey(0.85));
  },
  tracks(p, x, y, w, h) {
    if (w > h) {
      // The cranes run on these. They are let into the quay, so there is nothing to trip over.
      for (const at of [y + 0.6, y + h - 0.6]) {
        p.box(x, at - 0.26, w, 0.52, grey(0.08));
        p.box(x, at - 0.1, w, 0.2, grey(0.7));
      }
      return;
    }
    for (let at = y; at < y + h; at += 1.3) p.box(x, at, w, 0.62, grey(0.15));
    for (const side of [x + 1, x + w - 1]) {
      p.box(side - 0.26, y, 0.52, h, grey(0.08));
      p.box(side - 0.13, y, 0.26, h, grey(0.85));
    }
  },
  ribs(p, x, y, w, h) {
    const { g } = p;
    // The half that is still to be built: frames where the sides will be, and its outline in chalk.
    for (let at = x + 1.2; at < x + w; at += 2.5) {
      for (const [from, to] of [[y, y + 1.9], [y + h - 1.9, y + h]] as const) {
        p.box(at + 0.14, from + 0.14, 0.5, to - from, grey(0, 0.4));
        p.box(at, from, 0.5, to - from, grey(0.66));
      }
    }
    g.setLineDash([0.7, 0.6]);
    p.frame(x, y, w, h, 0.14, grey(0.9, 0.5), 1.4);
    g.setLineDash([]);
  },
  plate(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.27), 0.3);
    p.frame(x + 0.1, y + 0.1, w - 0.2, h - 0.2, 0.12, grey(0.44), 0.25);
    for (const [dx, dy] of [[0.5, 0.5], [w - 0.5, 0.5], [0.5, h - 0.5], [w - 0.5, h - 0.5]] as const) p.disc(x + dx, y + dy, 0.13, grey(0.6));
  },
  lane(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.8, 0.13));
  },
  line(p, x, y, w, h) {
    // Paint that thousands of boots have walked over.
    p.box(x, y, w, h, grey(0.92, 0.5));
    const long = Math.max(w, h);
    for (let n = Math.round(long * 1.4); n > 0; n--) {
      const d = p.some(0, long);
      p.box(w > h ? x + d : x - 0.05, w > h ? y - 0.05 : y + d, w > h ? p.some(0.1, 0.5) : w + 0.1, w > h ? h + 0.1 : p.some(0.1, 0.5), grey(p.look.ground, p.some(0.3, 0.9)));
    }
  },
  zebra(p, x, y, w, h) {
    for (let at = y + 0.2; at < y + h - 0.3; at += 1.05) p.box(x, at, w, 0.58, grey(0.9, 0.55));
    p.specks(x, y, w, h, 9, 0.2, 0.3);
  },
  drain(p, x, y, w, h) {
    p.box(x, y, w, h, grey(0.06));
    const long = w > h;
    for (let d = 0.1; d < (long ? w : h); d += 0.36) p.box(long ? x + d : x, long ? y : y + d, long ? 0.18 : w, long ? h : 0.18, grey(0.46));
    p.frame(x, y, w, h, 0.1, grey(0.56));
  },
  blanket(p, x, y, w, h) {
    p.box(x + 0.1, y + 0.12, w, h, grey(0, 0.5));
    p.box(x, y, w, h, grey(0.56));
    p.frame(x + 0.18, y + 0.18, w - 0.36, h - 0.36, 0.1, grey(0.84));
    for (let i = 0; i < 9; i++) p.disc(p.some(x + 0.4, x + w - 0.4), p.some(y + 0.4, y + h - 0.4), p.some(0.1, 0.22), grey(p.rng.chance(0.5) ? 0.95 : 0.14));
  },
  trail(p, x, y, w, h) {
    // Trodden snow, and the boots that did it.
    for (let d = 0; d < w; d += 1.1) p.blob(x + d, y + h / 2 + p.some(-0.3, 0.3), 1.5, h * p.some(0.3, 0.46), 0.3, grey(0.42, 0.2));
    for (let d = 0; d < w; d += 0.5) p.box(x + d, y + h * p.some(0.25, 0.75), 0.3, 0.16, grey(0.2, 0.4), 0.08);
  },
  spill(p, x, y, w, h) {
    for (let i = 0; i < 7; i++) p.blob(x + w / 2 + p.some(-0.4, 0.4), y + h / 2 + p.some(-0.4, 0.4), (w / 2) * p.some(0.6, 1), (h / 2) * p.some(0.6, 1), 0.4, grey(0.94, 0.13));
  },
  light: plain,

  tarp(p, x, y, w, h) {
    for (let d = 0; d < w - 0.05; d += 0.68) {
      const sag = Math.sin((d / w) * Math.PI) * 0.16;
      p.box(x + d, y + sag, Math.min(0.69, w - d), h - sag * 2, grey(Math.round(d / 0.68) % 2 ? 0.74 : 0.24, 0.82));
    }
    p.box(x, y, w, h, p.fade(x, y, x, y + h, grey(1, 0.14), grey(0, 0), grey(0, 0.3)));
    for (const [cx, cy, ox, oy] of [[x, y, -0.5, -0.5], [x + w, y, 0.5, -0.5], [x, y + h, -0.5, 0.5], [x + w, y + h, 0.5, 0.5]] as const) p.line(cx, cy, cx + ox, cy + oy, 0.08, grey(0.8));
  },
  parasol(p, x, y, w) {
    const r = w / 2;
    const { g } = p;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + 0.3;
      g.fillStyle = grey(i % 2 ? 0.88 : 0.42, 0.9);
      g.beginPath();
      g.moveTo(x + r, y + r);
      g.lineTo(x + r + Math.cos(a) * r, y + r + Math.sin(a) * r);
      g.lineTo(x + r + Math.cos(a + 0.785) * r, y + r + Math.sin(a + 0.785) * r);
      g.fill();
    }
    p.disc(x + r, y + r, 0.2, grey(1));
  },
  bulbs(p, x, y, w, h) {
    const { g } = p;
    g.strokeStyle = grey(0.06, 0.8);
    g.lineWidth = 0.1;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + w / 2, y + h * 3, x + w, y);
    g.stroke();
    for (let d = 0.06; d < 1; d += 1.5 / w) {
      const [bx, by] = [x + w * d, y + h * 6 * d * (1 - d)];
      p.disc(bx, by, 0.9, p.glow(bx, by, 0.9, grey(1, 0.5), grey(1, 0)));
      p.disc(bx, by, 0.2, grey(1));
    }
  },
  fronds(p, x, y, w) {
    const r = w / 2;
    const [cx, cy] = [x + r, y + r];
    const { g } = p;
    // Long leaves below, shorter and lighter ones on top.
    for (const [n, reach, shade] of [[8, 1, 0.24], [7, 0.72, 0.38]] as const) {
      for (let i = 0; i < n; i++) {
        const length = r * reach * p.some(0.88, 1);
        const half = r * 0.4 * reach;
        g.save();
        g.translate(cx, cy);
        g.rotate(((i + reach * 2) / n) * Math.PI * 2 + p.some(-0.14, 0.14));
        g.fillStyle = grey(shade + p.some(-0.03, 0.05));
        g.strokeStyle = grey(0.03, 0.8);
        g.lineWidth = 0.1;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(length * 0.5, -half, length, 0);
        g.quadraticCurveTo(length * 0.5, half, 0, 0);
        g.fill();
        g.stroke();
        // Slits from the edge towards the middle.
        for (let d = 0.2; d < 0.9; d += 0.13) {
          for (const side of [-1, 1]) p.line(length * d, side * half * 0.1, length * (d + 0.1), side * half * 0.52 * Math.sin((d + 0.1) * Math.PI), 0.09, grey(0.03, 0.75));
        }
        p.line(length * 0.1, 0, length * 0.94, 0, 0.1, grey(shade + 0.3, 0.9));
        g.restore();
      }
    }
    p.disc(cx, cy, 0.3, grey(0.62));
  },
  pine(p, x, y, w) {
    const r = w / 2;
    const { g } = p;
    // Tier on tier, each with snow on it.
    for (const [size, shade] of [[1, 0.16], [0.76, 0.22], [0.52, 0.3], [0.28, 0.4]] as const) {
      const n = 9;
      for (const [grow, fill] of [[1, grey(shade, 0.92)], [0.72, grey(0.86, 0.5)]] as const) {
        g.fillStyle = fill;
        g.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const a = (i * Math.PI) / n + size * 2;
          const out = r * size * grow * (i % 2 ? 0.72 : 1);
          g.lineTo(x + r + Math.cos(a) * out, y + r + Math.sin(a) * out);
        }
        g.fill();
      }
    }
    p.disc(x + r, y + r, 0.3, grey(1));
  },
  walkway(p, x, y, w, h) {
    for (let at = y; at < y + h - 0.05; at += 0.6) p.box(x, at, w, 0.54, grey(0.52, 0.85));
    for (const side of [x + 0.14, x + w - 0.14]) p.line(side, y, side, y + h, 0.24, grey(0.9));
  },
  gantry(p, x, y, w, h) {
    for (const [a, b, c, d] of [[x, y, w, 0.7], [x, y + h - 0.7, w, 0.7], [x, y, 0.7, h], [x + w - 0.7, y, 0.7, h]] as const) p.box(a, b, c, d, grey(0.6, 0.95));
    p.box(x + w / 2 - 1.6, y + h / 2 - 1.5, 3.2, 3, grey(0.34, 0.95), 0.3);
    p.frame(x + w / 2 - 1.5, y + h / 2 - 1.4, 3, 2.8, 0.2, grey(0.76), 0.3);
    p.line(x + 0.5, y + 0.5, x + w / 2 - 1.5, y + h / 2 - 1.4, 0.2, grey(0.6, 0.9));
    p.line(x + w - 0.5, y + h - 0.5, x + w / 2 + 1.5, y + h / 2 + 1.4, 0.2, grey(0.6, 0.9));
  },
  jib(p, x, y, w, h) {
    for (let at = x + 1; at < x + w - 1; at += 1.2) {
      p.line(at, y + 0.2, at + 0.6, y + h - 0.2, 0.14, grey(0.5, 0.8));
      p.line(at + 0.6, y + h - 0.2, at + 1.2, y + 0.2, 0.14, grey(0.5, 0.8));
    }
    for (const side of [y + 0.16, y + h - 0.16]) p.line(x, side, x + w, side, 0.24, grey(0.66, 0.9));
    p.box(x + w * 0.68, y - 0.25, 1.7, h + 0.5, grey(0.2), 0.15);
    p.frame(x + w * 0.68, y - 0.25, 1.7, h + 0.5, 0.14, grey(0.85), 0.15);
  },
  cable(p, x, y, w, h) {
    for (const side of [y, y + h]) p.line(x, side, x + w, side, 0.13, grey(0.05, 0.9));
  },
  tunnel(p, x, y, w, h) {
    p.box(x, y, w, h, grey(p.look.ground + 0.02, 0.72));
    for (const side of [x + 1.8, x + w - 1.8]) p.box(side - 0.13, y, 0.26, h, grey(0.82, 0.9));
    for (const side of [x, x + w - 0.5]) p.box(side, y, 0.5, h, grey(0.56, 0.95));
  },
  telescope(p, x, y, w, h) {
    const cx = x + w / 2;
    p.box(cx - 1.25, y, 2.5, h, p.fade(cx - 1.25, y, cx + 1.25, y, grey(0.36), grey(0.94), grey(0.62), grey(0.24)), 0.5);
    for (const at of [0.3, h * 0.42, h * 0.62, h - 1]) p.box(cx - 1.4, y + at, 2.8, 0.5, p.fade(cx - 1.4, y, cx + 1.4, y, grey(0.2), grey(0.7), grey(0.16)), 0.1);
  },
};

/** A cone of something loose: lightest at the peak, in the shade on the side away from the sun. */
function heap(p: Painter, x: number, y: number, w: number, h: number, height: number, shade: number): void {
  const [cx, cy, rx, ry] = [x + w / 2, y + h / 2, w / 2, h / 2];
  const { g } = p;
  // Painted in place of its sides, so this starts on the ground.
  const layers = 12;
  for (let i = 0; i < layers; i++) {
    const s = 1 - i / layers;
    g.save();
    g.translate(...MIDDLE);
    g.scale((1 + (1 - s) * height * LEAN) / (1 + height * LEAN), (1 + (1 - s) * height * LEAN) / (1 + height * LEAN));
    g.translate(-MIDDLE[0], -MIDDLE[1]);
    const light = p.fade(cx - rx * s, cy - ry * s, cx + rx * s, cy + ry * s, grey(shade + 0.34 - s * 0.06), grey(shade + 0.1), grey(shade - 0.24));
    p.blob(cx, cy, rx * s, ry * s, 0.09, light);
    g.restore();
  }
  p.disc(cx, cy, rx * 0.1, grey(1, 0.7));
}

// --- Putting it together ------------------------------------------------------

/**
 * The map for a picture of this many pixels. It can go over an old one, because
 * there is another map every match and phones are slow to give memory back.
 */
export function paintMap(map: MapId, width: number, height: number, old?: Scenery): Scenery {
  const floor: Floor = FLOORS[map];
  const unit = width / FIELD.width;
  const seed = mixSeed(5, map.length, map.charCodeAt(0));
  const layer = (canvas = document.createElement('canvas')): [HTMLCanvasElement, Painter] => {
    canvas.width = width;
    canvas.height = height;
    return [canvas, new Painter(canvas.getContext('2d')!, unit, floor.ground, seed)];
  };
  const [below, p] = layer(old?.below);
  const [above, q] = layer(old?.above);
  const pieces = (is: 'tall' | 'low' | 'flat' | 'above') => floor.pieces.filter(([what]) => PIECES[what].is === is);

  GROUNDS[floor.ground](p);
  for (const piece of pieces('flat')) draw(p, piece);
  for (const site of ['A', 'B'] as const) paintSite(p, site, ...floor.sites[site]);

  // Things further out first: whatever leans outwards then covers what is behind it.
  const fromOutside = (list: Piece[]) => [...list].sort((a, b) => reach(b) - reach(a));
  const low = fromOutside(pieces('low'));
  const tall = fromOutside(pieces('tall'));
  for (const piece of [...low, ...tall]) if (piece[0] !== 'pond') p.shadow(outline(piece, 24), HEIGHT[piece[0]] ?? 0);
  for (const piece of low) draw(p, piece);
  paintWalls(p, tall.filter(([what]) => ART[what] === plain));
  for (const piece of tall) if (ART[piece[0]] !== plain) draw(p, piece);
  paintLight(p, floor, width, height);

  for (const piece of pieces('above')) {
    const { g } = q;
    g.save();
    // Their shadow falls a long way below, on the players too.
    g.shadowColor = grey(0, 0.5);
    g.shadowBlur = unit * 0.9;
    g.shadowOffsetY = unit * 0.7;
    draw(q, piece);
    g.restore();
  }
  return { below, above };
}

const reach = ([, x, y, w, h]: Piece) => Math.hypot(x + w / 2 - MIDDLE[0], y + h / 2 - MIDDLE[1]);

function draw(p: Painter, piece: Piece): void {
  const [what, x, y, w, h, turn = 0] = piece;
  const height = HEIGHT[what] ?? 0;
  const { g } = p;
  const loose = what === 'salt' || what === 'snowdrift';
  if (what === 'glass') p.sides(outline(piece), height, 1.3, 0.34);
  else if (height && !loose && PIECES[what].is !== 'above') p.sides(outline(piece, 24), height, 0.66);
  p.raised(height, () => {
    g.translate(x + w / 2, y + h / 2);
    g.rotate((turn * Math.PI) / 180);
    g.translate(-x - w / 2, -y - h / 2);
    ART[what](p, x, y, w, h);
  });
}

function paintWalls(p: Painter, walls: Piece[]): void {
  const { g } = p;
  const { wall } = p.look;
  const shade = ([what]: Piece) => (what === 'brick' ? wall - 0.1 : wall);
  for (const piece of walls) p.sides(outline(piece), HEIGHT.wall!, wall * 1.05);
  p.raised(HEIGHT.wall!, () => {
    // Rims first and fillings on top, so that only the rims around the whole are left.
    g.strokeStyle = grey(wall + 0.22);
    g.lineWidth = 0.44;
    for (const piece of walls) {
      p.trace(outline(piece));
      g.stroke();
    }
    for (const piece of walls) {
      p.trace(outline(piece));
      g.fillStyle = grey(shade(piece));
      g.fill();
    }
    for (const piece of walls) {
      const [what, x, y, w, h, turn] = piece;
      if (turn) continue;
      p.specks(Math.max(0, x), Math.max(0, y), Math.min(w, 64), Math.min(h, 30), 3, 0.14, 0.2);
      if (what !== 'brick') continue;
      for (let at = y + 0.36; at < y + h; at += 0.36) p.line(x, at, x + w, at, 0.05, grey(0, 0.35));
    }
  });
}

/** A letter on the floor, in paint that has seen better days. */
function paintSite(p: Painter, letter: string, x: number, y: number): void {
  const { g, unit } = p;
  g.save();
  g.globalAlpha = p.ground === 'snow' ? 0.85 : 0.7;
  p.hoop(x, y, 1.9, 0.34, grey(0.97));
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = grey(0.97);
  g.font = `700 ${unit * 2.9}px 'Barlow Condensed', 'Arial Narrow', sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(letter, x * unit, (y + 1.02) * unit);
  g.restore();
}

/** Lamps make pools of light, and the corners of the picture go dark. */
function paintLight(p: Painter, floor: Floor, width: number, height: number): void {
  const { g, look, unit } = p;
  const night = document.createElement('canvas');
  night.width = width;
  night.height = height;
  const n = night.getContext('2d')!;
  n.setTransform(unit, 0, 0, unit, 0, 0);
  n.fillStyle = grey(0, look.dark);
  n.fillRect(0, 0, FIELD.width, FIELD.height);
  n.globalCompositeOperation = 'destination-out';
  for (const [what, x, y, w, h] of floor.pieces) {
    if (what !== 'light') continue;
    const pool = n.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w / 2);
    pool.addColorStop(0, grey(0, 1));
    pool.addColorStop(0.45, grey(0, 0.75));
    pool.addColorStop(1, grey(0, 0));
    n.fillStyle = pool;
    n.fillRect(x, y, w, h);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(night, 0, 0);
  const edge = g.createRadialGradient(width / 2, height / 2, height * 0.5, width / 2, height / 2, width * 0.62);
  edge.addColorStop(0, grey(0, 0));
  edge.addColorStop(1, grey(0, 0.42));
  g.fillStyle = edge;
  g.fillRect(0, 0, width, height);
  g.setTransform(unit, 0, 0, unit, 0, 0);
}
