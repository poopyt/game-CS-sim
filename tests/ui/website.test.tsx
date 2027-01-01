import { existsSync, readdirSync, readFileSync } from 'node:fs';
import renderToString from 'preact-render-to-string';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeSave } from '../../src/engine/index.ts';
import { Game } from '../../src/ui/app.tsx';
import { Client } from '../../src/ui/client.ts';
import { Welcome } from '../../src/ui/cover.tsx';
import { keeps, type SaveSlot } from '../../src/ui/storage.ts';
import { clubAt } from '../helpers.ts';

const NOW = Date.UTC(2030, 5, 15, 12);

/** What a browser says about itself, and how long it keeps a career. */
const BROWSERS = {
  iPhone: { navigator: { vendor: 'Apple Computer, Inc.', standalone: false }, keeps: 'iphone' },
  'iPhone, from the Home Screen': { navigator: { vendor: 'Apple Computer, Inc.', standalone: true }, keeps: 'long' },
  'Safari on a Mac': { navigator: { vendor: 'Apple Computer, Inc.' }, keeps: 'mac' },
  'Safari on a Mac, from the Dock': { navigator: { vendor: 'Apple Computer, Inc.' }, app: true, keeps: 'long' },
  Chrome: { navigator: { vendor: 'Google Inc.' }, keeps: 'long' },
  Firefox: { navigator: { vendor: '' }, keeps: 'long' },
  'a page inside another site': { navigator: { vendor: 'Google Inc.' }, inside: true, keeps: 'frame' },
};
type Browser = (typeof BROWSERS)[keyof typeof BROWSERS];

function use(browser: Browser): void {
  vi.stubGlobal('navigator', browser.navigator);
  vi.stubGlobal('matchMedia', () => ({ matches: 'app' in browser }));
  vi.stubGlobal('self', 'the game');
  vi.stubGlobal('top', 'inside' in browser ? 'another site' : 'the game');
}

function slot(local = true) {
  const kept: string[] = [];
  const it: SaveSlot = { local, every: 15_000, failing: false, onTaken() {}, load: async () => null, save: (text) => void kept.push(text) };
  return { it, kept };
}

const welcome = (local = true) => renderToString(<Welcome client={new Client(slot(local).it, null, NOW)} />);
const tab = (id: 'club' | 'settings', local = true) =>
  renderToString(<Game client={new Client(slot(local).it, writeSave(clubAt(4, 7), NOW), NOW)} now={NOW} page={id} />);

afterEach(() => vi.unstubAllGlobals());

describe('a career kept in the browser', () => {
  for (const [name, browser] of Object.entries(BROWSERS)) {
    it(`is described as it is: ${name}`, () => {
      use(browser);
      expect(keeps()).toBe(browser.keeps);

      const place = { iphone: 'Add to Home Screen', mac: 'Add to Dock' }[browser.keeps as string];
      const start = welcome();
      if (place) {
        // Before the team has a name: a career does not move to the new app by itself.
        expect(start.indexOf(place)).toBeGreaterThan(0);
        expect(start.indexOf(place)).toBeLessThan(start.indexOf('<form'));
        // After that: what to do with the career there is, down to where it is pasted.
        expect(tab('settings')).toContain(place);
        const [, door] = tab('settings').match(/paste the save under &quot;(.+?)&quot;/)!;
        expect(start).toContain('<summary>' + door + '</summary>');
      } else {
        expect(start + tab('settings')).not.toMatch(/Add to/);
        expect(start).toContain('kept on this device');
      }
    });
  }

  it('is nobody else’s business: a career kept with an account says none of this', () => {
    use(BROWSERS.iPhone);
    expect(welcome(false) + tab('settings', false)).not.toMatch(/Add to|this browser|this device/);
  });

  it('is copied in Settings and nowhere else, and the welcome screen says so', () => {
    expect(tab('settings')).toContain('Copy save</button>');
    expect(tab('club')).not.toMatch(/save|this browser|this device/i);
    // Another copy of the game can be older, with the button still on its Club page.
    expect(welcome()).toMatch(/open Settings \(the Club page in older versions\) and press &quot;Copy save&quot;/);
  });
});

describe('a career from somewhere else', () => {
  it('starts from the welcome screen, and is kept from then on', () => {
    const { it: here, kept } = slot();
    const client = new Client(here, null, NOW);
    const before = clubAt(6, 5);
    let told = 0;
    client.subscribe(() => told++);

    expect(client.fresh).toBe(true);
    expect(() => client.import('half a sa')).toThrow('not a save file');
    expect(client.fresh).toBe(true);
    expect(kept).toEqual([]);

    client.import('\n' + writeSave(before, NOW - 60_000) + '  ');
    expect(client.fresh).toBe(false);
    expect(told).toBe(1);
    expect(client.state.org).toEqual(before.org);
    expect(JSON.parse(kept.at(-1)!).state).toEqual(JSON.parse(writeSave(before, 0)).state);
  });
});

describe('the website', () => {
  const file = (path: string) => new URL('../../' + path, import.meta.url);
  const page = readFileSync(file('index.html'), 'utf8');

  // The build leaves the address of a missing file as it is, which would point at the wrong site.
  it('has every file its page names', () => {
    const named = [...page.matchAll(/(?:href|src)="\/([^"]+)"/g)].map((m) => m[1]!);
    expect(named).toContain('manifest.webmanifest');
    for (const path of named) expect(existsSync(file(path)) || existsSync(file('public/' + path)), path).toBe(true);
    const preview = page.match(/property="og:image" content="https:\/\/poopyt\.github\.io\/game-CS-sim\/([^"]+)"/);
    expect(pngSize(preview![1]!)).toEqual([1200, 630]);
  });

  it('has the icons it promises a phone', () => {
    const manifest = JSON.parse(readFileSync(file('public/manifest.webmanifest'), 'utf8'));
    for (const icon of manifest.icons) expect(pngSize(icon.src).join('x')).toBe(icon.sizes);
    expect(pngSize('icon-180.png')).toEqual([180, 180]);
  });

  // Chrome fits them in anyway, so nobody who tries the game there would notice.
  it('gives every drawing a width, because Safari makes one without as wide as the page', () => {
    const styles = readFileSync(file('src/ui/style.css'), 'utf8');
    const sources = readdirSync(file('src/ui'), { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.tsx'));
    const drawings = sources.flatMap((name) => [...readFileSync(file('src/ui/' + name), 'utf8').matchAll(/<svg[^>]*>/g)].map(([tag]) => tag));
    expect(drawings.length).toBeGreaterThan(3);
    for (const tag of drawings) {
      const [, name] = tag.match(/class=[^>]*?["'](\w+)/)!;
      expect(styles.match(new RegExp(`^\\.${name} \\{[^}]*`, 'm'))?.[0], tag).toMatch(/\bwidth:/);
    }
  });

  function pngSize(name: string): [number, number] {
    const bytes = readFileSync(file('public/' + name));
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  }
});
