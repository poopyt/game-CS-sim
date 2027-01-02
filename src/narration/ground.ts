import { FIELD, FLOORS, PIECES, type Piece, type PieceDef, type Spot } from '../content/floors.ts';
import type { MapId } from '../content/maps.ts';

/** What the lie of the land means for the people on it: where they can walk, and what they can see. */
export interface Ground {
  /** Everywhere somebody can stand, one step apart. */
  places: readonly Place[];
  /** Those within so many steps of a spot that pass the test. */
  near(spot: Spot, radius: number, test: (at: Spot) => boolean): Place[];
  /** The one closest to a spot. */
  nearest(spot: Spot): Spot;
  /** Is there a straight line for a bullet? Low things do not stop one, and neither does glass. */
  sees(a: Spot, b: Spot): boolean;
  /** The shortest way on foot, as the corners to take, with both ends. */
  path(a: Spot, b: Spot): Spot[];
  /** How many steps it is from one place to any other, give or take one. Quicker than finding the way to each of them. */
  far(from: Spot): (to: Spot) => number;
}

export interface Place {
  at: Spot;
  /** Next to something to hide behind. */
  cover: boolean;
}

/** Room a player needs, from the middle outwards. */
export const GIRTH = 1;

/** The corners of a piece, clockwise. Never hollow, which keeps the sums below short. A circle has as many as it is given. */
export function outline([what, x, y, width, height, turn = 0]: Piece, circle = 8): Spot[] {
  const { shape }: PieceDef = PIECES[what];
  const right = x + width;
  const bottom = y + height;
  let corners: Spot[] = [
    [x, y],
    [right, y],
    [right, bottom],
    [x, bottom],
  ];
  if (shape === 'round') {
    corners = Array.from({ length: circle }, (_, i) => {
      const a = ((i + 0.5) * 2 * Math.PI) / circle;
      const out = 0.5 / Math.cos(Math.PI / circle);
      return [x + width * (0.5 + Math.cos(a) * out), y + height * (0.5 + Math.sin(a) * out)];
    });
  } else if (shape === 'bow') {
    const nose = x + height * 0.75;
    corners = [[x, y + height / 2], [nose, y], [right, y], [right, bottom], [nose, bottom]];
  }
  if (!turn) return corners;
  const a = (turn * Math.PI) / 180;
  const cx = x + width / 2;
  const cy = y + height / 2;
  return corners.map(([px, py]) => [
    cx + (px - cx) * Math.cos(a) - (py - cy) * Math.sin(a),
    cy + (px - cx) * Math.sin(a) + (py - cy) * Math.cos(a),
  ]);
}

/** Something solid. Inside is wherever `x * nx + y * ny < reach` for every one of its sides. */
interface Solid {
  sides: (readonly [nx: number, ny: number, reach: number])[];
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function solid(piece: Piece): Solid {
  const corners = outline(piece);
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const sides = corners.map(([ax, ay], i) => {
    const [bx, by] = corners[(i + 1) % corners.length]!;
    const length = Math.hypot(bx - ax, by - ay);
    const nx = (by - ay) / length;
    const ny = (ax - bx) / length;
    return [nx, ny, nx * ax + ny * ay] as const;
  });
  return { sides, left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

/** Does the line from a to b pass through any of them, or within `room` of it? Just touching is fine. This is asked a lot. */
function blocked(solids: readonly Solid[], a: Spot, b: Spot, room: number): boolean {
  const ax = a[0];
  const ay = a[1];
  const bx = b[0];
  const by = b[1];
  const left = Math.min(ax, bx) - room;
  const right = Math.max(ax, bx) + room;
  const top = Math.min(ay, by) - room;
  const bottom = Math.max(ay, by) + room;
  for (const s of solids) {
    if (right <= s.left || left >= s.right || bottom <= s.top || top >= s.bottom) continue;
    let enter = 0;
    let leave = 1;
    for (const side of s.sides) {
      const from = side[0] * ax + side[1] * ay - side[2] - room;
      const to = side[0] * bx + side[1] * by - side[2] - room;
      if (from >= 0 && to >= 0) leave = 0;
      else if (from > 0) enter = Math.max(enter, from / (from - to));
      else if (to > 0) leave = Math.min(leave, from / (from - to));
      if (enter >= leave) break;
    }
    if (enter < leave) return true;
  }
  return false;
}

/** The corners somebody walks around, just clear of the thing itself. */
function corners(s: Solid): Spot[] {
  const room = GIRTH + 1e-6;
  return s.sides.map(([nx, ny, reach], i) => {
    const [mx, my, other] = s.sides[(i + 1) % s.sides.length]!;
    const det = nx * my - ny * mx;
    const a = reach + room;
    const b = other + room;
    return [(a * my - b * ny) / det, (b * nx - a * mx) / det];
  });
}

const grounds = new Map<MapId, Ground>();

/** Worked out once per map, and only for maps that come up. */
export function groundOf(map: MapId): Ground {
  let ground = grounds.get(map);
  if (!ground) grounds.set(map, (ground = survey(FLOORS[map].pieces)));
  return ground;
}

export function survey(pieces: readonly Piece[]): Ground {
  const kind = ([what]: Piece) => PIECES[what].is;
  const tall = pieces.filter((p) => kind(p) === 'tall').map(solid);
  const solids = [...tall, ...pieces.filter((p) => kind(p) === 'low').map(solid)];
  const clear = (a: Spot, b: Spot) => !blocked(solids, a, b, GIRTH);
  // A bullet may just touch a corner, and that has to be the same in both directions.
  const sees = (a: Spot, b: Spot) => !blocked(tall, a, b, -1e-6);
  const inside = ([x, y]: Spot) => x > 0 && y > 0 && x < FIELD.width && y < FIELD.height;

  // The shortest way around things always goes from corner to corner.
  const nodes = solids.flatMap(corners).filter((p) => inside(p) && clear(p, p));
  const n = nodes.length;
  const apart = new Float64Array(n * n).fill(Infinity);
  const next = new Int16Array(n * n).fill(-1);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      if (!clear(nodes[i]!, nodes[j]!)) continue;
      apart[i * n + j] = apart[j * n + i] = distance(nodes[i]!, nodes[j]!);
      next[i * n + j] = j;
      next[j * n + i] = i;
    }
    apart[i * n + i] = 0;
    next[i * n + i] = i;
  }
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      const first = apart[i * n + k]!;
      if (first === Infinity) continue;
      for (let j = 0; j < n; j++) {
        const total = first + apart[k * n + j]!;
        if (total >= apart[i * n + j]!) continue;
        apart[i * n + j] = total;
        next[i * n + j] = next[i * n + k]!;
      }
    }
  }

  // People keep coming back to the same places, so what is worked out for one is kept for as long as the place is.
  /** The corners in a straight line from a place. */
  const exitsOf = kept((at) => nodes.map((p, node) => ({ node, far: distance(at, p) })).filter(({ node }) => clear(at, nodes[node]!)));
  /** How far it is from a place to every corner, and which one to go to first. */
  const routesFrom = kept((at) => {
    const far = new Float64Array(n).fill(Infinity);
    const first = new Int16Array(n).fill(-1);
    for (const exit of exitsOf(at)) {
      for (let j = 0; j < n; j++) {
        const total = exit.far + apart[exit.node * n + j]!;
        if (total >= far[j]!) continue;
        far[j] = total;
        first[j] = exit.node;
      }
    }
    return { far, first };
  });

  const path = (a: Spot, b: Spot): Spot[] => {
    if (clear(a, b)) return [a, b];
    const { far, first } = routesFrom(a);
    let shortest = Infinity;
    let to = -1;
    for (const last of exitsOf(b)) {
      const total = far[last.node]! + last.far;
      if (total >= shortest) continue;
      shortest = total;
      to = last.node;
    }
    if (to < 0) throw new Error(`No way from ${a} to ${b}`);
    const way: Spot[] = [a];
    for (let at = first[to]!; at !== to; at = next[at * n + to]!) way.push(nodes[at]!);
    way.push(nodes[to]!, b);
    return way;
  };

  const places: Place[] = [];
  for (let y = 1.5; y < FIELD.height; y++) {
    for (let x = 1.5; x < FIELD.width; x++) {
      const at: Spot = [x, y];
      if (!clear(at, at)) continue;
      places.push({ at, cover: blocked(solids, at, at, GIRTH + 1) });
    }
  }

  const cell = ([x, y]: Spot) => Math.floor(y) * FIELD.width + Math.floor(x);
  const grid: (Place | undefined)[] = [];
  for (const place of places) grid[cell(place.at)] = place;
  const near = (spot: Spot, radius: number, test: (at: Spot) => boolean) => {
    const found: Place[] = [];
    const [left, right] = [Math.max(0, Math.floor(spot[0] - radius)), Math.min(FIELD.width - 1, Math.floor(spot[0] + radius))];
    const [top, bottom] = [Math.max(0, Math.floor(spot[1] - radius)), Math.min(FIELD.height - 1, Math.floor(spot[1] + radius))];
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const place = grid[y * FIELD.width + x];
        if (place && distance(place.at, spot) < radius && test(place.at)) found.push(place);
      }
    }
    return found;
  };
  const closest = [...grid];
  const nearest = (to: Spot) => (closest[cell(to)] ??= places.reduce((best, place) => (distance(place.at, to) < distance(best.at, to) ? place : best))).at;
  const far = kept((from) => {
    const measure = (at: Spot) => {
      if (clear(from, at)) return distance(from, at);
      let least = Infinity;
      routesFrom(from).far.forEach((steps, j) => {
        const total = steps + distance(nodes[j]!, at);
        if (total < least && clear(at, nodes[j]!)) least = total;
      });
      return least;
    };
    const total = new Float32Array(FIELD.width * FIELD.height).fill(-1);
    return (to: Spot) => {
      const i = cell(to);
      if (total[i]! < 0) total[i] = measure(nearest(to));
      return total[i]!;
    };
  });
  return { places, near, nearest, sees, path, far };
}

/** Works something out once per spot, and forgets it together with the spot. */
function kept<T>(work: (at: Spot) => T): (at: Spot) => T {
  const known = new WeakMap<Spot, T>();
  return (at) => {
    let found = known.get(at);
    if (found === undefined) known.set(at, (found = work(at)));
    return found;
  };
}

export function distance(a: Spot, b: Spot): number {
  const x = b[0] - a[0];
  const y = b[1] - a[1];
  return Math.sqrt(x * x + y * y);
}
