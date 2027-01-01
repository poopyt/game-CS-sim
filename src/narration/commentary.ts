import { MAPS, type MapId } from '../content/maps.ts';
import { mixSeed, Rng, type Kill, type Round, type TeamSheet } from '../engine/index.ts';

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

/** {k} is the killer, {v} the victim, {s} a spot on the map. */
const OPENING = [
  '{k} opens on {v} at {s}',
  'First blood: {k} over {v}',
  '{k} catches {v} peeking',
  '{v} walks into {k} at {s}',
  '{k} lands the first shot on {v}',
];

const KILL = [
  '{k} drops {v}',
  '{k} finds {v}',
  '{k} out-aims {v}',
  '{k} clears {s}, {v} down',
  '{k} gets {v} through the smoke',
  '{v} never saw {k}',
  '{k} takes {s} off {v}',
  '{k} wins the duel with {v}',
  '{v} swings, {k} was waiting',
];

const TRADE = ['{k} trades it back on {v}', '{k} gets revenge on {v}', 'Instant answer: {k} on {v}'];

const HOLD = [
  '{k} holds the charge, {v} falls',
  '{k} picks {v} off from {s}',
  '{v} gets close. {k} says no',
];

const RETAKE = ['{k} breaks in, {v} is gone', '{k} retakes {s} from {v}', '{k} clears {v} off the charge'];

const PLANT = ['Charge is down near {s}', 'Planted by {s}. Clock is ticking', 'They get it down at {s}'];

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
  const plant = () => lines.push({ text: say(PLANT), side: sideOf(round.attackers) });

  round.kills.forEach((kill, i) => {
    if (round.plantedAfter === i) plant();
    const killer = name(kill.team, kill.killer);
    const victim = name(kill.team === 0 ? 1 : 0, kill.victim);
    lines.push({ text: say(templatesFor(kill, i, round), killer, victim), side: sideOf(kill.team) });
  });
  if (round.plantedAfter === round.kills.length) plant();

  const hero = heroOf(round);
  return { lines, summary: hero ? name(round.winner, hero.fighter) + ' ' + hero.feat : ENDINGS[round.end] };
}

function templatesFor(kill: Kill, index: number, round: Round): readonly string[] {
  if (index === 0) return OPENING;
  if (kill.trade) return TRADE;
  if (kill.afterPlant) return kill.team === round.attackers ? HOLD : RETAKE;
  return KILL;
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
