import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findSave, type ClaudeHost, type SaveDoc } from '../../src/ui/claude-slot.ts';
import { Client } from '../../src/ui/client.ts';
import type { SaveSlot } from '../../src/ui/storage.ts';

const START = Date.UTC(2030, 0, 1);
const MINUTE = 60_000;

beforeEach(() => vi.useFakeTimers({ now: START }));
afterEach(() => vi.useRealTimers());

/** One browser's storage, shared by its tabs. */
class Memory implements SaveSlot {
  local = true;
  every = 15_000;
  failing = false;
  onTaken = () => {};
  text: string | null = null;
  saves = 0;
  async load() {
    return this.text;
  }
  save(text: string) {
    this.text = text;
    this.saves++;
  }
}

/** The claude.ai store, shared by every device of one player. */
class Store implements SaveDoc {
  body: Record<string, unknown> | undefined;
  writes = 0;
  down = false;
  stale = false;
  /** People from outside see an empty store, and every write of theirs is turned down. */
  closed = false;
  paths: string[] = [];

  async get() {
    if (this.down) throw { code: 'unavailable' };
    const { body, stale } = this;
    return { data: () => body, metadata: { fromCache: stale } };
  }
  async set(data: Record<string, unknown>) {
    this.check();
    this.body = data;
    this.writes++;
  }
  private check() {
    if (this.down) throw { code: 'unavailable' };
    if (this.closed) throw { code: 'invalid_argument' };
  }
  host(id: string | null = 'u1'): ClaudeHost {
    const use = async (name: string) =>
      name === 'user'
        ? { id: async () => id }
        : {
            doc: (path: string) => {
              this.paths.push(path);
              return path.endsWith('/career') ? this : { get: this.get, set: async () => this.check() };
            },
          };
    return { use } as ClaudeHost;
  }
}

/** A phone or laptop with the game open, ticking like the real page does. */
class Device {
  client!: Client;
  browser = new Memory();
  private timer: ReturnType<typeof setInterval> | undefined;
  private store: Store;

  constructor(store: Store) {
    this.store = store;
  }
  async open(id: string | null = 'u1'): Promise<this> {
    const { slot, saved } = await findSave(this.store.host(id), this.browser);
    this.client = new Client(slot, saved, Date.now());
    this.wake();
    await pass(0);
    return this;
  }
  wake(): void {
    this.client.tick(Date.now());
    this.timer = setInterval(() => this.client.tick(Date.now()), 200);
  }
  /** What a phone does to a page in the background: nothing runs at all. */
  sleep(): void {
    clearInterval(this.timer);
  }
}

const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const levels = (client: Client) => client.state.drills.attack;
/** Name the team and skip the tutorial: what happens to saves is the same with and without it. */
const begin = (client: Client, name: string, tag: string) => {
  client.begin(name, tag);
  client.send({ type: 'tutorial', go: 'skip' });
};

describe('the client', () => {
  it('saves nothing until the team has a name', async () => {
    const slot = new Memory();
    const client = new Client(slot, null, Date.now());
    client.tick(Date.now() + MINUTE);
    expect(slot.saves).toBe(0);
    begin(client, 'Parking Lot Pigeons', 'PLP');
    expect(slot.text).toContain('Parking Lot Pigeons');
  });

  it('plays on where the save left off', async () => {
    const slot = new Memory();
    const first = new Client(slot, null, Date.now());
    begin(first, 'Pigeons', 'PLP');
    first.tick(Date.now() + 2 * MINUTE);
    first.save(Date.now() + 2 * MINUTE);

    const second = new Client(slot, slot.text, Date.now() + 3 * MINUTE);
    second.tick(Date.now() + 3 * MINUTE);
    expect(second.away).toBeNull();
    expect(second.state.beat).toBe(180);
  });

  it('comes back to a report after a longer absence', () => {
    const slot = new Memory();
    const client = new Client(slot, null, Date.now());
    begin(client, 'Pigeons', 'PLP');
    client.tick(Date.now() + 60 * MINUTE);
    expect(client.away?.secondsAway).toBe(3600);
    expect(client.away?.matches).toBeGreaterThan(20);
    expect(client.state.beat).toBe(3600);
  });

  it('waits out a clock that was set back, without losing anything', () => {
    const client = new Client(new Memory(), null, Date.now());
    begin(client, 'Pigeons', 'PLP');
    client.tick(Date.now() + MINUTE);
    client.tick(Date.now() - 24 * 60 * MINUTE);
    expect(client.state.beat).toBe(60);
    client.tick(Date.now() + 2 * MINUTE);
    expect(client.state.beat).toBe(120);
  });

  it('stops playing and saving once another tab has the career', () => {
    const slot = new Memory();
    const client = new Client(slot, null, Date.now());
    begin(client, 'Pigeons', 'PLP');
    slot.onTaken();
    const { saves } = slot;
    client.tick(Date.now() + 60 * MINUTE);
    client.save(Date.now());
    expect(client.taken).toBe(true);
    expect(slot.saves).toBe(saves);
  });
});

/** The storage two tabs share. Like the real thing, it tells only the other tab, and only about changes. */
class SharedStorage {
  private items = new Map<string, string>();
  private listeners: { tab: number; hear: (event: { key: string }) => void }[] = [];
  private acting = 0;

  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, text: string) {
    if (this.items.get(key) === text) return;
    this.items.set(key, text);
    for (const l of this.listeners) if (l.tab !== this.acting) l.hear({ key });
  }
  /** A new tab: its own copy of the code, and a way to act as that tab. */
  async open(tab: number) {
    vi.resetModules();
    vi.stubGlobal('addEventListener', (_: string, hear: (event: { key: string }) => void) => this.listeners.push({ tab, hear }));
    const { browserSlot } = await import('../../src/ui/storage.ts');
    const as = <T>(act: () => T): T => {
      this.acting = tab;
      return act();
    };
    const client = new Client(browserSlot, await as(() => browserSlot.load()), Date.now());
    as(() => client.tick(Date.now()));
    return { client, as };
  }
}

describe('two tabs of one browser', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('leave the career to whichever opened last, even within the same second', async () => {
    const storage = new SharedStorage();
    vi.stubGlobal('localStorage', storage);
    const first = await storage.open(1);
    first.as(() => begin(first.client, 'Pigeons', 'PLP'));

    const second = await storage.open(2);
    expect(first.client.taken).toBe(true);
    expect(second.client.taken).toBe(false);
    second.as(() => second.client.send({ type: 'drill', stat: 'attack', levels: 1 }));
    first.as(() => first.client.save(Date.now()));

    const again = await storage.open(1);
    expect(second.client.taken).toBe(true);
    expect(levels(again.client)).toBe(levels(second.client));
  });

  it('say so when the browser refuses to store anything', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    });
    const { client } = await new SharedStorage().open(1);
    begin(client, 'Pigeons', 'PLP');
    expect(client.unsaved).toBe(true);
  });
});

describe('a career kept on claude.ai', () => {
  it('follows the player to another device', async () => {
    const store = new Store();
    const phone = await new Device(store).open();
    expect(phone.client.fresh).toBe(true);
    expect(store.writes).toBe(0);
    begin(phone.client, 'Pigeons', 'PLP');
    phone.client.send({ type: 'drill', stat: 'attack', levels: 2 });
    await pass(3000);
    phone.sleep();

    await pass(MINUTE);
    const laptop = await new Device(store).open();
    expect(laptop.client.fresh).toBe(false);
    expect(laptop.client.state.org.name).toBe('Pigeons');
    expect(levels(laptop.client)).toBe(levels(phone.client));
    expect(store.paths.every((path) => path.startsWith('data/users/u1/'))).toBe(true);
    expect(phone.browser.saves + laptop.browser.saves).toBe(0);
  });

  it('never lets a phone that slept overwrite what was done since', async () => {
    const store = new Store();
    const phone = await new Device(store).open();
    begin(phone.client, 'Pigeons', 'PLP');
    await pass(3000);
    phone.sleep();

    await pass(10 * MINUTE);
    const laptop = await new Device(store).open();
    laptop.client.dismissAway();
    laptop.client.send({ type: 'drillEvenly' });
    await pass(3000);
    laptop.sleep();
    const trained = levels(laptop.client);
    expect(trained).toBeGreaterThan(levels(phone.client));

    await pass(10 * MINUTE);
    const before = store.body;
    phone.wake();
    await pass(2 * MINUTE);
    expect(phone.client.taken).toBe(true);
    expect(store.body).toBe(before);

    // "Play here instead" opens it again, with the laptop's progress.
    phone.sleep();
    await phone.open();
    expect(phone.client.taken).toBe(false);
    expect(levels(phone.client)).toBe(trained);
  });

  it('turns a burst of purchases into a few writes, and stores the last one', async () => {
    const store = new Store();
    const phone = await new Device(store).open();
    begin(phone.client, 'Pigeons', 'PLP');
    await pass(5000);
    const { writes } = store;
    phone.client.state.cash = 1e6;
    for (let i = 0; i < 40; i++) {
      phone.client.send({ type: 'drill', stat: 'attack', levels: 1 });
      await pass(50);
    }
    await pass(3000);
    expect(store.writes - writes).toBeLessThanOrEqual(3);
    const stored = JSON.parse(store.body!.save as string);
    expect(stored.state.drills.attack).toBe(levels(phone.client));
  });

  it('says when saving fails, and recovers by itself', async () => {
    const store = new Store();
    const phone = await new Device(store).open();
    begin(phone.client, 'Pigeons', 'PLP');
    await pass(5000);
    store.down = true;
    phone.client.send({ type: 'drill', stat: 'attack', levels: 1 });
    await pass(1000);
    expect(phone.client.unsaved).toBe(false);
    await pass(10_000);
    expect(phone.client.unsaved).toBe(true);
    store.down = false;
    await pass(6000);
    expect(phone.client.unsaved).toBe(false);
    const stored = JSON.parse(store.body!.save as string);
    expect(stored.state.drills.attack).toBe(levels(phone.client));
  });

  it('refuses to guess from a copy the store has not confirmed', async () => {
    const store = new Store();
    store.stale = true;
    const failed = expect(findSave(store.host(), new Memory())).rejects.toThrow('did not answer');
    await pass(15_000);
    await failed;
  });

});

describe('a friend with the link', () => {
  it('keeps a career in their own browser, whether signed in or not', async () => {
    for (const id of ['u2', null]) {
      const store = new Store();
      store.closed = true;
      const friend = await new Device(store).open(id);
      expect(friend.client.fresh).toBe(true);
      expect(friend.client.local).toBe(true);
      begin(friend.client, 'Gulls', 'GUL');
      friend.client.send({ type: 'drill', stat: 'attack', levels: 2 });
      await pass(MINUTE);
      expect(friend.client.unsaved).toBe(false);
      friend.sleep();

      await pass(10 * MINUTE);
      const before = levels(friend.client);
      await friend.open(id);
      expect(friend.client.state.org.name).toBe('Gulls');
      expect(levels(friend.client)).toBe(before);
      expect(store.writes).toBe(0);
    }
  });

  it('plays in the browser where the page has no database at all', async () => {
    const browser = new Memory();
    expect((await findSave({ use: async () => null } as ClaudeHost, browser)).slot).toBe(browser);
    expect((await findSave(undefined, browser)).slot).toBe(browser);
  });

  it('takes the career along once their account may save', async () => {
    const store = new Store();
    store.closed = true;
    const friend = await new Device(store).open('u2');
    begin(friend.client, 'Gulls', 'GUL');
    await pass(MINUTE);
    friend.sleep();

    store.closed = false;
    await friend.open('u2');
    expect(friend.client.state.org.name).toBe('Gulls');
    friend.client.send({ type: 'drill', stat: 'attack', levels: 1 });
    await pass(3000);
    friend.sleep();
    const elsewhere = await new Device(store).open('u2');
    expect(elsewhere.client.state.org.name).toBe('Gulls');
    expect(elsewhere.client.local).toBe(false);
  });
});
