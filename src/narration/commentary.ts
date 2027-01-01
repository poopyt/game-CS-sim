import { MAPS, type MapId } from '../content/maps.ts';
import { PLANS } from '../content/plans.ts';
import { STAT_IDS, STATS, type StatId } from '../content/stats.ts';
import { mixSeed, Rng, type Kill, type MatchResult, type Round, type TeamSheet } from '../engine/index.ts';

/**
 * Turns what the simulator recorded into words. It only reads the match log, so
 * swapping text for a 2D replay later means replacing this file, not the game.
 *
 * Wording has its own dice, seeded by the match, so a replay reads the same
 * every time and choosing a phrase can never change a result.
 */
export interface Line {
  text: string;
  /** Whose good news this is, from the home team's side. */
  side: 'us' | 'them' | 'neutral';
  /** The stat that decided it, if it was a duel. */
  check: StatId | null;
}

export interface RoundStory {
  lines: Line[];
  /** One line to remember the round by. */
  summary: string;
}

export interface Told {
  home: TeamSheet;
  away: TeamSheet;
  map: MapId;
  seed: number;
}

/** {k} is the killer, {v} the victim, {s} a spot on the map. What is said depends on the stat that won it. */
const KILL: Record<StatId, readonly string[]> = {
  attack: [
    '{k} out-aims {v} at {s}',
    '{k} takes {s} off {v}',
    '{k} pushes {s}, {v} is down',
    '{k} walks right over {v}',
    '{k} clears {s}. That was {v}',
  ],
  defense: [
    '{k} holds {s}, {v} falls',
    '{v} swings, {k} was waiting',
    '{v} walks into {k} at {s}',
    '{k} shuts the door on {v}',
    'No way past {k} for {v}',
  ],
  reaction: [
    '{k} shoots first, {v} drops',
    '{k} is faster than {v}',
    '{v} blinks. {k} does not',
    '{k} snaps onto {v} at {s}',
    '{v} never saw {k}',
  ],
  tactics: [
    '{k} gets {v} through the smoke',
    '{k} flanks {v} at {s}',
    'Good call: {k} was already behind {v}',
    '{v} rotates straight into {k}',
    'A flash at {s}, and {k} has {v}',
  ],
  nerve: [
    '{k} waits, {v} does not',
    '{k} keeps calm and drops {v}',
    '{v} panics, {k} does not',
    '{k} lets {v} come closer. Mistake',
    'Ice cold: {k} on {v}',
  ],
};

const OPENING = ['{k} opens on {v} at {s}', 'First blood: {k} over {v}', '{k} lands the first shot on {v}'];

const TRADE = ['{k} trades it back on {v}', '{k} gets revenge on {v}', 'Instant answer: {k} on {v}'];

const PLANT = ['Charge is down near {s}', 'Planted by {s}. Clock is ticking', 'It goes down at {s}'];

/** Said last, unless the last duel already ended the round. */
const LAST: Record<Exclude<Round['end'], 'elimination'>, readonly string[]> = {
  detonation: ['The charge goes off', 'Too late. The charge goes off', 'Nobody gets to the charge in time'],
  defuse: ['The charge is defused', 'Defused, with a second to spare', 'A steady hand, and it is defused'],
  time: ['Time is up. No charge, no round', 'The clock runs out on the attack', 'Out of time. The defense holds'],
};

/** The same in two words, for the list of rounds. */
const ENDINGS: Record<Round['end'], string> = {
  elimination: 'wiped out',
  detonation: 'charge goes off',
  defuse: 'defused',
  time: 'out of time',
};

export function tellRound(match: Told, round: Round, index: number): RoundStory {
  const rng = new Rng(mixSeed(match.seed, 77, index));
  const spots = MAPS[match.map].spots;
  const teams = [match.home, match.away] as const;
  const name = (team: 0 | 1, i: number) => teams[team].fighters[i]!.handle;
  const sideOf = (team: 0 | 1): Line['side'] => (team === 0 ? 'us' : 'them');
  const say = (templates: readonly string[], k = '', v = '') =>
    rng.pick(templates).replace('{k}', k).replace('{v}', v).replace('{s}', rng.pick(spots));

  const lines: Line[] = [];
  const plant = () => lines.push({ text: say(PLANT), side: sideOf(round.attackers), check: null });

  round.kills.forEach((kill, i) => {
    if (round.plantedAfter === i) plant();
    const killer = name(kill.team, kill.killer);
    const victim = name(kill.team === 0 ? 1 : 0, kill.victim);
    const templates = templatesFor(kill, i, rng);
    lines.push({ text: say(templates, killer, victim), side: sideOf(kill.team), check: kill.check });
  });
  if (round.plantedAfter === round.kills.length) plant();
  if (round.end !== 'elimination') lines.push({ text: say(LAST[round.end]), side: sideOf(round.winner), check: null });

  const hero = heroOf(round);
  return { lines, summary: hero ? name(round.winner, hero.fighter) + ' ' + hero.feat : ENDINGS[round.end] };
}

/** Mostly how it was won. Openings and trades get a line of their own now and then. */
function templatesFor(kill: Kill, index: number, rng: Rng): readonly string[] {
  if (index === 0 && rng.chance(0.4)) return OPENING;
  if (kill.trade && rng.chance(0.5)) return TRADE;
  return KILL[kill.check];
}

/** The winner's standout moment: a clutch first, then the biggest haul of kills. */
function heroOf(round: Round): { fighter: number; feat: string } | null {
  if (round.clutch && round.clutch.against >= 2) {
    return { fighter: round.clutch.fighter, feat: 'wins it 1 v ' + round.clutch.against };
  }
  const haul = [0, 0, 0, 0, 0];
  for (const k of round.kills) if (k.team === round.winner) haul[k.killer]!++;
  const best = Math.max(...haul);
  if (best >= 5) return { fighter: haul.indexOf(best), feat: 'aces them all' };
  if (best >= 3) return { fighter: haul.indexOf(best), feat: 'gets ' + best };
  if (round.clutch) return { fighter: round.clutch.fighter, feat: 'wins the last duel' };
  return null;
}

/** Where a match was won and where it was lost: the one thing to take into the next. */
export function tellChecks(checks: MatchResult['checks']): string {
  const lead = (stat: StatId) => checks[stat][0] - checks[stat][1];
  const sorted = [...STAT_IDS].sort((a, b) => lead(b) - lead(a));
  const best = sorted[0]!;
  const worst = sorted.at(-1)!;
  const score = (stat: StatId) => STATS[stat].name + ' ' + checks[stat].join('-');
  const parts = [];
  if (lead(best) > 0) parts.push('Strongest in ' + score(best) + '.');
  if (lead(worst) < 0) parts.push('Weakest in ' + score(worst) + '.');
  return parts.join(' ') || 'Level in every department.';
}

/** "Reaction", or "Attack and Defense" for a straight fight. */
export function checkName(check: (typeof PLANS)[keyof typeof PLANS]['check']): string {
  return check === 'fight' ? STATS.attack.name + ' and ' + STATS.defense.name : STATS[check].name;
}
