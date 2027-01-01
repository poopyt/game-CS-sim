import type { SaveSlot } from './storage.ts';

/**
 * Saves for when the game runs as a claude.ai page. The career is kept with the
 * player's account there, so it follows them from phone to laptop.
 *
 * Only the few parts of that page's API used here are typed.
 */
export interface ClaudeHost {
  use(name: 'db'): Promise<{ doc(path: string): SaveDoc } | null>;
  use(name: 'user'): Promise<{ id(): Promise<string | null> } | null>;
}

export interface SaveDoc {
  get(): Promise<{ data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }>;
  set(data: Record<string, unknown>): Promise<void>;
}

/** Rest between two writes, so that a burst of purchases becomes one save. */
const REST = 2_000;
const RETRY = 5_000;

/** Null when this page has nowhere to keep saves, for example when signed out. */
export async function claudeSlot(host: ClaudeHost): Promise<SaveSlot | null> {
  const [db, user] = await Promise.all([host.use('db'), host.use('user')]);
  const id = await user?.id();
  return db && id ? new ClaudeSlot(db.doc('data/users/' + id + '/career')) : null;
}

class ClaudeSlot implements SaveSlot {
  readonly every = 60_000;
  onTaken = () => {};

  private doc: SaveDoc;
  private me: string = crypto.randomUUID();
  /** Whoever wrote the save we are playing on from. */
  private author: unknown = undefined;
  /** The newest save that is not stored yet. */
  private waiting: string | null = null;
  private writing = false;
  private misses = 0;

  constructor(doc: SaveDoc) {
    this.doc = doc;
  }

  /** One miss is a hiccup. Two in a row are worth telling the player about. */
  get failing(): boolean {
    return this.misses > 1;
  }

  async load(): Promise<string | null> {
    for (let tries = 0; tries < 10; tries++) {
      const stored = await this.read();
      if (stored !== 'unconfirmed') {
        this.author = stored?.author;
        return typeof stored?.save === 'string' ? stored.save : null;
      }
      await rest(1_000);
    }
    throw new Error('The save did not answer.');
  }

  save(text: string): void {
    this.waiting = text;
    if (!this.writing) void this.write();
  }

  private async write(): Promise<void> {
    this.writing = true;
    while (this.waiting !== null) {
      try {
        // Look before writing: another device may have played on while this one slept.
        const stored = await this.read();
        if (stored === 'unconfirmed') throw new Error('The save did not answer.');
        if (stored?.author !== this.author && stored?.author !== this.me) {
          // Still marked as writing, so this device never writes again.
          this.onTaken();
          return;
        }
        const save: string = this.waiting;
        await this.doc.set({ author: this.me, save });
        this.author = this.me;
        this.misses = 0;
        // Something newer may have arrived in the meantime.
        if (this.waiting === save) this.waiting = null;
        await rest(REST);
      } catch {
        this.misses++;
        await rest(RETRY);
      }
    }
    this.writing = false;
  }

  /** What the store holds. A copy it has not confirmed may be older than another device's save. */
  private async read(): Promise<Record<string, unknown> | undefined | 'unconfirmed'> {
    const snapshot = await this.doc.get();
    return snapshot.metadata.fromCache ? 'unconfirmed' : snapshot.data();
  }
}

function rest(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}
