import { FIELD, FLOORS, type Floor, type Spot } from '../content/floors.ts';
import type { MapId } from '../content/maps.ts';
import { ROLE_IDS } from '../content/roles.ts';
import { mixSeed, Rng, type Buy, type Kill, type Round, type TeamIndex, type TeamSheet } from '../engine/index.ts';
import { distance, groundOf, type Place } from './ground.ts';

/**
 * Acts a round out on its map, for the picture and for the places in the
 * commentary. The log says who shot whom, in which order, and how it ended.
 * Where and when is made up here, so that it could have happened: nobody walks
 * through a wall, nobody is faster than people are, and whoever shoots somebody
 * has a clear line.
 *
 * It only reads the log and has its own dice, seeded by the match. So a round
 * looks the same every time, and nothing in here can change a result.
 *
 * Every time is a share of the round, from 0 to 1, because a round takes longer
 * at the slower speeds.
 */
export interface Scene {
  map: MapId;
  /** What the log says. */
  round: Round;
  /** Ours first, then theirs, each in the order of the team sheet. */
  actors: Actor[];
  /** For every kill in the log: when it happens, and the callout closest to it. */
  kills: { at: number; spot: string }[];
  /** Where the charge goes down, or would have. */
  site: 'A' | 'B';
  plant: (Work & { spot: string }) | null;
  defuse: Work | null;
  /** When the round is decided, and what the clock says then. */
  over: number;
  left: number;
  shots: Shot[];
  smoke: { at: number; spot: Spot }[];
}

/** Somebody on their knees by the charge. */
export interface Work {
  by: number;
  from: number;
  /** When it is done. */
  at: number;
}

export interface Actor {
  team: TeamIndex;
  buy: Buy;
  start: Spot;
  walks: Walk[];
  /** Which way they face, TURNS times a round, as a step in that direction: across, then down. */
  faces: Float32Array;
  /** When they fall. Infinity for whoever lives. */
  dies: number;
}

interface Walk {
  from: number;
  to: number;
  way: Spot[];
  length: number;
}

export interface Shot {
  at: number;
  by: number;
  from: Spot;
  to: Spot;
  hit: boolean;
}

/** What it takes to tell a match, or to show it. */
export interface Told {
  home: TeamSheet;
  away: TeamSheet;
  map: MapId;
  seed: number;
}

/** Steps per round: when there is time, when there is not, and at most. */
const RUN = 92;
const PACE = 120;
const SPRINT = 150;
/** How long somebody aims before the shot that counts. */
const AIM = 0.035;
/** How long they stay put after it. */
const AFTER = 0.012;
/** How long it takes to plant the charge, and to defuse it. */
const KNEEL = 0.06;
/** How far apart two people like to be when they shoot at each other. */
const RANGE = { least: 4.5, usual: 10.5, most: 17 };
/** How much room somebody wants where they stop: from team-mates, and from everybody else. */
const ROOM = { mates: 2.8, others: 6 };
/** How much they want on the way there. */
const BERTH = { mates: 2, others: 5 };
/** Closer than this, two people bump into each other. */
const TOUCH = 2.5;
/** How many steps of ground there are between the two sides. */
const GAP = 6;
/** How far from the charge the attackers are once it is down. */
const HOLD = 9;
/** Nobody who lives is this close to the charge when it goes off. */
const BLAST = 8;
/** How finely walking around each other, and turning around, are worked out. */
const TURNS = 120;
/** A round that does not work out is tried again, this many times at most. A blemish is not worth as many. */
const TAKES = 8;

const scenes = new WeakMap<Round, Scene>();

export function stage(match: Told, round: Round, index: number): Scene {
  const known = scenes.get(round);
  if (known) return known;
  const rng = new Rng(mixSeed(match.seed, 78, index));
  let best = direct(match, round, rng);
  for (let take = 1; best.flaws && take < (best.flaws < 1 ? 3 : TAKES); take++) {
    const again = direct(match, round, rng);
    if (again.flaws < best.flaws) best = again;
  }
  scenes.set(round, best.scene);
  return best.scene;
}

/** Where somebody is at any moment, and which way they are walking, if they are. */
export function where({ walks, start, dies }: Actor, t: number): { at: Spot; heading: number | null } {
  const now = Math.min(t, dies);
  const walk = walks.findLast(({ from }) => from <= now);
  return walk ? onWay(walk, now) : { at: start, heading: null };
}

function onWay({ from, to, way, length }: Walk, t: number): { at: Spot; heading: number | null } {
  if (t <= from) return { at: way[0]!, heading: null };
  return along(way, t < to ? ((t - from) / (to - from)) * length : Infinity);
}

/** Where somebody is after so many steps, and which way they are going. */
function along(way: readonly Spot[], left: number): { at: Spot; heading: number | null } {
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1]!;
    const b = way[i]!;
    const piece = distance(a, b);
    if (left <= piece && piece > 0) return { at: between(a, b, left / piece), heading: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    left -= piece;
  }
  return { at: way.at(-1)!, heading: null };
}

/** Which way somebody faces, as an angle. */
export function facing({ faces, dies }: Actor, t: number): number {
  const n = Math.max(0, Math.min(t, dies, 1)) * TURNS;
  const i = Math.min(Math.floor(n), TURNS - 1);
  const part = (at: number) => faces[at]! + (faces[at + 2]! - faces[at]!) * (n - i);
  return Math.atan2(part(i * 2 + 1), part(i * 2));
}

/** Seconds on the clock: first what is left of the round, then of the fuse. */
export function clockAt({ plant, over, left }: Scene, t: number): number {
  const count = (from: number, to: number, start: number, end: number) => from + (to - from) * Math.max(0, Math.min(1, (t - start) / (end - start)));
  if (!plant) return count(105, left, 0, over);
  return t < plant.at ? count(105, 105 - 80 * plant.at, 0, plant.at) : count(40, left, plant.at, over);
}

// --- When ---------------------------------------------------------------------

interface Timetable {
  kills: number[];
  /** Infinity if the charge never goes down. */
  plant: number;
  over: number;
}

/** Trades come quickly. A charge has to be carried in first, over so many steps, and somebody has to walk over to defuse it. */
function timetable(round: Round, steps: number, rng: Rng): Timetable {
  const { kills, plantedAfter, end } = round;
  const over = end === 'elimination' ? 0.89 : 0.92;
  const first = rng.range(0.27, 0.31);
  /** What there is to come before the plant, and after it, as gaps of different sizes. */
  const parts: number[][] = [[], []];
  kills.forEach((kill, i) => {
    const part = parts[plantedAfter >= 0 && i >= plantedAfter ? 1 : 0]!;
    part.push(i === 0 && plantedAfter !== 0 ? 0 : kill.trade ? rng.range(0.6, 0.8) : rng.range(0.9, 1.5));
  });
  const sum = (gaps: number[]) => gaps.reduce((a, b) => a + b, 0);
  const spread = (gaps: number[], from: number, size: number) => gaps.map((gap) => (from += gap * size));
  // After the last duel there has to be time to get to the charge, or away from it.
  const last = over - (end === 'elimination' ? 0 : end === 'defuse' ? 0.19 : end === 'detonation' ? 0.13 : 0.08);
  const [ahead, after] = parts as [number[], number[]];
  const made = (moments: number[], plant: number) => ({ kills: moments, plant, over: end === 'elimination' ? moments.at(-1)! : over });

  if (plantedAfter < 0) {
    const size = (last - first) / Math.max(4, sum(ahead));
    return made(spread(ahead, first, size), Infinity);
  }
  const until = sum(ahead) + 1.8;
  const plant = Math.max(first + ((last - first) * until) / (until + sum(after) + 0.4), KNEEL + steps / PACE);
  // Whoever plants may have won the last duel, and has to get there first.
  const carry = Math.max(0.13, ((plant - first) * 1.8) / until);
  const size = (plant - carry - first) / Math.max(1, sum(ahead));
  return made([...spread(ahead, first, size), ...spread(after, plant, (last - plant) / Math.max(1, sum(after)))], plant);
}

// --- Where --------------------------------------------------------------------

/** Somebody has to be here: no later than `from`, and until `to`. */
interface Mark {
  from: number;
  to: number;
  at: Spot;
  /** Gets there at the last moment instead of waiting. */
  late?: boolean;
}

const between = (a: Spot, b: Spot, share: number): Spot => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
const lengthOf = (way: readonly Spot[]) => way.reduce((sum, spot, i) => sum + (i ? distance(way[i - 1]!, spot) : 0), 0);

/** A way as the places on it, one step apart. */
function paced(way: readonly Spot[]): Spot[] {
  const places: Spot[] = [];
  let left = 0;
  for (let i = 1; i < way.length; i++) {
    const piece = distance(way[i - 1]!, way[i]!);
    for (; left < piece; left++) places.push(between(way[i - 1]!, way[i]!, left / piece));
    left -= piece;
  }
  return [...places, way.at(-1)!];
}

const ways = new Map<MapId, (at: Spot) => number>();

/** How far the attackers can come before they cut somebody off from where the defenders started. */
function wayOut(map: MapId): (at: Spot) => number {
  const known = ways.get(map);
  if (known) return known;
  const { attack, defend } = FLOORS[map];
  const ground = groundOf(map);
  const fromStart = ground.far(attack);
  const found = new Map<number, number>();
  const open = (at: Spot) => {
    const cell = Math.floor(at[1]) * FIELD.width + Math.floor(at[0]);
    let least = found.get(cell);
    if (least === undefined) {
      least = Math.min(...paced(ground.path(at, defend)).map(fromStart));
      found.set(cell, least);
    }
    return least;
  };
  ways.set(map, open);
  return open;
}

/** The callout closest to a place. */
function callout({ spots }: Floor, at: Spot): string {
  return Object.keys(spots).sort((a, b) => distance(spots[a]!, at) - distance(spots[b]!, at))[0]!;
}

function direct(match: Told, round: Round, rng: Rng): { scene: Scene; flaws: number } {
  const floor: Floor = FLOORS[match.map];
  const ground = groundOf(match.map);
  const site = rng.pick(['A', 'B'] as const);
  const charge = floor.sites[site];
  const elsewhere = floor.sites[site === 'A' ? 'B' : 'A'];
  const fromStart = ground.far(floor.attack);
  const toCharge = ground.far(charge);
  const target = fromStart(charge);

  // The attackers come in past one of the callouts that lie on the way, a different one every round.
  const lanes = Object.values(floor.spots)
    .filter((spot) => distance(spot, charge) > 11 && distance(spot, elsewhere) > 11)
    .map((spot) => {
      const via = ground.nearest(spot);
      const lead = ground.path(floor.attack, via);
      return { way: paced([...lead, ...ground.path(via, charge).slice(1)]), first: fromStart(via) };
    })
    .filter(({ way }) => way.length < target * 1.35);
  const lane = lanes.length ? rng.pick(lanes) : { way: paced(ground.path(floor.attack, charge)), first: target / 2 };
  const times = timetable(round, lane.way.length, rng);
  const planted = times.plant <= 1;
  const first = times.kills[0]!;

  const actors: Actor[] = ([0, 1] as const).flatMap((team) =>
    ROLE_IDS.map(() => ({ team, buy: round.buys[team], start: floor.attack, walks: [], faces: new Float32Array(2 * TURNS + 2), dies: Infinity })),
  );
  const everybody = actors.map((_, i) => i);
  const attacks = (i: number) => actors[i]!.team === round.attackers;
  const defending = everybody.filter((i) => !attacks(i));
  const duels = round.kills.map((kill, i) => ({ kill, at: times.kills[i]!, killer: killerOf(kill), victim: victimOf(kill) }));
  for (const { victim, at } of duels) actors[victim]!.dies = at;
  const lives = (i: number, t: number) => actors[i]!.dies > t;
  const firstDuel = (i: number) => duels.find(({ killer, victim }) => killer === i || victim === i)?.at ?? Infinity;

  // --- Who may be where ---

  // There is a line between the two sides. It moves towards the charge, and once that is down the defenders have to come back in.
  const contact = Math.max(
    14,
    Math.min(lane.first + rng.range(-4, 5), target - 9, (first - AIM) * RUN * 1.25),
    // From there on, they still have to get to the charge in time.
    planted ? target - (times.plant - KNEEL - first) * PACE : 0,
  );
  /** How far the attackers have come, in steps from where they started. */
  const front = (t: number) => {
    const end = planted ? target + 1 : target - 7;
    const pushed = (t - first) / ((planted ? times.plant - KNEEL : times.over) - first);
    return contact + (end - contact) * Math.max(0, Math.min(1, pushed));
  };
  const turned = (t: number) => t >= times.plant - 0.02;
  // Defenders who will have to give way leave a room before the attackers are at its only door.
  const open = planted ? wayOut(match.map) : fromStart;
  /** How many steps a place is on the wrong side of that line. */
  const astray = (i: number, at: Spot, t: number) => {
    if (turned(t)) return attacks(i) ? toCharge(at) - HOLD : HOLD - 1 - toCharge(at);
    return attacks(i) ? fromStart(at) - front(t) : front(t) + GAP - open(at);
  };
  const ownSide = (i: number, t: number) => (at: Spot) => astray(i, at, t) <= 0;
  /** Where a way gets so many steps away from where the attackers started. */
  const upTo = (way: readonly Spot[], depth: number) => way.find((at) => fromStart(at) >= depth) ?? way.at(-1)!;
  // Defenders who have to give way fall back to where they started, or to the other site.
  const beyond = [floor.defend, elsewhere].map((from) => paced(ground.path(charge, from)));
  const fallsBack = actors.map(() => rng.pick(beyond));
  const facing = (i: number, t: number) => {
    const depth = (turned(t) ? target : front(t)) + RANGE.usual;
    const way = fallsBack[i]!;
    return depth < target ? upTo(lane.way, depth) : (way[Math.round(depth - target)] ?? way.at(-1)!);
  };

  // --- Marks: who has to be where, and when ---

  /** How often there was no good place for a duel, and how often only one on the wrong side of the line. */
  let flaws = 0;
  const marks: Mark[][] = actors.map(() => []);
  const before = (i: number, t: number) => marks[i]!.findLast((m) => m.from <= t)!;
  const after = (i: number, t: number) => marks[i]!.find((m) => m.from > t);
  const put = (i: number, mark: Mark) => {
    marks[i]!.push(mark);
    marks[i]!.sort((a, b) => a.from - b.from);
  };
  /** How many steps somebody can take between two moments. They stand still for every duel in between. */
  const steps = (i: number, from: number, to: number) => {
    const stops = duels.filter(({ killer, victim, at }) => (killer === i || victim === i) && at > from && at < to).length;
    return (to - from - stops * (AIM + AFTER)) * SPRINT;
  };
  /** What a walk costs: nothing on their own side of the line, and too much if it takes too long. */
  const toll = (i: number, a: Spot, b: Spot, from: number, to: number) => {
    const most = steps(i, from, to);
    if (distance(a, b) > most) return Infinity;
    const way = ground.path(a, b);
    const length = lengthOf(way);
    if (length > most) return Infinity;
    const time = Math.min(length / RUN, to - from);
    let sum = 0;
    for (let n = 2; n < length; n += 2) sum += Math.max(0, astray(i, along(way, n).at, to - time * (1 - n / length)) - 1);
    return sum * 0.25;
  };
  /** What it takes to be there in time, and then wherever they have to be next. */
  const effort = (i: number, at: Spot, from: number, to = from) => {
    const last = before(i, from);
    const next = after(i, from);
    const there = toll(i, last.at, at, last.to, from);
    return there < Infinity && next ? there + toll(i, at, next.at, to, next.from) : there;
  };
  /** Roughly where somebody is, going by their marks. */
  const around = (i: number, t: number) => {
    const last = before(i, t);
    const next = after(i, t);
    return next && next.from - t < t - last.to ? next.at : last.at;
  };
  /** How many people are in the way at a place: team-mates in it, enemies on top of it. */
  const crowd = (i: number, at: Spot, t: number) =>
    everybody.filter((j) => j !== i && lives(j, t) && distance(at, around(j, t)) < (attacks(j) === attacks(i) ? ROOM.mates : ROOM.others)).length;
  /** What speaks against a place. */
  const trouble = (i: number, { at, cover }: Place, t: number) => crowd(i, at, t) * 4 + (cover ? 0 : 1);

  for (const [home, test] of [[floor.attack, attacks], [floor.defend, (i: number) => !attacks(i)]] as const) {
    const spots: Spot[] = [];
    for (let n = 0; n < 5; n++) spots.push(nearest(ground.places.filter((p) => spots.every((other) => distance(other, p.at) > ROOM.mates)), home).at);
    spots.sort((a, b) => toCharge(a) - toCharge(b));
    // Whoever has the first duel stands closest to the door and leaves first, so that nobody runs into anybody's back.
    const group = rng.shuffle(everybody.filter(test)).sort((a, b) => Math.min(firstDuel(a), first + 0.1) - Math.min(firstDuel(b), first + 0.1));
    group.forEach((i, n) => {
      actors[i]!.start = spots[n]!;
      put(i, { from: 0, to: 0.008 + n * 0.014, at: spots[n]! });
    });
  }

  /** Two places with a clear line between them that both can reach in time, as close as possible to where they should be. */
  const meet = (attacker: number, defender: number, at: number, ready: (i: number) => number, done: (i: number) => number): [Spot, Spot] => {
    const goals = [turned(at) ? charge : upTo(lane.way, front(at)), facing(defender, at)] as const;
    for (const strict of [true, false]) {
      const options = (i: number, goal: Spot, radius: number): Place[] => {
        const last = before(i, at);
        const next = after(i, at);
        const there = steps(i, last.to, ready(i));
        const onward = next ? steps(i, done(i), next.from) : Infinity;
        const allowed = strict ? ownSide(i, at) : () => true;
        const can = (p: Spot) => distance(p, last.at) <= there && (!next || distance(p, next.at) <= onward) && allowed(p);
        return [...(can(last.at) ? [{ at: last.at, cover: true }] : []), ...ground.near(goal, radius, can)];
      };
      for (let radius = 4; radius < 90; radius *= 1.7) {
        const ours = options(attacker, goals[0], radius);
        const theirs = options(defender, goals[1], radius);
        let best: [Spot, Spot] | null = null;
        let least = Infinity;
        for (let n = 0; n < 70 && ours.length && theirs.length; n++) {
          const p = rng.pick(ours);
          const q = rng.pick(theirs);
          const gap = distance(p.at, q.at);
          if (gap < RANGE.least || gap > RANGE.most || !ground.sees(p.at, q.at)) continue;
          let cost = Math.abs(gap - RANGE.usual) * 0.15 + trouble(attacker, p, at) + trouble(defender, q, at) + rng.next();
          if (cost < least) cost += effort(attacker, p.at, ready(attacker), done(attacker));
          if (cost < least) cost += effort(defender, q.at, ready(defender), done(defender));
          if (cost >= least) continue;
          least = cost;
          best = [p.at, q.at];
        }
        if (best) return best;
      }
      flaws += strict ? 0.01 : 1;
    }
    return [before(attacker, at).at, before(defender, at).at];
  };

  /** Somebody without a duel nearby gets there in time, or stays where they are. */
  const settle = (i: number, from: number, goal: Spot, test: (at: Spot) => boolean, calm: number) => {
    if (!lives(i, from + 0.02) || marks[i]!.some((m) => m.from < from + calm && m.to > from - calm)) return;
    const last = before(i, from);
    const there = steps(i, last.to, from);
    for (let radius = 4; radius < 90; radius *= 1.7) {
      const options = ground.near(goal, radius, (p) => distance(p, last.at) <= there && test(p));
      let best: Spot | null = null;
      let least = Infinity;
      for (let n = 0; n < 10 && options.length; n++) {
        const place = rng.pick(options);
        let cost = trouble(i, place, from) + rng.next();
        if (cost < least) cost += effort(i, place.at, from, from + 0.01);
        if (cost >= least) continue;
        least = cost;
        best = place.at;
      }
      if (best) return put(i, { from, to: from + 0.01, at: best });
    }
  };

  // First the charge. Everything else has to leave them the time for it.
  let plant: Scene['plant'] = null;
  let defuse: Scene['defuse'] = null;
  if (planted) {
    /** How long before or after the plant somebody is busy with something else. */
    const spare = (i: number) => Math.min(...duels.map(({ killer, victim, at }) => (killer === i || victim === i ? Math.abs(at - times.plant) : 1)));
    const team = rng.shuffle(everybody.filter(attacks)).filter((i) => lives(i, times.plant));
    const by = team.find((i) => spare(i) > KNEEL * 2) ?? team.sort((a, b) => spare(b) - spare(a))[0]!;
    const last = duels.findLast(({ killer, at }) => killer === by && at < times.plant)?.at ?? 0;
    plant = { by, from: Math.max(times.plant - KNEEL, last + AFTER), at: times.plant, spot: callout(floor, charge) };
    put(by, { from: plant.from, to: plant.at, at: charge });
  }
  if (round.end === 'defuse') {
    defuse = { by: rng.pick(defending.filter((i) => lives(i, 1))), from: times.over - KNEEL * 1.3, at: times.over };
    put(defuse.by, { from: defuse.from, to: defuse.at, at: charge });
  }

  // Then the duels, in order.
  const kills = duels.map(({ kill, at, killer, victim }) => {
    // Somebody who has just shot somebody else has less time to aim.
    const ready = (who: number) => (who === killer ? Math.max(at - AIM, before(who, at).to) : at);
    const done = (who: number) => (who === killer ? at + AFTER : at);
    const [ours, theirs] = meet(attacks(killer) ? killer : victim, attacks(killer) ? victim : killer, at, ready, done);
    const [from, to] = attacks(killer) ? [ours, theirs] : [theirs, ours];
    // Attacking, flanking and being faster means coming to them. Holding and waiting means letting them come.
    const waits = kill.check === 'defense' || kill.check === 'nerve';
    put(killer, { from: ready(killer), to: done(killer), at: from, late: !waits });
    put(victim, { from: at, to: at, at: to, late: waits || kill.check === 'reaction' });
    return { at, spot: callout(floor, rng.chance(0.5) ? from : to) };
  });

  // Then the others. Whenever the fight has moved on, they go where they are needed.
  const detour = paced(ground.path(floor.attack, elsewhere));
  // Whoever has nothing to do yet may sneak around the other side.
  const sneaks = actors.map((_, i) => firstDuel(i) > first + 0.2 && rng.chance(0.5));
  // At least two hold the place under attack. The others hold the other one until they hear shots.
  let holding = defending.filter((i) => firstDuel(i) <= first + 0.1).length;
  const holds = actors.map((_, i) => !attacks(i) && (firstDuel(i) <= first + 0.1 || holding++ < 2));
  const post = (i: number, t: number): Spot => {
    if (!attacks(i)) return t < first ? (holds[i] ? charge : elsewhere) : facing(i, t);
    if (turned(t)) return charge;
    return upTo(t <= first && sneaks[i] ? detour : lane.way, front(t) - rng.range(1, 7));
  };
  const every = 0.1;
  for (let t = first * 0.75; t < times.over - 0.06; t += t < first ? first * 0.25 : every) {
    for (const i of rng.shuffle(everybody)) {
      const goal = post(i, t);
      const { at } = before(i, t);
      // The defenders make room in time. Nobody moves if they are close enough already.
      const side = ownSide(i, attacks(i) || turned(t) ? t : Math.min(t + every, times.plant - 0.03));
      const test = (p: Spot) => side(p) && (!turned(t) || !attacks(i) || distance(p, charge) > 3);
      if (t > first && distance(at, goal) < 7 && test(at) && !crowd(i, at, t)) continue;
      settle(i, t, goal, test, 0.06);
    }
  }
  const safe = (at: Spot) => distance(at, charge) > BLAST + 0.5;
  if (round.end === 'detonation') for (const i of everybody) settle(i, times.over - 0.01, around(i, 1), safe, 0);

  // --- Walks: how everybody gets from one mark to the next ---

  /** Where everybody is at every moment, as far as that is settled: across and down, ten people at a time. */
  const tracks = new Float32Array((TURNS + 1) * 20);
  const track = (i: number, n: number, [x, y]: Spot) => {
    tracks[n * 20 + i * 2] = x;
    tracks[n * 20 + i * 2 + 1] = y;
  };
  for (const i of everybody) for (let n = 0; n <= TURNS; n++) track(i, n, before(i, n / TURNS).at);
  interface Leg {
    who: number;
    /** How long there is for it. */
    from: number;
    to: number;
    walk: Walk;
  }
  const settled = ({ who, from, to, walk }: Leg) => {
    for (let n = Math.ceil(from * TURNS); n <= to * TURNS; n++) track(who, n, onWay(walk, n / TURNS).at);
  };
  /** How much somebody would be in the way of others. Whoever asks only needs to know it up to a point. */
  const bother = ({ who, from, to }: Leg, walk: Walk, most = Infinity) => {
    let sum = 0;
    for (let n = Math.ceil(from * TURNS); n <= to * TURNS && sum < most; n++) {
      const [x, y] = onWay(walk, n / TURNS).at;
      for (let j = 0; j < 10; j++) {
        const mates = j < 5 === who < 5;
        const room = mates ? BERTH.mates : BERTH.others;
        const dx = Math.abs(tracks[n * 20 + j * 2]! - x);
        const dy = Math.abs(tracks[n * 20 + j * 2 + 1]! - y);
        if (dx >= room || dy >= room || j === who || !lives(j, n / TURNS)) continue;
        const short = room - Math.sqrt(dx * dx + dy * dy);
        if (short > 0) sum += short * short * (mates ? 0.3 : 1);
      }
    }
    return sum;
  };

  const legs = marks.flatMap((list, who) =>
    list.flatMap((mark, n): Leg[] => {
      const last = list[n - 1];
      if (!last || last.at === mark.at) return [];
      const way = ground.path(last.at, mark.at);
      const length = lengthOf(way);
      const time = Math.min(length / RUN, mark.from - last.to);
      // Attackers are never much too early, or they would run into somebody.
      const patience = mark.late ? 0 : attacks(who) ? 0.04 : 1;
      const from = Math.min(mark.from - time, Math.max(last.to + rng.range(0, 0.03), mark.from - time - patience));
      return [{ who, from: last.to, to: mark.from, walk: { from, to: from + time, way, length } }];
    }),
  );
  legs.sort((a, b) => a.to - b.to).forEach(settled);
  // Whoever would walk into somebody goes earlier, or later, or around.
  const corners = Object.values(floor.spots).map(ground.nearest);
  for (let pass = 0; pass < 2; pass++) {
    for (const leg of legs) {
      let least = bother(leg, leg.walk);
      if (least < 1) continue;
      const [start, end] = [leg.walk.way[0]!, leg.walk.way.at(-1)!];
      const ways = [ground.path(start, end), ...corners.map((via) => [...ground.path(start, via), ...ground.path(via, end).slice(1)])];
      const most = (leg.to - leg.from) * SPRINT;
      ways.forEach((way, n) => {
        const length = lengthOf(way);
        if (n && length > most * 0.9) return;
        for (const pace of [RUN, SPRINT]) {
          const time = Math.min(length / pace, leg.to - leg.from);
          for (const share of [0, 0.35, 0.7, 1]) {
            const from = leg.from + (leg.to - leg.from - time) * share;
            const walk = { from, to: from + time, way, length };
            const extra = n ? 1 : 0.3;
            const cost = bother(leg, walk, least - extra) + extra;
            if (cost >= least) continue;
            least = cost;
            leg.walk = walk;
          }
        }
      });
      settled(leg);
    }
  }
  for (const { who, walk } of legs) actors[who]!.walks.push(walk);
  // If enemies still walk through each other, it is worth another take.
  for (let n = 0; n <= times.over * TURNS; n++) {
    for (let a = 0; a < 5; a++) {
      for (let b = 5; b < 10; b++) {
        const gap = Math.hypot(tracks[n * 20 + a * 2]! - tracks[n * 20 + b * 2]!, tracks[n * 20 + a * 2 + 1]! - tracks[n * 20 + b * 2 + 1]!);
        if (gap < TOUCH && lives(a, n / TURNS) && lives(b, n / TURNS)) flaws += 0.01;
      }
    }
  }

  const scene: Scene = {
    map: match.map,
    round,
    actors,
    kills,
    site,
    plant,
    defuse,
    over: times.over,
    left: round.end === 'elimination' ? rng.range(8, planted ? 22 : 45) : round.end === 'defuse' ? 1 : 0,
    shots: [],
    smoke: [],
  };
  shoot(scene, rng);
  turn(scene);
  return { scene, flaws };
}

const killerOf = (kill: Kill) => kill.team * 5 + kill.killer;
const victimOf = (kill: Kill) => (1 - kill.team) * 5 + kill.victim;
const nearest = (places: readonly Place[], to: Spot) => places.reduce((a, b) => (distance(b.at, to) < distance(a.at, to) ? b : a));

// --- Shots ----------------------------------------------------------------------

/** The shots that count, those that lead up to them, and those that two people who see each other cannot help. */
function shoot({ map, round, actors, kills, plant, defuse, over, shots, smoke }: Scene, rng: Rng): void {
  const { sees } = groundOf(map);
  const fire = (at: number, by: number, from: Spot, to: Spot, hit = false) => {
    // A miss goes past, a little to one side.
    const wide = hit ? 0 : rng.range(0.05, 0.13) * (rng.chance(0.5) ? 1 : -1);
    const far = hit ? 1 : 1.1;
    const [dx, dy] = [(to[0] - from[0]) * far, (to[1] - from[1]) * far];
    shots.push({ at, by, from, to: [from[0] + dx - dy * wide, from[1] + dy + dx * wide], hit });
  };
  const aim = (at: number, by: number, on: number) => {
    if (actors[by]!.dies <= at) return;
    const from = where(actors[by]!, at).at;
    const to = where(actors[on]!, at).at;
    if (sees(from, to)) fire(at, by, from, to);
  };

  /** When somebody has something better to do than to shoot at whoever they see. */
  const busy = actors.map(() => [] as [from: number, to: number][]);
  for (const work of [plant, defuse]) if (work) busy[work.by]!.push([work.from - 0.02, work.at]);
  round.kills.forEach((kill, i) => {
    const { at } = kills[i]!;
    const k = killerOf(kill);
    const v = victimOf(kill);
    for (const who of [k, v]) busy[who]!.push([at - AIM - 0.02, at + 0.02]);
    for (const lead of [0.03, 0.021, 0.012]) aim(at - lead, k, v);
    fire(at - 0.003, k, where(actors[k]!, at).at, where(actors[v]!, at).at, true);
    // Whoever is taken by surprise does not fire back.
    if (kill.check !== 'tactics' && kill.check !== 'reaction') for (const lead of [0.026, 0.015]) aim(at - lead, v, k);
    if (kill.assist >= 0) for (const lead of [0.05, 0.04]) aim(at - lead, kill.team * 5 + kill.assist, v);
    if (kill.check === 'tactics') smoke.push({ at: at - 0.1, spot: between(where(actors[k]!, at).at, where(actors[v]!, at).at, 0.6) });
  });

  const quiet = actors.map(() => 0);
  for (let t = 0.14; t < over; t += 0.02) {
    const at = actors.map((actor) => (actor.dies > t ? where(actor, t).at : null));
    for (let a = 0; a < 5; a++) {
      for (let b = 5; b < 10; b++) {
        const [p, q] = [at[a], at[b]];
        if (!p || !q || distance(p, q) > RANGE.most * 1.3 || !sees(p, q)) continue;
        for (const [by, from, to] of [[a, p, q], [b, q, p]] as const) {
          if (quiet[by]! > t || rng.chance(0.6) || busy[by]!.some(([start, end]) => t > start && t < end)) continue;
          for (let n = 1 + rng.int(3); n > 0; n--) fire(t + n * 0.008, by, from, to);
          quiet[by] = t + rng.range(0.07, 0.15);
        }
      }
    }
  }
  shots.sort((a, b) => a.at - b.at);
}

/** Everybody faces whoever they shoot at, or where they are going. Whoever waits watches the way the others will come. */
function turn({ map, actors, shots }: Scene): void {
  const ground = groundOf(map);
  actors.forEach((actor, i) => {
    const own = shots.filter(({ by }) => by === i);
    /** Worked out once for every place they wait at. */
    let post: Spot | null = null;
    let watch: Spot = [1, 0];
    const looks = Array.from({ length: TURNS + 1 }, (_, n): Spot => {
      const t = Math.min(n / TURNS, actor.dies);
      const { at, heading } = where(actor, t);
      const shot = own.find((one) => Math.abs(one.at - t) < 0.018);
      if (shot) return towards(shot.from, shot.to);
      if (heading !== null) return [Math.cos(heading), Math.sin(heading)];
      if (at !== post) {
        post = at;
        const enemies = actors.filter((other) => other.team !== actor.team && other.dies > t).map((other) => where(other, t).at);
        if (enemies.length) {
          const closest = enemies.reduce((a, b) => (distance(b, at) < distance(a, at) ? b : a));
          const way = ground.path(at, ground.nearest(closest));
          watch = towards(at, way.find((corner) => distance(corner, at) > 2) ?? closest);
        }
      }
      return watch;
    });
    // Nobody turns on the spot: every look is blended with those just before and after it.
    for (let n = 0; n <= TURNS; n++) {
      for (let k = -2; k <= 2; k++) {
        const look = looks[Math.max(0, Math.min(TURNS, n + k))]!;
        actor.faces[n * 2]! += look[0];
        actor.faces[n * 2 + 1]! += look[1];
      }
    }
  });
}

/** One step from here to there. */
function towards(a: Spot, b: Spot): Spot {
  const length = distance(a, b);
  return length ? [(b[0] - a[0]) / length, (b[1] - a[1]) / length] : [1, 0];
}
