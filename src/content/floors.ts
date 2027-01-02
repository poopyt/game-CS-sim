import type { MapId, MAPS } from './maps.ts';

/**
 * The maps of Breachline from above, for the picture of the match. Nothing in
 * here decides a result: the match is played first and then acted out on them.
 *
 * Distances are in steps. Every map is as big as the picture: 64 wide, 30 high.
 */
export const FIELD = { width: 64, height: 30 } as const;

/** A place on a map: steps from the left, steps from the top. */
export type Spot = readonly [x: number, y: number];

/**
 * What maps are built from. Tall things stop people and bullets, low ones only
 * people. Flat ones are for looks, and so are those above everybody's head.
 */
export interface PieceDef {
  is: 'tall' | 'low' | 'flat' | 'above';
  /** Round ones fill the box they are given, and the bow of a ship points to the left. */
  shape?: 'round' | 'bow';
}

export const PIECES = {
  wall: { is: 'tall' },
  brick: { is: 'tall' },
  roof: { is: 'tall' },
  container: { is: 'tall' },
  column: { is: 'tall', shape: 'round' },
  tank: { is: 'tall', shape: 'round' },
  salt: { is: 'tall', shape: 'round' },
  cart: { is: 'tall', shape: 'round' },
  arcade: { is: 'tall' },
  hedge: { is: 'tall' },
  hull: { is: 'tall', shape: 'bow' },
  tram: { is: 'tall' },
  truck: { is: 'tall' },
  cabin: { is: 'tall' },

  crate: { is: 'low' },
  barrel: { is: 'low', shape: 'round' },
  machine: { is: 'low' },
  belt: { is: 'low' },
  pipes: { is: 'low' },
  rail: { is: 'low' },
  glass: { is: 'low' },
  pond: { is: 'low' },
  stall: { is: 'low' },
  plants: { is: 'low' },
  planter: { is: 'low', shape: 'round' },
  table: { is: 'low', shape: 'round' },
  counter: { is: 'low' },
  bench: { is: 'low' },
  beam: { is: 'low' },
  car: { is: 'low' },
  trunk: { is: 'low', shape: 'round' },
  snowdrift: { is: 'low', shape: 'round' },

  slab: { is: 'flat' },
  indoors: { is: 'flat' },
  deck: { is: 'flat' },
  basin: { is: 'flat' },
  grating: { is: 'flat' },
  planks: { is: 'flat' },
  stairs: { is: 'flat' },
  spiral: { is: 'flat', shape: 'round' },
  tracks: { is: 'flat' },
  ribs: { is: 'flat' },
  plate: { is: 'flat' },
  lane: { is: 'flat' },
  line: { is: 'flat' },
  zebra: { is: 'flat' },
  drain: { is: 'flat' },
  blanket: { is: 'flat' },
  trail: { is: 'flat' },
  spill: { is: 'flat', shape: 'round' },
  light: { is: 'flat', shape: 'round' },

  tarp: { is: 'above' },
  parasol: { is: 'above', shape: 'round' },
  bulbs: { is: 'above' },
  fronds: { is: 'above', shape: 'round' },
  pine: { is: 'above', shape: 'round' },
  walkway: { is: 'above' },
  gantry: { is: 'above' },
  jib: { is: 'above' },
  cable: { is: 'above' },
  tunnel: { is: 'above' },
  telescope: { is: 'above' },
} as const satisfies Record<string, PieceDef>;
export type PieceId = keyof typeof PIECES;

/** What it is, its left and top edge, its width and height, and how far it is turned around its middle, in degrees. */
export type Piece = readonly [what: PieceId, x: number, y: number, width: number, height: number, turn?: number];

export interface Floor<Callout extends string = string> {
  /** What everybody walks on. */
  ground: 'concrete' | 'cobbles' | 'tiles' | 'steel' | 'snow' | 'asphalt';
  /** Where the attackers and the defenders start a round. */
  attack: Spot;
  defend: Spot;
  /** Where the charge can go down. */
  sites: { A: Spot; B: Spot };
  /** Where the places are that the commentary talks about. */
  spots: Record<Callout, Spot>;
  /** Later ones are drawn on top of earlier ones, within the same height. */
  pieces: readonly Piece[];
}

/** The wall around every map. The one at the top is thicker, because the clock hangs there. */
const EDGE: Piece[] = [
  ['wall', -4, -4, 72, 6.4],
  ['wall', -4, 28.8, 72, 6],
  ['wall', -4, -4, 5.2, 40],
  ['wall', 62.8, -4, 5.2, 40],
];

/** A round wall with doors in it, from straight pieces. Doors are given as from and to, clockwise in degrees from the right. */
function ring(x: number, y: number, radius: number, thick: number, doors: [number, number][]): Piece[] {
  const parts = 20;
  const length = 2 * radius * Math.tan(Math.PI / parts) + 0.1;
  return Array.from({ length: parts }, (_, i) => (i + 0.5) * (360 / parts))
    .filter((angle) => !doors.some(([from, to]) => angle > from && angle < to))
    .map((angle) => {
      const a = (angle * Math.PI) / 180;
      return ['wall', x + Math.cos(a) * radius - length / 2, y + Math.sin(a) * radius - thick / 2, length, thick, angle + 90];
    });
}

export const FLOORS: { [M in MapId]: Floor<(typeof MAPS)[M]['spots'][number]> } = {
  saltworks: {
    ground: 'concrete',
    attack: [4.5, 15.5],
    defend: [59.5, 14.8],
    sites: { A: [48.8, 9.4], B: [50, 24.2] },
    spots: {
      'the ponds': [27.3, 15.5],
      conveyor: [29, 6.6],
      'pump house': [49.6, 23],
      'the salt stacks': [48.6, 8.6],
      'lower pipes': [27.4, 25.6],
    },
    pieces: [
      ...EDGE,
      ['indoors', 41.6, 19, 16.4, 9.8],
      ['lane', 14.4, 14.3, 25.8, 2.4],
      ['line', 2.6, 14, 6.4, 0.24],
      ['line', 2.6, 17, 6.4, 0.24],
      ['spill', 39.6, 1.6, 9, 9],
      ['spill', 49.4, 1.4, 8.6, 7.6],
      ['spill', 48, 9, 9.4, 9],
      ['drain', 14.2, 9.6, 0.7, 12],
      ['drain', 60.6, 4, 0.7, 7],
      // The start, with three ways out.
      ['roof', 9.4, 7.6, 3.6, 5.2],
      ['roof', 9.4, 18, 3.6, 5.2],
      // Four ponds and the dikes between them.
      ['pond', 16.4, 9.2, 9.6, 5],
      ['pond', 28.6, 9.2, 9.6, 5],
      ['pond', 16.4, 16.8, 9.6, 5],
      ['pond', 28.6, 16.8, 9.6, 5],
      // The belt that feeds the stacks.
      ['belt', 18.4, 3.1, 21.4, 1.7],
      ['salt', 41.2, 3.2, 5.6, 5.6],
      ['salt', 51.4, 2.8, 4.8, 4.8],
      ['salt', 50.2, 10.9, 5.2, 5.2],
      ['barrel', 57.6, 8.6, 1.5, 1.5],
      ['barrel', 58.6, 9.9, 1.5, 1.5],
      ['container', 40.6, 12.4, 5.6, 2.5],
      // The pump house.
      ['wall', 41, 18.4, 1.1, 3.4],
      ['wall', 41, 25.4, 1.1, 3.6],
      ['wall', 41, 18.4, 5.6, 1.1],
      ['wall', 50.4, 18.4, 8, 1.1],
      ['wall', 57.3, 18.4, 1.1, 3.4],
      ['wall', 57.3, 25.4, 1.1, 3.6],
      ['machine', 44.3, 21.4, 2.8, 2.4],
      ['machine', 53, 21.2, 2.6, 2],
      ['machine', 52.6, 26.2, 3.8, 2.2],
      // Two long pipes along the lower lane.
      ['pipes', 15, 24.7, 11, 1.5],
      ['pipes', 29.2, 24.7, 9, 1.5],
      ['crate', 3, 25.4, 1.9, 1.9],
      ['crate', 1.5, 2.7, 1.9, 1.9],
      ['crate', 3.6, 2.7, 1.9, 1.9],
      ['truck', 58.8, 20.4, 2.9, 7],
    ],
  },

  nightmarket: {
    ground: 'cobbles',
    attack: [5, 23.5],
    defend: [59.6, 15.2],
    sites: { A: [49, 8.4], B: [49.5, 24] },
    spots: {
      'the noodle cart': [32, 15.4],
      'tarp alley': [22, 8.2],
      'the arcade': [48.6, 8],
      'fish stalls': [49.4, 23.4],
      rooftops: [28.5, 25],
    },
    pieces: [
      ...EDGE,
      ['indoors', 42, 2.4, 15, 10.6],
      ['slab', 19, 21.4, 19, 7.4],
      ['stairs', 16.4, 23.4, 2.8, 4],
      ['stairs', 37.8, 23.4, 2.8, 4],
      // Houses on both sides of the alley.
      ['roof', 10, 2, 22, 4.4],
      ['roof', 10, 10.2, 12.4, 6],
      ['roof', 10, 21.2, 4, 7.8],
      // Low walls around the rooftops.
      ['rail', 19, 21, 8, 0.7],
      ['rail', 31, 21, 7.4, 0.7],
      ['machine', 22, 24.4, 2.6, 2],
      ['tank', 32.2, 23.8, 3, 3],
      // The square, and what everybody hides behind.
      ['cart', 30, 13.4, 4, 4],
      ['bench', 27.2, 12, 2.2, 0.9],
      ['bench', 34.8, 18, 2.2, 0.9],
      // The arcade.
      ['wall', 41.4, 2, 1.1, 3.4],
      ['wall', 41.4, 9.2, 1.1, 4.4],
      ['wall', 41.4, 12.5, 6.2, 1.1],
      ['wall', 51.6, 12.5, 6, 1.1],
      ['wall', 56.5, 2, 1.1, 3.6],
      ['wall', 56.5, 9.4, 1.1, 4.2],
      ['arcade', 45, 4.2, 6.4, 1.5],
      ['arcade', 52.6, 7.4, 1.5, 3.6],
      ['arcade', 45, 10.8, 2.2, 1.4],
      // Fish on ice.
      ['stall', 43.4, 18.4, 5, 1.8],
      ['stall', 51.2, 18.4, 5, 1.8],
      ['stall', 43.4, 26.2, 5, 1.8],
      ['stall', 52.6, 25.8, 4, 1.8],
      ['stall', 43, 21.6, 1.8, 3],
      ['crate', 57.4, 21.2, 1.7, 1.7],
      ['crate', 3.4, 12.4, 2, 2],
      ['crate', 5.2, 14, 1.7, 1.7],
      ['barrel', 36.6, 9.4, 1.5, 1.5],
      ['tarp', 12.6, 6.2, 5.4, 4.2],
      ['tarp', 19.6, 6.2, 5.4, 4.2],
      ['tarp', 26.4, 6.2, 5.2, 4.2],
      ['blanket', 15.6, 17.6, 2.6, 1.7],
      ['blanket', 20, 17.8, 2.2, 1.6],
      ['blanket', 38.6, 12.2, 1.7, 2.4],
      ['bulbs', 22.6, 11.6, 18.6, 0.6, 7],
      ['bulbs', 22.6, 19.2, 18.6, 0.6, -6],
      ['bulbs', 41.6, 15.4, 16, 0.6, 2],
      ['bulbs', 1.4, 18.6, 9, 0.6, -5],
      ['light', 22, 5.4, 20, 20],
      ['light', 40, -1, 18, 18],
      ['light', 40, 14, 18, 18],
      ['light', -3, 14, 18, 18],
      ['light', 54, 9, 13, 13],
      ['light', 12, 2, 13, 13],
    ],
  },

  glasshouse: {
    ground: 'tiles',
    attack: [4.5, 15.6],
    defend: [59.6, 15.4],
    sites: { A: [50.8, 9], B: [50.4, 22.6] },
    spots: {
      'palm room': [50.2, 7.4],
      'the catwalk': [27.5, 26.2],
      orchids: [50, 23],
      boiler: [15.4, 6.6],
      'the pond bridge': [31, 14.6],
    },
    pieces: [
      ...EDGE,
      ['grating', 14, 24.2, 27, 3.8],
      ['planks', 23.4, 13, 15.2, 3.2],
      // The boiler room is the only one built of brick.
      ['brick', 9.6, 10.2, 4, 1.1],
      ['brick', 17.4, 10.2, 4.4, 1.1],
      ['brick', 20.7, 2, 1.1, 2.6],
      ['brick', 20.7, 8.2, 1.1, 3.1],
      ['brick', 9.6, 2, 1.1, 9.3],
      ['tank', 12, 4, 4.2, 4.2],
      ['pipes', 16.8, 3, 3.6, 1.2],
      // A pond, cut in two by the bridge.
      ['pond', 23.4, 7.4, 15.2, 5.6],
      ['pond', 23.4, 16.2, 15.2, 5],
      ['hedge', 9.6, 19.4, 7.4, 1.8],
      ['hedge', 9.6, 24.2, 1.8, 4.8],
      ['glass', 20.6, 14, 0.5, 7.4],
      ['glass', 14, 23.5, 11, 0.5],
      ['glass', 30, 23.5, 11, 0.5],
      // The palm room.
      ['glass', 42.2, 2, 0.5, 3.4],
      ['glass', 42.2, 9.2, 0.5, 4.2],
      ['glass', 42.2, 12.9, 6.4, 0.5],
      ['glass', 52.6, 12.9, 10.4, 0.5],
      ['planter', 44.8, 3.8, 2.6, 2.6],
      ['planter', 54.2, 3.6, 2.8, 2.8],
      ['planter', 45.2, 9.6, 2.2, 2.2],
      ['planter', 55.4, 9.2, 2.4, 2.4],
      // The orchids, in rows.
      ['glass', 42.2, 17.6, 0.5, 3.6],
      ['glass', 42.2, 25, 0.5, 4],
      ['glass', 42.2, 17.6, 5.4, 0.5],
      ['glass', 51.6, 17.6, 11.4, 0.5],
      ['plants', 45.4, 20, 3.6, 1.3],
      ['plants', 52, 20, 6, 1.3],
      ['plants', 45.4, 25.6, 5, 1.3],
      ['plants', 53.4, 24.4, 5.4, 1.3],
      ['bench', 5.4, 10.4, 0.9, 2.4],
      ['plants', 24, 2.7, 5.6, 1.3],
      ['plants', 32.4, 2.7, 5.6, 1.3],
      ['plants', 3, 4, 1.3, 4.6],
      ['drain', 40.2, 3, 0.6, 20],
      ['fronds', 42.8, 1.8, 6.6, 6.6],
      ['fronds', 52.2, 1.6, 6.8, 6.8],
      ['fronds', 43.5, 7.9, 5.6, 5.6],
      ['fronds', 53.7, 7.5, 5.8, 5.8],
    ],
  },

  drydock: {
    ground: 'steel',
    attack: [4.5, 15],
    defend: [59.8, 20.5],
    sites: { A: [43.1, 18.6], B: [53, 7] },
    spots: {
      'the hull': [23, 21],
      'crane two': [38, 25.6],
      'paint shop': [53, 6.4],
      'the keel': [43.4, 15.6],
      'the gangway': [27.5, 7.4],
    },
    pieces: [
      ...EDGE,
      ['basin', 10.5, 7.6, 43, 15.6],
      ['ribs', 34, 10.6, 15.6, 9],
      ['plate', 40.6, 16.1, 5, 5],
      ['indoors', 46.6, 2.4, 13, 8],
      ['tracks', 1.2, 2.9, 44.8, 4.4],
      ['tracks', 1.2, 23.7, 61.6, 4.6],
      // Half a ship, and the keel of the other half.
      ['hull', 13, 10.6, 21, 9],
      ['beam', 34, 14.5, 5.6, 1.2],
      ['beam', 42.4, 14.5, 7, 1.2],
      ['crate', 50.6, 18.6, 1.9, 1.9],
      // The legs of the two cranes.
      ['column', 12.4, 3, 1.2, 1.2],
      ['column', 17.4, 3, 1.2, 1.2],
      ['column', 12.4, 6, 1.2, 1.2],
      ['column', 17.4, 6, 1.2, 1.2],
      ['column', 34, 23.6, 1.3, 1.3],
      ['column', 40.4, 23.6, 1.3, 1.3],
      ['column', 34, 27, 1.3, 1.3],
      ['column', 40.4, 27, 1.3, 1.3],
      // The paint shop.
      ['wall', 46, 2, 1.1, 3],
      ['wall', 46, 8.6, 1.1, 2.4],
      ['wall', 46, 10, 5, 1.1],
      ['wall', 55, 10, 5, 1.1],
      ['wall', 59, 7.6, 1.1, 3.5],
      ['barrel', 48.4, 3.2, 1.5, 1.5],
      ['barrel', 50.2, 3.2, 1.5, 1.5],
      ['barrel', 48.8, 4.9, 1.5, 1.5],
      ['counter', 55.4, 3.4, 3.4, 1.3],
      ['container', 20.4, 24.6, 6.4, 2.5],
      ['container', 54.6, 24.4, 2.5, 4.6],
      ['crate', 8.4, 24, 2, 2],
      ['crate', 9.2, 26.2, 1.8, 1.8],
      ['walkway', 26, 4.4, 3, 6.6],
      ['gantry', 12, 2.6, 7, 5],
      ['jib', 10.3, 4.3, 20, 1.6, 17],
      ['gantry', 33.6, 23.2, 8.5, 5.5],
      ['jib', 31.4, 22.4, 26, 1.8, -24],
    ],
  },

  observatory: {
    ground: 'snow',
    attack: [5, 18.5],
    defend: [59.6, 17.6],
    sites: { A: [45.4, 14.8], B: [48.4, 25] },
    spots: {
      'the dome': [45.4, 11.4],
      'spiral stairs': [30.6, 14.6],
      'the lens lab': [21, 6.4],
      'the cable car': [9, 24.6],
      generator: [47.6, 25.2],
    },
    pieces: [
      ...EDGE,
      ['indoors', 14, 2.4, 15.6, 8],
      ['deck', 37.4, 3.4, 16, 16],
      ['trail', 4, 16.6, 24, 3],
      ['trail', 33, 13, 6, 3],
      ['trail', 4, 7.4, 9.6, 2.6, -24],
      ['trail', 12, 24.4, 36, 3],
      ['trail', 53, 14, 8, 3, 20],
      ['slab', 1.4, 21.4, 12.4, 7.2],
      ['spiral', 27.2, 11.2, 6.8, 6.8],
      // The edge of the plateau. One way up goes through the lab, one up the stairs, one around.
      ['wall', 29.6, 2, 2, 2.6],
      ['wall', 29.6, 7.8, 2, 3.4],
      ['wall', 29.6, 18, 2, 4.4],
      ['column', 30, 14, 1.2, 1.2],
      // The lens lab.
      ['wall', 13.4, 2, 1.1, 2.6],
      ['wall', 13.4, 8, 1.1, 3],
      ['wall', 13.4, 9.9, 17, 1.1],
      ['counter', 17, 3, 4.6, 1.3],
      ['table', 23.6, 5.6, 2.2, 2.2],
      ['counter', 17.4, 7.6, 3.6, 1.2],
      // The dome.
      ...ring(45.4, 11.4, 8, 1.1, [
        [54, 90],
        [144, 198],
        [324, 360],
      ]),
      ['tank', 43.6, 8, 3.6, 3.6],
      // The generator yard.
      ['machine', 41, 24.8, 3.4, 2.6],
      ['machine', 52.6, 23.4, 3.6, 2.6],
      ['barrel', 56.8, 25.6, 1.5, 1.5],
      ['barrel', 57.6, 27, 1.5, 1.5],
      ['cabin', 4.2, 24.4, 4.4, 2.8],
      ['snowdrift', 20, 16, 4.4, 3],
      ['snowdrift', 34.6, 24, 3.6, 2.6],
      ['crate', 19.4, 24.6, 1.9, 1.9],
      ['trunk', 8, 4.6, 1, 1],
      ['trunk', 23.6, 20.8, 1, 1],
      ['trunk', 57.6, 5, 1, 1],
      ['pine', 5.6, 2.2, 5.8, 5.8],
      ['pine', 21.3, 18.5, 5.6, 5.6],
      ['pine', 55, 2.4, 6.2, 6.2],
      ['telescope', 43.6, 2.6, 6.4, 9.4, 22],
      ['cable', -2, 25.4, 9, 0.8],
    ],
  },

  tramline: {
    ground: 'asphalt',
    attack: [4.5, 11.5],
    defend: [59.8, 15.4],
    sites: { A: [50.4, 8], B: [48.8, 22.8] },
    spots: {
      'the platform': [35, 14.4],
      'ticket hall': [50, 7.6],
      'the tram': [30, 5.4],
      'the underpass': [29.5, 26.2],
      cafe: [49, 22.6],
    },
    pieces: [
      ...EDGE,
      ['tracks', 27.4, 2.4, 5.2, 26.4],
      ['zebra', 21.6, 3, 5.2, 4.4],
      ['zebra', 33.2, 3, 5.2, 4.4],
      ['line', 20, 8, 0.24, 15],
      ['line', 7.6, 3, 0.24, 25],
      ['slab', 32.9, 7.8, 4.4, 15.4],
      ['indoors', 42.4, 2.4, 15.6, 10.6],
      ['basin', 20, 24.6, 19.4, 4.2],
      ['stairs', 17.4, 24.8, 3, 3.8],
      ['stairs', 39, 24.8, 3, 3.8],
      ['indoors', 51.8, 17.6, 11, 11.2],
      // The street.
      ['roof', 9.6, 2, 9.4, 4.6],
      ['roof', 9.4, 17.6, 5.4, 11.4],
      ['roof', 14.6, 10.2, 4.8, 4.2],
      ['car', 21.4, 16.4, 2.6, 5],
      ['car', 2.4, 19.4, 2.6, 5],
      ['bench', 23.4, 9.4, 0.9, 2.6],
      // The tram at its stop, and the platform beside it.
      ['tram', 28, 8.4, 4, 13.4],
      ['column', 35.6, 8, 1.1, 1.1],
      ['column', 35.6, 20.6, 1.1, 1.1],
      ['bench', 36, 11, 0.9, 2.6],
      ['bench', 36, 16.2, 0.9, 2.6],
      // Railings along the underpass.
      ['rail', 20.4, 23.9, 5.8, 0.7],
      ['rail', 33.6, 23.9, 5.4, 0.7],
      // The ticket hall.
      ['wall', 41.8, 2, 1.1, 3.2],
      ['wall', 41.8, 9, 1.1, 4.4],
      ['wall', 41.8, 12.4, 6, 1.1],
      ['wall', 52, 12.4, 6.2, 1.1],
      ['wall', 57.1, 2, 1.1, 3.2],
      ['wall', 57.1, 9, 1.1, 4.5],
      ['counter', 46, 3.2, 7, 1.4],
      ['rail', 45, 6.4, 0.7, 1.6],
      ['rail', 45, 9.6, 0.7, 1.6],
      ['bench', 53.6, 8, 2.4, 0.9],
      // The cafe: tables outside, a bar inside.
      ['table', 43.6, 17.8, 1.8, 1.8],
      ['table', 44.2, 22.6, 1.8, 1.8],
      ['table', 44.8, 26.2, 1.8, 1.8],
      ['wall', 51.6, 17, 1.1, 3.4],
      ['wall', 51.6, 24.6, 1.1, 4.4],
      ['wall', 51.6, 17, 3.2, 1.1],
      ['wall', 58.4, 17, 4.6, 1.1],
      ['counter', 55, 21.4, 1.4, 5.4],
      ['parasol', 42.4, 16.6, 4.2, 4.2],
      ['parasol', 43.6, 25, 4.2, 4.2],
      ['trunk', 39.6, 9.6, 1, 1],
      ['fronds', 37.6, 7.6, 5, 5],
      ['tunnel', 26.6, 24, 6.8, 5],
    ],
  },
};
