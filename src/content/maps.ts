/** Maps in the fictional shooter the league plays ("Breachline"). */
export interface MapDef {
  name: string;
  blurb: string;
  /** Positive favours defenders. Kept small so sides matter without deciding games. */
  defence: number;
  /** Callouts, used by the commentary. */
  spots: readonly string[];
}

export const MAPS = {
  saltworks: {
    name: 'Saltworks',
    blurb: 'Evaporation ponds and long white sightlines.',
    defence: 0.03,
    spots: ['the ponds', 'conveyor', 'pump house', 'the salt stacks', 'lower pipes'],
  },
  nightmarket: {
    name: 'Night Market',
    blurb: 'Tarps, neon, and a noodle cart everybody hides behind.',
    defence: -0.02,
    spots: ['the noodle cart', 'tarp alley', 'the arcade', 'fish stalls', 'rooftops'],
  },
  glasshouse: {
    name: 'Glasshouse',
    blurb: 'A botanical garden where every wall can be shot through.',
    defence: 0.0,
    spots: ['palm room', 'the catwalk', 'orchids', 'boiler', 'the pond bridge'],
  },
  drydock: {
    name: 'Dry Dock',
    blurb: 'Half a ship, two cranes, no cover.',
    defence: 0.05,
    spots: ['the hull', 'crane two', 'paint shop', 'the keel', 'the gangway'],
  },
  observatory: {
    name: 'Observatory',
    blurb: 'Snow, a dome, and one very contested staircase.',
    defence: 0.02,
    spots: ['the dome', 'spiral stairs', 'the lens lab', 'the cable car', 'generator'],
  },
  tramline: {
    name: 'Tramline',
    blurb: 'The tram still runs. Mind it.',
    defence: -0.03,
    spots: ['the platform', 'ticket hall', 'the tram', 'the underpass', 'cafe'],
  },
} as const satisfies Record<string, MapDef>;

export type MapId = keyof typeof MAPS;
export const MAP_IDS = Object.keys(MAPS) as MapId[];
