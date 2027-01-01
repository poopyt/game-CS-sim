/** Where a career is kept. Anything that can hold one string will do. */
export interface SaveSlot {
  /** True when the career lives in this browser and nowhere else. */
  readonly local: boolean;
  /** Milliseconds between automatic saves. Every command saves as well. */
  readonly every: number;
  /** True while saves are not getting through. The header says so. */
  readonly failing: boolean;
  /** Set by the client. Called once someone else, such as a second tab, plays this career. */
  onTaken: () => void;
  /**
   * The save, or null if there is none. Throws when it cannot tell, so nothing
   * gets overwritten. Whoever loads last is the one playing.
   */
  load(): Promise<string | null>;
  save(text: string): void;
}

/**
 * How long this browser holds on to a career:
 * - `frame`: the game runs inside another site, such as claude.ai. Some phones
 *   forget what it stored as soon as the browser closes.
 * - `iphone` (or iPad) and `mac`: Apple's browsers can delete what a site stored
 *   when nobody has opened it for a week. On the Home Screen or in the Dock a
 *   site is an app of its own, with its own storage, and that is left alone.
 * - `long`: everywhere else.
 */
export function keeps(): 'frame' | 'iphone' | 'mac' | 'long' {
  if (globalThis.top !== globalThis.self) return 'frame';
  // Only iPhones and iPads know `standalone`. It is true on the Home Screen.
  const { standalone, vendor } = globalThis.navigator as { standalone?: boolean; vendor?: string };
  if (standalone !== undefined) return standalone ? 'long' : 'iphone';
  return vendor?.startsWith('Apple') && !matchMedia('(display-mode: standalone)').matches ? 'mac' : 'long';
}

const SAVE = 'eco-round/save';
/** A tab that opens the game leaves a new mark here, which every other tab hears about. */
const TAB = 'eco-round/tab';

/** Private windows may refuse storage. The game then runs without saving. */
let refused = false;

/** This browser. */
export const browserSlot: SaveSlot = {
  local: true,
  every: 15_000,
  get failing() {
    return refused;
  },
  onTaken() {},
  async load() {
    write(TAB, String(Math.random()));
    try {
      return localStorage.getItem(SAVE);
    } catch {
      return null;
    }
  },
  save(text) {
    write(SAVE, text);
  },
};

function write(key: string, text: string): void {
  try {
    localStorage.setItem(key, text);
    refused = false;
  } catch {
    refused = true;
  }
}

// Browsers send this event only to the tabs that did not do the writing.
globalThis.addEventListener?.('storage', (event) => {
  if (event.key === TAB) browserSlot.onTaken();
});
