import { MAPS, type MapId } from '../content/maps.ts';
import { CHECKS, PLANS, type Check, type PlanId } from '../content/plans.ts';
import { ROLES, type RoleId } from '../content/roles.ts';
import { eachStat, STAT_IDS, type StatId, type Stats } from '../content/stats.ts';
import { logistic } from './curves.ts';
import { Rng } from './rng.ts';

/**
 * The match simulator: two five-player teams, attack and defend, first to 13.
 *
 * It is the only thing in the game that decides who wins. Watching live, being
 * offline for a day and the simulated players all run this same code, so a
 * result can always be replayed in full from (teams, map, seed).
 *
 * Every kill is a check of one stat: ours against theirs. The moment in the
 * round and the two game plans decide which stat that is, so a team wins by
 * being better where the match is actually played.
 */

export interface Fighter {
  handle: string;
  role: RoleId;
  stats: Stats;
}

export interface TeamSheet {
  name: string;
  tag: string;
  plan: PlanId;
  /** They set the tempo: their plan decides more of the match. */
  tempo: boolean;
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
  /** The stat that decided it, as the winner would put it. */
  check: StatId;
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
  /** How many checks of each stat the home team won and lost. */
  checks: Record<StatId, [number, number]>;
  /** Round-by-round detail. Empty unless it was asked for. */
  log: Round[];
}

export const TEAM_SIZE = 5;

/** Bump when a rule below changes, or how strong opponents are, or how long a round takes, so a match saved half-way is replayed, not misreported. */
export const SIM_VERSION = 4;

const RULES = {
  half: 12,
  toWin: 13,
  overtimeHalf: 3,
  maxOvertimes: 4,

  /** What one stat point is worth in a duel. The edges below are on the same scale. */
  perPoint: 0.036,
  hold: 0.24,
  numbers: 0.085,
  trade: 0.175,
  sniperFull: 0.085,
  gear: { pistol: -0.25, save: -0.77, half: -0.32, full: 0 } satisfies Record<Buy, number>,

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

const TACTICS = CHECKS.indexOf('tactics');

/**
 * How often each moment of a round checks each of the four, before any game
 * plan. Tuned so that over a whole match all five stats matter equally, which
 * is what keeps Power an honest number. A test holds it to that.
 */
const MOMENTS = {
  opening: [0.48, 0.44, 0.08, 0],
  middle: [0.66, 0.08, 0.22, 0.04],
  late: [0.44, 0.02, 0.06, 0.48],
} as const satisfies Record<string, readonly number[]>;

/** Share of all checks a game plan pulls onto its own stat. Attackers set the pace. */
const PLAN_PULL = { attack: 0.35, defense: 0.15 } as const;
const TEMPO_PULL = { attack: 0.45, defense: 0.25 } as const;

export function planPull(sheet: Pick<TeamSheet, 'tempo'>): { attack: number; defense: number } {
  return sheet.tempo ? TEMPO_PULL : PLAN_PULL;
}

/** Share of all checks that go to whatever this version of Breachline favours. */
export const PATCH_PULL = 0.12;

/** Who tends to be standing there when shots are fired, whatever the check is about. */
const EXPOSED: Record<RoleId, number> = { entry: 1.3, sniper: 1.4, support: 0.8, lurker: 0.9, captain: 0.6 };
const HELPFUL: Record<RoleId, number> = { entry: 1, sniper: 0.6, support: 2.4, lurker: 0.7, captain: 1.3 };

interface Prepared {
  /** stats[check][i], on the attacking side and on the defending side. */
  attack: number[][];
  defense: number[][];
  /** Tactics are a team effort: one number for all five. */
  tactics: number;
  /** Who steps up for each kind of check, on each side. */
  attackPresence: number[][];
  defensePresence: number[][];
  helpful: number[];
  sniper: boolean[];
  alive: boolean[];
  up: number;
  bank: number;
  losses: number;
  lines: StatLine[];
  roundKills: number[];
}

function prepare(sheet: TeamSheet): Prepared {
  const { fighters } = sheet;
  if (fighters.length !== TEAM_SIZE) throw new Error(`${sheet.name} needs ${TEAM_SIZE} players`);
  const values = (stat: StatId) => fighters.map((f) => f.stats[stat]);
  const presence = (stat: StatId) => fighters.map((f) => ROLES[f.role].weights[stat]);
  const exposed = fighters.map((f) => EXPOSED[f.role]);
  const shared = [[], values('reaction'), [], values('nerve')];
  const sharedPresence = [[], presence('reaction'), exposed, presence('nerve')];
  return {
    attack: [values('attack'), ...shared.slice(1)],
    defense: [values('defense'), ...shared.slice(1)],
    tactics: teamStat(sheet, 'tactics'),
    attackPresence: [presence('attack'), ...sharedPresence.slice(1)],
    defensePresence: [presence('defense'), ...sharedPresence.slice(1)],
    helpful: fighters.map((f) => HELPFUL[f.role]),
    sniper: fighters.map((f) => f.role === 'sniper'),
    alive: [true, true, true, true, true],
    up: TEAM_SIZE,
    bank: 0,
    losses: 0,
    lines: fighters.map(() => ({ kills: 0, deaths: 0, assists: 0, openings: 0, clutches: 0, multis: 0, rating: 0 })),
    roundKills: [0, 0, 0, 0, 0],
  };
}

/** The mix of checks for one side of the map: [opening, middle, late], each over the four kinds. */
function mixFor(attackers: TeamSheet, defenders: TeamSheet, favours: Check | null): number[][] {
  const patch = favours === null ? 0 : PATCH_PULL;
  const pace = planPull(attackers).attack;
  const answer = planPull(defenders).defense;
  const rest = 1 - pace - answer - patch;
  return [MOMENTS.opening, MOMENTS.middle, MOMENTS.late].map((moment) => {
    const mix = moment.map((share) => rest * share);
    mix[CHECKS.indexOf(PLANS[attackers.plan].check)]! += pace;
    mix[CHECKS.indexOf(PLANS[defenders.plan].check)]! += answer;
    if (favours !== null) mix[CHECKS.indexOf(favours)]! += patch;
    return mix;
  });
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
  /** The check this version of Breachline brings up more often, if any. */
  favours: Check | null;
  seed: number;
}

export function playMatch(input: MatchInput, keepLog = false): MatchResult {
  const { home, away } = input;
  const rng = new Rng(input.seed);
  const teams: [Prepared, Prepared] = [prepare(home), prepare(away)];
  const mixes = [mixFor(home, away, input.favours), mixFor(away, home, input.favours)] as const;
  const mapEdge = MAPS[input.map].defense;
  const firstAttackers: TeamIndex = rng.chance(0.5) ? 0 : 1;
  const score: [number, number] = [0, 0];
  const checks = noChecks();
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
    const round = playRound(teams, attackers, mixes[attackers], opts, mapEdge, rng, checks, keepLog);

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
  return { score, winner, rounds: n, lines: [teams[0].lines, teams[1].lines], checks, log };
}

function playRound(
  teams: [Prepared, Prepared],
  attackers: TeamIndex,
  mix: number[][],
  opts: { pistol: boolean; allIn: boolean },
  mapEdge: number,
  rng: Rng,
  checks: MatchResult['checks'],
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
  const gearEdge = RULES.gear[buys[attackers]] - RULES.gear[buys[defenders]];
  const tacticsEdge = RULES.perPoint * (att.tactics - def.tactics);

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
    const moment = opening ? 0 : Math.min(att.up, def.up) <= 2 ? 2 : 1;
    const check = rng.weighted(mix[moment]!);
    const a = pickAlive(att, att.attackPresence[check]!, rng);
    const d = pickAlive(def, def.defensePresence[check]!, rng);

    let edge = gearEdge;
    edge += check === TACTICS ? tacticsEdge : RULES.perPoint * (att.attack[check]![a]! - def.defense[check]![d]!);
    // Whoever holds the ground has the better angle: defenders first, attackers once it is planted.
    edge += planted ? RULES.hold : -(RULES.hold + mapEdge);
    edge += RULES.numbers * (att.up - def.up);
    if (lastKillTeam !== -1) edge += lastKillTeam === attackers ? -RULES.trade : RULES.trade;
    if (att.sniper[a] && buys[attackers] === 'full') edge += RULES.sniperFull;
    if (def.sniper[d] && buys[defenders] === 'full') edge -= RULES.sniperFull;

    const attackerWins = rng.chance(logistic(edge));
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
    // Attacking, our fights are a check of our Attack; defending, of our Defense.
    checks[statFor(check, attackers === 0)][team === 0 ? 0 : 1]++;

    let assist = -1;
    if (killerSide.up > 1 && rng.chance(RULES.assist)) {
      killerSide.alive[killer] = false; // leave the killer out of the draw
      assist = pickAlive(killerSide, killerSide.helpful, rng);
      killerSide.alive[killer] = true;
      killerSide.lines[assist]!.assists++;
    }
    if (keepLog) {
      kills.push({
        team,
        killer,
        victim,
        assist,
        check: statFor(check, attackerWins),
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
  return { winner, attackers, end, buys, kills, plantedAfter, clutch, score: [0, 0] };
}

interface LastStand {
  fighter: number;
  against: number;
}

/** How many checks of each stat the home team has won and lost over some rounds. */
export function tallyChecks(rounds: readonly Round[]): MatchResult['checks'] {
  const tally = noChecks();
  for (const { kills, attackers } of rounds) {
    for (const { team, check } of kills) {
      const fight = check === 'attack' || check === 'defense';
      const stat = fight ? (attackers === 0 ? 'attack' : 'defense') : check;
      tally[stat][team]++;
    }
  }
  return tally;
}

function noChecks(): MatchResult['checks'] {
  return Object.fromEntries(STAT_IDS.map((stat) => [stat, [0, 0]])) as unknown as MatchResult['checks'];
}

/** The stat behind a check, for a team on the given side of the map. */
function statFor(check: number, attacking: boolean): StatId {
  const kind = CHECKS[check]!;
  return kind === 'fight' ? (attacking ? 'attack' : 'defense') : kind;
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

// --- Adding a team up ------------------------------------------------------

/** What a stat comes to for the whole team: each position carries its share of it. */
export function teamStat(sheet: TeamSheet, stat: StatId): number {
  let sum = 0;
  for (const f of sheet.fighters) sum += ROLES[f.role].weights[stat] * f.stats[stat];
  return sum;
}

export function teamStats(sheet: TeamSheet): Stats {
  return eachStat((stat) => teamStat(sheet, stat));
}

/** Power is the five team stats added up, which is the same as the five players added up. */
export function sheetPower(sheet: TeamSheet): number {
  let sum = 0;
  for (const stat of STAT_IDS) sum += teamStat(sheet, stat);
  return sum;
}

/** How good a set of stats is in a position. */
export function roleRating(stats: Stats, role: RoleId): number {
  const w = ROLES[role].weights;
  let sum = 0;
  for (const stat of STAT_IDS) sum += w[stat] * stats[stat];
  return sum;
}
