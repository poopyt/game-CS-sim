import type { Rng } from '../engine/rng.ts';

/**
 * Everyone in this game is invented. Handles and teams are assembled from word
 * lists; a test keeps well-known real handles and team names out.
 */
const HANDLE_WORDS = [
  'kestrel', 'marrow', 'tinfoil', 'ozone', 'ledger', 'pylon', 'quill', 'sable', 'vesper', 'brine',
  'cinder', 'fathom', 'gizzard', 'hexnut', 'inkwell', 'kelpie', 'lumen', 'mothwing', 'nimbus', 'orrery',
  'parallax', 'quokka', 'rookery', 'saltine', 'umbra', 'wicket', 'yonder', 'bramble', 'cobble', 'dapple',
  'ember', 'ferrous', 'gantry', 'halfpint', 'icicle', 'jackdaw', 'kindling', 'lantern', 'mulch', 'nettle',
  'oatmeal', 'pewter', 'quartz', 'ramen', 'sprocket', 'thimble', 'turnip', 'varnish', 'walnut', 'yardarm',
  'biscuit', 'cassette', 'dumpling', 'punchcard', 'gravel', 'hazmat', 'isotope', 'jigsaw', 'krill', 'lichen',
  'magpie', 'noodle', 'origami', 'pickle', 'radish', 'solder', 'tugboat', 'velcro', 'wombat', 'zipper',
  'arcsec', 'bishop nine', 'copperhead', 'dusk', 'eggshell', 'figment', 'gulch', 'hinge', 'ibex', 'juniper',
  'knuckle', 'limestone', 'mirepoix', 'newt', 'ottoman', 'plinth', 'quarrel', 'rivet', 'sundial', 'tarmac',
  'undertow', 'vole', 'whisk', 'xylem', 'yeti', 'zeppelin', 'anvil', 'bassoon', 'crouton', 'doorstop',
] as const;

const LEET: Record<string, string> = { o: '0', i: '1', e: '3', a: '4', s: '5' };

export function makeHandle(rng: Rng): string {
  const word = rng.pick(HANDLE_WORDS).replace(' ', rng.chance(0.5) ? '' : '_');
  const style = rng.next();
  if (style < 0.34) return word;
  if (style < 0.58) return word[0]?.toUpperCase() + word.slice(1);
  if (style < 0.74) return `${word}${rng.pick(['7', '9', '11', '22', '44', '64', '77', '88', '99', '404'])}`;
  if (style < 0.9) {
    // Swap one letter for a digit, the way everybody did at fourteen.
    const spots = [...word].flatMap((c, i) => (LEET[c] ? [i] : []));
    if (spots.length === 0) return word.toUpperCase();
    const at = rng.pick(spots);
    return word.slice(0, at) + LEET[word[at] as string] + word.slice(at + 1);
  }
  return word.toUpperCase();
}

const SCRAPPY_FIRST = [
  'Basement', 'Lag', 'Router', 'Borrowed', 'Budget', 'Sleepless', 'Sunday', 'Dial-Up', 'Cardboard', 'Pixel',
  'Second-Hand', 'Parking Lot', 'Lunch Break', 'Unpaid', 'Spare', 'Microwave', 'Curfew', 'Patchy',
] as const;
const SCRAPPY_SECOND = [
  'Heroes', 'Spike', 'Rebels', 'Union', 'Legends', 'Goblins', 'Cousins', 'Dropouts', 'Interns', 'Raccoons',
  'Society', 'Tenants', 'Pigeons', 'Substitutes', 'Committee', 'Regulars',
] as const;
const SLEEK_FIRST = [
  'Concrete', 'Velvet', 'Meridian', 'Obsidian', 'Paper', 'Northern', 'Silent', 'Gilded', 'Arctic', 'Crimson',
  'Hollow', 'Solar', 'Iron', 'Glass', 'Midnight', 'Cobalt', 'Marble', 'Static',
] as const;
const SLEEK_SECOND = [
  'Swans', 'Order', 'Assembly', 'Foxes', 'Current', 'Parade', 'Engine', 'Harbour', 'Ravens', 'Signal',
  'Orchard', 'Theory', 'Cathedral', 'Tigers', 'Republic', 'Comet', 'Monarchs', 'Method',
] as const;

/** Lower leagues are full of jokes; the top is full of brands. */
export function makeTeamName(rng: Rng, polish: number): string {
  const sleek = rng.chance(polish);
  const first = sleek ? SLEEK_FIRST : SCRAPPY_FIRST;
  const second = sleek ? SLEEK_SECOND : SCRAPPY_SECOND;
  return `${rng.pick(first)} ${rng.pick(second)}`;
}

/** "Parking Lot Pigeons" -> "PLP", "Velvet Order" -> "VORD". */
export function makeTag(name: string): string {
  const words = name.split(/[\s-]+/).filter(Boolean);
  const initials = words.map((w) => w[0]).join('');
  const last = words.at(-1) ?? '';
  const tag = words.length >= 3 ? initials : (words[0]?.[0] ?? '') + last.slice(0, 3);
  return tag.toUpperCase();
}
