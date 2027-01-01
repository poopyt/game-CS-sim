/** The ladder, bottom to top. Each league has three divisions. */
export interface LeagueDef {
  name: string;
  /** Teams in a group, us included. Early groups are small so seasons are quick. */
  teams: 4 | 6 | 8;
  blurb: string;
}

export const LEAGUES = [
  { name: 'Back-Room LAN', teams: 4, blurb: 'Folding tables, one power strip, warm soda.' },
  { name: 'Open Ladder', teams: 6, blurb: 'Anyone can sign up. Almost everyone has.' },
  { name: 'City Circuit', teams: 8, blurb: 'A rented hall and an actual bracket on the wall.' },
  { name: 'Regional League', teams: 8, blurb: 'Jerseys that match. Mostly.' },
  { name: 'National League', teams: 8, blurb: 'Somebody asks for an autograph.' },
  { name: 'Contender Series', teams: 8, blurb: 'Everyone here was the best team back home.' },
  { name: 'Continental League', teams: 8, blurb: 'Jet lag, hotel scrims, real analysts.' },
  { name: 'Premier Circuit', teams: 8, blurb: 'Sold-out arenas and zero easy maps.' },
  { name: 'Grand Tour', teams: 8, blurb: 'Nine cities. The same eight teams left standing.' },
  { name: 'World League', teams: 8, blurb: 'There is no league above this one.' },
] as const satisfies readonly LeagueDef[];

export const DIVISIONS = 3;
/** Ranks with a name of their own. Past this the ladder goes on for ever. */
export const NAMED_RANKS = LEAGUES.length * DIVISIONS;

export function leagueAt(rank: number): LeagueDef {
  return LEAGUES[Math.min(LEAGUES.length - 1, Math.floor(rank / DIVISIONS))] as LeagueDef;
}

export function rankName(rank: number): string {
  if (rank >= NAMED_RANKS) return `World League +${rank - NAMED_RANKS + 1}`;
  return `${leagueAt(rank).name} ${['III', 'II', 'I'][rank % DIVISIONS]}`;
}
