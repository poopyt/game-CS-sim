import type { Rng } from '../engine/rng.ts';

/**
 * Everyone in this game is invented. Handles and teams are assembled from word
 * lists; a test keeps well-known real handles and team names out.
 *
 * Our players and our rivals draw from separate lists, so the two sides of a
 * match never share a name. Adding words is always safe.
 */
export const OUR_WORDS = [
  'kestrel', 'marrow', 'tinfoil', 'ozone', 'ledger', 'pylon', 'quill', 'sable', 'vesper', 'brine',
  'cinder', 'fathom', 'gizzard', 'hexnut', 'inkwell', 'kelpie', 'lumen', 'mothwing', 'nimbus', 'orrery',
  'parallax', 'quokka', 'rookery', 'saltine', 'umbra', 'wicket', 'yonder', 'bramble', 'cobble', 'dapple',
  'ember', 'ferrous', 'gantry', 'halfpint', 'icicle', 'jackdaw', 'kindling', 'lantern', 'mulch', 'nettle',
  'oatmeal', 'pewter', 'quartz', 'ramen', 'sprocket', 'thimble', 'turnip', 'varnish', 'walnut', 'yardarm',
  'biscuit', 'cassette', 'dumpling', 'punchcard', 'gravel', 'hazmat', 'isotope', 'jigsaw', 'krill', 'lichen',
  'magpie', 'noodle', 'origami', 'pickle', 'radish', 'solder', 'tugboat', 'velcro', 'wombat', 'zipper',
  'arcsec', 'bishop', 'copperhead', 'dusk', 'eggshell', 'figment', 'gulch', 'hinge', 'ibex', 'juniper',
  'knuckle', 'limestone', 'mirepoix', 'newt', 'ottoman', 'plinth', 'rhubarb', 'rivet', 'sundial', 'tarmac',
  'undertow', 'vole', 'whisk', 'xylem', 'yeti', 'zeppelin', 'anvil', 'bassoon', 'crouton', 'doorstop',
] as const;

export const RIVAL_WORDS = [
  'abacus', 'acorn', 'almanac', 'antler', 'apricot', 'badger', 'ballast', 'barnacle', 'beacon', 'beetle',
  'bellows', 'birch', 'blimp', 'bobbin', 'boulder', 'buckle', 'button', 'cactus', 'candle', 'caramel',
  'cello', 'chisel', 'clover', 'compass', 'coral', 'cricket', 'cutlass', 'cypress', 'dagger', 'dandelion',
  'diesel', 'domino', 'drizzle', 'feather', 'fennel', 'fiddle', 'flannel', 'flint', 'fossil', 'funnel',
  'gadget', 'gargle', 'ginger', 'glacier', 'goblet', 'gopher', 'granite', 'grotto', 'hammock', 'harpoon',
  'hatchet', 'hazel', 'heron', 'hobnail', 'hornet', 'humbug', 'jasper', 'javelin', 'kettle', 'kipper',
  'ladle', 'lobster', 'locket', 'lozenge', 'mallet', 'mango', 'meteor', 'mitten', 'monsoon', 'mortar',
  'muffin', 'mustard', 'nutmeg', 'oyster', 'paddle', 'parsnip', 'pebble', 'pelican', 'piston', 'pollen',
  'poncho', 'pretzel', 'puffin', 'pumice', 'rattle', 'ripple', 'rubble', 'sardine', 'satchel', 'scallop',
  'shingle', 'skillet', 'sparrow', 'spindle', 'squid', 'stapler', 'tangle', 'teapot', 'thicket', 'timber',
  'toffee', 'trellis', 'truffle', 'tundra', 'vinegar', 'waffle', 'warble', 'wrench', 'yodel', 'zigzag',
] as const;

const TO_DIGIT: Record<string, string> = { o: '0', i: '1', e: '3', a: '4', s: '5' };
const TO_LETTER: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's' };
const NUMBERS = ['7', '9', '11', '13', '21', '42', '55', '64', '77', '99', '404'] as const;

/** A handle from a word list, skipping words that somebody in `taken` already plays under. */
export function makeHandle(rng: Rng, words: readonly string[], taken: readonly string[] = []): string {
  const used = new Set(taken.map(nameKey));
  let word = rng.pick(words);
  while (used.has(nameKey(word))) word = rng.pick(words);
  return styled(rng, word);
}

/** Four letters in, "K3strel" and "kestrel77" are the same name to anyone reading at speed. */
export function nameKey(handle: string): string {
  return handle.toLowerCase().replace(/[01345]/g, (d) => TO_LETTER[d] as string).slice(0, 4);
}

function styled(rng: Rng, word: string): string {
  const style = rng.next();
  if (style < 0.34) return word;
  if (style < 0.58) return word.charAt(0).toUpperCase() + word.slice(1);
  if (style < 0.74) return word + rng.pick(NUMBERS);
  if (style < 0.9) {
    // Swap one letter for a digit, the way everybody did at fourteen.
    const spots = [...word].flatMap((c, i) => (TO_DIGIT[c] ? [i] : []));
    if (spots.length === 0) return word.toUpperCase();
    const at = rng.pick(spots);
    return word.slice(0, at) + TO_DIGIT[word.charAt(at)] + word.slice(at + 1);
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

/**
 * The name of the nth team ever seen in a division. Numbers close together
 * never share a word, so neither do two teams in the same group. Lower leagues
 * are full of jokes; the top is full of brands.
 */
export function makeTeamName(seed: Rng, polish: number, nth: number): string {
  const scrappy = { first: seed.shuffle(SCRAPPY_FIRST), second: seed.shuffle(SCRAPPY_SECOND) };
  const sleek = { first: seed.shuffle(SLEEK_FIRST), second: seed.shuffle(SLEEK_SECOND) };
  for (let i = 0; i < nth; i++) seed.next();
  const kind = seed.chance(polish) ? sleek : scrappy;
  return kind.first[nth % kind.first.length] + ' ' + kind.second[nth % kind.second.length];
}

/** "Parking Lot Pigeons" -> "PLP", "Velvet Order" -> "VORD". Players type names of their own, so there may be nothing left to use. */
export function makeTag(name: string): string {
  const words = name.split(/[\s-]+/).filter(Boolean);
  const initials = words.map((w) => w[0]).join('');
  const last = words.at(-1) ?? '';
  const tag = words.length >= 3 ? initials : (words[0]?.[0] ?? '') + last.slice(0, 3);
  return tag.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'ECO';
}
