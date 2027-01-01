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
