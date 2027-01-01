import { MAPS, type MapId } from '../content/maps.ts';
import { ATTRIBUTES, ROLES, type Attributes, type RoleId } from '../content/roles.ts';
import { logistic } from './curves.ts';
import { Rng } from './rng.ts';

/**
 * The match simulator: two five-player teams, attack and defend, first to 13.
 *
 * It is the only thing in the game that decides who wins. Watching live, being
 * offline for a day and the balance bot all run this same code, so a result can
 * always be replayed in full from (teams, map, seed).
 *
 * All strengths are handled as logarithms. Edges simply add up, and only the
 * RATIO between two teams matters, so matches behave the same at 100 power and
 * at 100 million.
 */

export interface Fighter extends Attributes {
  handle: string;
  role: RoleId;
}

export interface TeamSheet {
  name: string;
  tag: string;
  fighters: Fighter[];
}

/** 0 is the home team (ours, in the league), 1 the visitors. */
export type TeamIndex = 0 | 1;
export type Buy = 'pistol' | 'save' | 'half' | 'full';
export type RoundEnd = 'elimination' | 'detonation' | 'defuse' | 'time';

export interface Kill {
  team: TeamIndex;
  killer: number;
  victim: number;
  /** Index of the assisting team-mate, or -1. */
  assist: number;
  /** The victim had just killed one of ours. */
  trade: boolean;
  /** The charge was already down. */
  afterPlant: boolean;
}

export interface Round {
  winner: TeamIndex;
  attackers: TeamIndex;
  end: RoundEnd;
  buys: [Buy, Buy];
  /** Which side out-thought the other before the round began. */
  read: TeamIndex;
  kills: Kill[];
  /** How many kills had happened when the charge went down, or -1. */
  plantedAfter: number;
  /** Set when the last player standing won it against one or more. */
  clutch: { fighter: number; against: number } | null;
  score: [number, number];
}

export interface StatLine {
  kills: number;
  deaths: number;
  assists: number;
  openings: number;
  clutches: number;
  /** Rounds with three or more kills. */
  multis: number;
  rating: number;
}

export interface MatchResult {
  score: [number, number];
  winner: TeamIndex;
  rounds: number;
  lines: [StatLine[], StatLine[]];
  /** Round-by-round detail. Empty unless it was asked for. */
  log: Round[];
}

export const TEAM_SIZE = 5;

/** Bump when a rule below changes, so a match saved half-way is replayed, not misreported. */
export const SIM_VERSION = 1;

const RULES = {
  half: 12,
  toWin: 13,
  overtimeHalf: 3,
  maxOvertimes: 4,

  /** How sharply a strength edge turns into winning a duel. */
  sharpness: 0.7,
  /** Edges below are in log-strength: 0.1 is about +10%. */
  hold: 0.34,
  read: 0.16,
  readSharpness: 1.5,
  numbers: 0.12,
  trade: 0.25,
  sniperFull: 0.12,
  gear: { pistol: -0.35, save: -1.1, half: -0.45, full: 0 } satisfies Record<Buy, number>,

  /** Share of a mid-round duel decided by team utility rather than the duelist. */
  utilityShare: 0.25,

  plantBase: 0.16,
  plantPerPlayer: 0.13,
  /** Duels the attackers can take before the clock beats them. */
  clock: 8,
  /** Duels after the plant before it goes off. */
  fuse: 5,
  defuse: 0.88,
  giveUp: 0.22,
  assist: 0.32,

  money: {
    start: 0.8,
    cap: 12,
    win: 3.6,
    loss: 1.6,
    lossStep: 0.6,
    plant: 0.5,
    /** Share of the kit's price a survivor carries into the next round. */
    keep: 0.6,
    cost: { pistol: 0.8, save: 0.6, half: 2.5, full: 5 } satisfies Record<Buy, number>,
  },
} as const;

/** Rounds before overtime. */
export const REGULATION = RULES.half * 2;

/** What a duel tests, depending on the moment. Each row adds up to 1. */
const MOMENTS = {
  opening: { aim: 0.7, sense: 0.15, utility: 0, nerve: 0.15 },
  fight: { aim: 0.55, sense: 0.3, utility: 0.05, nerve: 0.1 },
  late: { aim: 0.25, sense: 0.15, utility: 0, nerve: 0.6 },
} satisfies Record<string, Attributes>;

/** Who tends to be standing there when the shooting starts. */
const PRESENCE = {
  openAttack: { entry: 5, sniper: 2.5, lurker: 1, support: 0.75, captain: 0.75 },
  openDefend: { entry: 2.5, sniper: 4, lurker: 1, support: 1.25, captain: 1.25 },
  fight: { entry: 1.3, sniper: 1.5, lurker: 0.4, support: 1.1, captain: 1 },
  late: { entry: 1, sniper: 1, lurker: 1.3, support: 1, captain: 1 },
  assist: { entry: 1, sniper: 0.6, support: 2.4, lurker: 0.7, captain: 1.3 },
} satisfies Record<string, Record<RoleId, number>>;

/** Whose utility the team leans on, and whose information the calls are built on. */
const UTILITY_SHARE: Record<RoleId, number> = { entry: 0.7, sniper: 0.5, support: 3.2, lurker: 0.5, captain: 0.8 };
const READ_SHARE: Record<RoleId, number> = { entry: 0.5, sniper: 0.5, support: 0.5, lurker: 3.5, captain: 5 };

type Presence = Record<keyof typeof PRESENCE, number[]>;

interface Prepared {
  opening: number[];
  fight: number[];
  late: number[];
  utility: number;
  read: number;
  sniper: boolean[];
  presence: Presence;
  alive: boolean[];
  up: number;
  bank: number;
  losses: number;
  lines: StatLine[];
  roundKills: number[];
}

function blend(f: Fighter, w: Attributes): number {
  let sum = 0;
  for (const a of ATTRIBUTES) sum += w[a] * Math.log(f[a]);
  return sum;
}

function prepare(sheet: TeamSheet): Prepared {
  if (sheet.fighters.length !== TEAM_SIZE) throw new Error(`${sheet.name} needs ${TEAM_SIZE} players`);
  let utility = 0;
  let utilityWeight = 0;
  let read = 0;
  let readWeight = 0;
  for (const f of sheet.fighters) {
    const u = UTILITY_SHARE[f.role];
    utility += u * Math.log(f.utility);
    utilityWeight += u;
    const r = READ_SHARE[f.role];
    read += r * Math.log(f.sense);
    readWeight += r;
  }
  return {
    opening: sheet.fighters.map((f) => blend(f, MOMENTS.opening)),
    fight: sheet.fighters.map((f) => blend(f, MOMENTS.fight)),
    late: sheet.fighters.map((f) => blend(f, MOMENTS.late)),
    utility: utility / utilityWeight,
    read: read / readWeight,
    sniper: sheet.fighters.map((f) => f.role === 'sniper'),
    presence: {
      openAttack: sheet.fighters.map((f) => PRESENCE.openAttack[f.role]),
      openDefend: sheet.fighters.map((f) => PRESENCE.openDefend[f.role]),
      fight: sheet.fighters.map((f) => PRESENCE.fight[f.role]),
      late: sheet.fighters.map((f) => PRESENCE.late[f.role]),
      assist: sheet.fighters.map((f) => PRESENCE.assist[f.role]),
    },
    alive: [true, true, true, true, true],
    up: TEAM_SIZE,
    bank: 0,
    losses: 0,
    lines: sheet.fighters.map(() => ({
      kills: 0,
      deaths: 0,
      assists: 0,
      openings: 0,
      clutches: 0,
      multis: 0,
      rating: 0,
    })),
    roundKills: [0, 0, 0, 0, 0],
  };
}

function pickAlive(team: Prepared, presence: readonly number[], rng: Rng): number {
  const { alive } = team;
  let total = 0;
  for (let i = 0; i < TEAM_SIZE; i++) if (alive[i]) total += presence[i]!;
  let roll = rng.next() * total;
  let last = -1;
  for (let i = 0; i < TEAM_SIZE; i++) {
    if (!alive[i]) continue;
    last = i;
    roll -= presence[i]!;
    if (roll < 0) return i;
  }
  return last;
}

/** Down to the last two, rounds get slow and quiet: different players, different skills. */
const LATE = 2;

function midRound(team: Prepared): readonly number[] {
  return team.up <= LATE ? team.presence.late : team.presence.fight;
}

function duelist(team: Prepared, i: number): number {
  return (team.up <= LATE ? team.late : team.fight)[i]!;
}

function chooseBuy(team: Prepared, opts: { pistol: boolean; allIn: boolean }, rng: Rng): Buy {
  const { cost } = RULES.money;
  if (opts.pistol) return 'pistol';
  if (team.bank >= cost.full) return 'full';
  if (team.bank >= cost.half) {
    const pressing = team.losses === 0 || opts.allIn;
    if (pressing || rng.chance(0.3)) return 'half';
  }
  return 'save';
}

export interface MatchInput {
  home: TeamSheet;
  away: TeamSheet;
  map: MapId;
  seed: number;
}

export function playMatch(input: MatchInput, keepLog = false): MatchResult {
  const rng = new Rng(input.seed);
  const teams: [Prepared, Prepared] = [prepare(input.home), prepare(input.away)];
  const mapEdge = MAPS[input.map].defence;
  const firstAttackers: TeamIndex = rng.chance(0.5) ? 0 : 1;
  const score: [number, number] = [0, 0];
  const log: Round[] = [];

  let n = 0;
  let winner: TeamIndex | null = null;
  while (winner === null) {
    // Which half are we in, and is this its first or last round?
    const overtime = n >= RULES.half * 2;
    const halfLength = overtime ? RULES.overtimeHalf : RULES.half;
    const intoPhase = overtime ? n - RULES.half * 2 : n;
    const halfIndex = Math.floor(intoPhase / halfLength);
    const intoHalf = intoPhase % halfLength;
    const attackers: TeamIndex = halfIndex % 2 === 0 ? firstAttackers : other(firstAttackers);

    if (intoHalf === 0) {
      for (const t of teams) {
        t.bank = overtime ? RULES.money.cap : RULES.money.start;
        t.losses = 0;
      }
    }

    const matchPoint = Math.max(score[0], score[1]) >= RULES.toWin - 1;
    const opts = { pistol: !overtime && intoHalf === 0, allIn: matchPoint || intoHalf === halfLength - 1 };
    const round = playRound(teams, attackers, opts, mapEdge, rng, keepLog);

    score[round.winner]++;
    n++;
    if (keepLog) {
      round.score = [score[0], score[1]];
      log.push(round);
    }

    const lead = score[round.winner];
    const trail = score[other(round.winner)];
    if (n <= RULES.half * 2) {
      if (lead >= RULES.toWin) winner = round.winner;
    } else {
      // Overtime is played in blocks of six; the first to four of them wins.
      const blocksBefore = Math.floor((n - 1 - RULES.half * 2) / (RULES.overtimeHalf * 2));
      const level = RULES.half + blocksBefore * RULES.overtimeHalf;
      const suddenDeath = blocksBefore >= RULES.maxOvertimes;
      if (lead - level > RULES.overtimeHalf || (suddenDeath && lead > trail)) winner = round.winner;
    }
  }

  for (const t of teams) for (const line of t.lines) line.rating = rate(line, n);
  return { score, winner, rounds: n, lines: [teams[0].lines, teams[1].lines], log };
}

function playRound(
  teams: [Prepared, Prepared],
  attackers: TeamIndex,
  opts: { pistol: boolean; allIn: boolean },
  mapEdge: number,
  rng: Rng,
  keepLog: boolean,
): Round {
  const defenders = other(attackers);
  const att = teams[attackers];
  const def = teams[defenders];
  for (const t of teams) {
    t.alive.fill(true);
    t.roundKills.fill(0);
    t.up = TEAM_SIZE;
  }

  const buys: [Buy, Buy] = [chooseBuy(teams[0], opts, rng), chooseBuy(teams[1], opts, rng)];
  for (const i of [0, 1] as const) teams[i].bank = Math.max(0, teams[i].bank - RULES.money.cost[buys[i]]);

  const attackersRead = rng.chance(logistic(RULES.readSharpness * (att.read - def.read)));
  // Everything that stays fixed for the round, from the attackers' side.
  const roundEdge =
    RULES.gear[buys[attackers]] - RULES.gear[buys[defenders]] + (attackersRead ? RULES.read : -RULES.read);
  const utilityEdge = RULES.utilityShare * (att.utility - def.utility);

  const kills: Kill[] = [];
  let killCount = 0;
  let plantedAfter = -1;
  let fuse = 0;
  let lastKiller = -1;
  let lastKillTeam: TeamIndex | -1 = -1;
  // Set the moment a side is down to one player with enemies still up.
  const lastStand: [LastStand | null, LastStand | null] = [null, null];

  let winner: TeamIndex;
  let end: RoundEnd;

  for (;;) {
    const planted = plantedAfter >= 0;
    if (def.up === 0) {
      winner = attackers;
      end = 'elimination';
      break;
    }
    if (att.up === 0) {
      if (!planted) {
        winner = defenders;
        end = 'elimination';
      } else if (rng.chance(RULES.defuse)) {
        winner = defenders;
        end = 'defuse';
      } else {
        winner = attackers;
        end = 'detonation';
      }
      break;
    }
    if (planted) {
      // Outnumbered with the charge ticking: keep the guns for next round.
      const hopeless = def.up === 1 && att.up >= 3 && rng.chance(RULES.giveUp);
      if (fuse <= 0 || hopeless) {
        winner = attackers;
        end = 'detonation';
        break;
      }
      fuse--;
    } else {
      const hopeless = att.up === 1 && def.up >= 3 && rng.chance(RULES.giveUp);
      if (killCount >= RULES.clock || hopeless) {
        winner = defenders;
        end = 'time';
        break;
      }
      if (killCount >= 1 && rng.chance(RULES.plantBase + RULES.plantPerPlayer * (att.up - def.up))) {
        plantedAfter = killCount;
        fuse = RULES.fuse;
        continue;
      }
    }

    const opening = killCount === 0;
    const a = pickAlive(att, opening ? att.presence.openAttack : midRound(att), rng);
    const d = pickAlive(def, opening ? def.presence.openDefend : midRound(def), rng);
    let edge = roundEdge;
    edge += opening
      ? att.opening[a]! - def.opening[d]!
      : (1 - RULES.utilityShare) * (duelist(att, a) - duelist(def, d)) + utilityEdge;
    // Whoever holds the ground has the better angle: defenders first, attackers once it is planted.
    edge += planted ? RULES.hold : -(RULES.hold + mapEdge);
    edge += RULES.numbers * (att.up - def.up);
    if (lastKillTeam !== -1) edge += lastKillTeam === attackers ? -RULES.trade : RULES.trade;
    if (att.sniper[a] && buys[attackers] === 'full') edge += RULES.sniperFull;
    if (def.sniper[d] && buys[defenders] === 'full') edge -= RULES.sniperFull;

    const attackerWins = rng.chance(logistic(RULES.sharpness * edge));
    const team: TeamIndex = attackerWins ? attackers : defenders;
    const killerSide = attackerWins ? att : def;
    const victimSide = attackerWins ? def : att;
    const killer = attackerWins ? a : d;
    const victim = attackerWins ? d : a;

    killerSide.lines[killer]!.kills++;
    killerSide.roundKills[killer]!++;
    victimSide.lines[victim]!.deaths++;
    if (opening) killerSide.lines[killer]!.openings++;
    victimSide.alive[victim] = false;
    victimSide.up--;

    let assist = -1;
    if (killerSide.up > 1 && rng.chance(RULES.assist)) {
      killerSide.alive[killer] = false; // leave the killer out of the draw
      assist = pickAlive(killerSide, killerSide.presence.assist, rng);
      killerSide.alive[killer] = true;
      killerSide.lines[assist]!.assists++;
    }
    if (keepLog) {
      kills.push({
        team,
        killer,
        victim,
        assist,
        trade: lastKillTeam === other(team) && lastKiller === victim,
        afterPlant: planted,
      });
    }
    killCount++;
    lastKiller = killer;
    lastKillTeam = team;
    const losing = other(team);
    if (victimSide.up === 1 && killerSide.up >= 1 && lastStand[losing] === null) {
      lastStand[losing] = { fighter: victimSide.alive.indexOf(true), against: killerSide.up };
    }
  }

  const winners = teams[winner];
  const stand = lastStand[winner];
  const clutch = stand !== null && winners.up === 1 && end !== 'time' ? stand : null;
  if (clutch) winners.lines[clutch.fighter]!.clutches++;
  for (const t of teams) {
    for (let i = 0; i < TEAM_SIZE; i++) if (t.roundKills[i]! >= 3) t.lines[i]!.multis++;
  }

  settleMoney(teams, winner, buys, attackers, plantedAfter >= 0);
  return {
    winner,
    attackers,
    end,
    buys,
    read: attackersRead ? attackers : defenders,
    kills,
    plantedAfter,
    clutch,
    score: [0, 0],
  };
}

interface LastStand {
  fighter: number;
  against: number;
}

function settleMoney(
  teams: [Prepared, Prepared],
  winner: TeamIndex,
  buys: [Buy, Buy],
  attackers: TeamIndex,
  planted: boolean,
): void {
  const m = RULES.money;
  for (const i of [0, 1] as const) {
    const t = teams[i];
    if (i === winner) {
      t.bank += m.win;
      t.losses = 0;
    } else {
      t.bank += m.loss + m.lossStep * Math.min(3, t.losses);
      t.losses++;
    }
    if (planted && i === attackers) t.bank += m.plant;
    t.bank += (t.up / TEAM_SIZE) * m.keep * m.cost[buys[i]];
    t.bank = Math.min(m.cap, t.bank);
  }
}

/** One number for how well somebody played. An ordinary game is about 1.00. */
function rate(line: StatLine, rounds: number): number {
  const kills = line.kills / rounds;
  const survived = 1 - line.deaths / rounds;
  const extras = (line.assists * 0.25 + line.openings * 0.4 + line.clutches * 0.9 + line.multis * 0.5) / rounds;
  return Math.max(0.05, 0.85 * kills + 0.9 * survived + 1.1 * extras);
}

export function other(team: TeamIndex): TeamIndex {
  return team === 0 ? 1 : 0;
}

/**
 * A team's strength as one number: the average role rating, where each role is
 * judged on the attributes that role actually uses. Doubling every attribute
 * doubles it.
 */
export function sheetPower(sheet: TeamSheet): number {
  let sum = 0;
  for (const f of sheet.fighters) sum += Math.log(roleRating(f, f.role));
  return Math.exp(sum / sheet.fighters.length);
}

export function roleRating(attributes: Attributes, role: RoleId): number {
  const w = ROLES[role].weights;
  let sum = 0;
  for (const a of ATTRIBUTES) sum += w[a] * Math.log(attributes[a]);
  return Math.exp(sum);
}
