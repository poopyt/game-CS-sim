import renderToString from 'preact-render-to-string';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STEP_IDS, STEPS, type StepDef, type StepId } from '../../src/content/tutorial.ts';
import { newGame, swapNames, writeSave, type GameState } from '../../src/engine/index.ts';
import { money } from '../../src/narration/format.ts';
import { App, Game } from '../../src/ui/app.tsx';
import { Client } from '../../src/ui/client.ts';
import type { SaveSlot } from '../../src/ui/storage.ts';
import { clubAt } from '../helpers.ts';
import { draw, type Mark } from './paper.ts';

const NOW = Date.UTC(2030, 5, 15, 12);
const TABS = { home: 'Home', squad: 'Squad', scouts: 'Scouts', league: 'League', goals: 'Goals', club: 'Club', settings: 'Settings' } as const;
type Page = keyof typeof TABS;
const PAGES = Object.keys(TABS) as Page[];
const quiet = () => {};

/** What the game listens for. */
let heard: Record<string, (event: object) => void>;

/** As much of a browser as it asks for. */
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  heard = {};
  const page = { focus: quiet, scrollTo: quiet };
  const browser = {
    addEventListener: (name: string, listener: (event: object) => void) => (heard[name] = listener),
    removeEventListener: quiet,
    document: { querySelector: () => page, querySelectorAll: () => [], getElementById: () => page, fonts: { ready: Promise.resolve() } },
    location: {
      at: '',
      get hash() {
        return this.at;
      },
      set hash(to: string) {
        this.at = '#' + to.replace('#', '');
      },
    },
    history: { replaceState: (_: null, __: string, url: string) => (location.hash = url) },
    HTMLInputElement: class {},
    HTMLTextAreaElement: class {},
  };
  for (const [name, value] of Object.entries(browser)) vi.stubGlobal(name, value);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

const is = (mark: Mark, name: string) => String(mark.attributes.get('class')).split(' ').includes(name);
const inert = (mark: Mark | null): boolean => mark !== null && (Boolean(mark.attributes.get('inert')) || inert(mark.parentNode));
const nameOf = (mark: Mark) => String(mark.attributes.get('aria-label') ?? mark.text);
const canPress = (mark: Mark) =>
  !inert(mark) && (mark.localName === 'button' ? !mark.attributes.get('disabled') : mark.localName === 'a' && mark.attributes.has('href'));

const nowhere: SaveSlot = { local: false, every: 15_000, failing: false, onTaken: quiet, load: async () => null, save: quiet };
/** Open a career, as if it had been closed for so many seconds. */
function open(state: GameState, closedFor = 0): Client {
  const client = new Client(nowhere, writeSave(state, Date.now() - closedFor * 1000), Date.now());
  client.tick(Date.now());
  return client;
}
/** Somebody who has just named their team. */
function fresh(seed: number): Client {
  vi.spyOn(Math, 'random').mockReturnValueOnce((seed + 0.5) / 0xffffffff);
  const client = new Client(nowhere, null, Date.now());
  client.begin('Night Herons', 'NH');
  return client;
}

/** The game on paper, with what its player can see and do. */
async function play(client: Client) {
  const screen = draw(() => <App client={client} restart={quiet} />);
  await screen.redraw();
  const only = (test: (mark: Mark) => boolean) => screen.all().filter(test);
  const tabs = () => only((m) => m.parentNode?.localName === 'nav');
  return {
    client,
    screen,
    only,
    tabs,
    title: () => only((m) => m.localName === 'h1')[0]!.text,
    /** What can be pressed besides the tabs and the way out of the tutorial. */
    asked: () => only((m) => canPress(m) && !tabs().includes(m) && !is(m, 'skip')),
    lit: () => only((m) => is(m, 'lit') && !inert(m)),
    press: async (mark: Mark) => {
      wait(600); // Longer than a double tap.
      await screen.redraw(() => mark.hear('click'));
    },
    go: (to: string) =>
      screen.redraw(() => {
        location.hash = to;
        heard.hashchange!({});
      }),
  };
}
type Playing = Awaited<ReturnType<typeof play>>;

/** What every step has its player press, one after the other, and the tabs that are open by then. */
const ASKS: Record<StepId, { press: string[]; tabs: Page[] }> = {
  match: { press: ['Next'], tabs: ['home'] },
  drill: { press: ['Drill '], tabs: ['home'] },
  drilled: { press: ['Next'], tabs: ['home'] },
  build: { press: ['Upgrade Partnerships Desk '], tabs: ['home'] },
  built: { press: ['Next'], tabs: ['home'] },
  report: { press: ['Next'], tabs: ['home', 'scouts'] },
  sign: { press: ['Sign '], tabs: ['home', 'scouts'] },
  swap: { press: ['{new}, ', '{old}, '], tabs: ['home', 'squad', 'scouts'] },
  swapped: { press: ['Next'], tabs: ['home', 'squad', 'scouts'] },
  level: { press: ['Upgrade scouting to level 2, '], tabs: ['home', 'squad', 'scouts'] },
  done: { press: ['Play on'], tabs: [] },
};
const COUNTED = STEP_IDS.filter((id) => id !== 'done');

/** Press what is asked for until a step begins, or until all is done. Look at the screen before every press. */
async function playTo(game: Playing, end: StepId | null, look: (id: StepId, words: string) => unknown = quiet) {
  for (const id of STEP_IDS.slice(STEP_IDS.indexOf(game.client.state.tutorial!))) {
    if (id === end) return;
    await game.go(STEPS[id].page);
    for (const words of ASKS[id].press) {
      await look(id, words);
      await game.press(game.asked()[0]!);
    }
  }
}

describe('the tutorial on screen', () => {
  for (const seed of [3, 7, 25]) {
    it(`is played by pressing what is lit, and nothing else can be pressed (team ${seed})`, async () => {
      const game = await play(fresh(seed));
      const { client, screen, asked, lit } = game;
      await playTo(game, null, (id, words) => {
        expect(client.state.tutorial).toBe(id);
        const names = swapNames(client.state);
        const start = words.replace('{new}', names?.new ?? '').replace('{old}', names?.old ?? '');
        for (const mark of asked()) expect(nameOf(mark).startsWith(start), id + ': ' + nameOf(mark)).toBe(true);
        // Any of the five drills will do, and anybody with a plus. Everywhere else there is one thing to press.
        if (id === 'sign') for (const mark of asked()) expect(mark.parentNode!.text).toContain('+');
        else expect(asked()).toHaveLength(id === 'drill' ? 5 : 1);
        // A step that is only read lights what it is about. In the others that is what to press.
        if ((STEPS[id] as StepDef).deed) expect(lit()).toEqual(asked());
        else if (id !== 'done') expect(lit()).not.toEqual([]);
        // The rest of the page is dark, and out of reach for a keyboard or a screen reader as well.
        for (const part of game.only((m) => m.attributes.has('data-spot'))) expect(inert(part), id).toBe(is(part, 'dim'));
        expect(screen.text()).not.toMatch(/undefined|NaN|\{\w+\}/);
        expect(client.toast).toBeNull(); // The card says it all.
      });
      expect(client.state.tutorial).toBeNull();
    });
  }

  it('opens one page after another, and no address or number key gets past a lock', async () => {
    const game = await play(fresh(7));
    const { screen, tabs, title, asked, lit, go } = game;
    for (const id of COUNTED) {
      await playTo(game, id);
      const open = ASKS[id].tabs;
      const { page }: StepDef = STEPS[id];
      for (const [i, to] of PAGES.entries()) {
        const shown = open.includes(to) ? to : page;
        await go(to);
        expect([title(), location.hash], id + ' at #' + to).toEqual([TABS[shown], '#' + shown]);
        // On another page there is nothing to press but the tab of the right one.
        if (shown !== page) {
          expect(asked()).toEqual([]);
          expect(lit().map((mark) => mark.attributes.get('href'))).toEqual(['#' + page]);
        }
        await go(page);
        await screen.redraw(() => heard.keydown!({ key: String(i + 1), target: {} }));
        expect(location.hash, id + ', key ' + (i + 1)).toBe('#' + (open.includes(to) ? to : page));
        await go(page);

        const tab = tabs()[i]!;
        expect(tab.text).toBe(TABS[to] + (open.includes(to) ? '' : ' (locked)'));
        expect(tab.attributes.get('href')).toBe(open.includes(to) ? '#' + to : undefined);
      }
    }
  });

  it('leaves out whatever has not opened yet', async () => {
    /** On the page of every ordinary career. */
    const later = {
      home: ['Power to go up', 'always play', 'All round', 'x10', 'to collect'],
      squad: ['Team stats', 'One more place', 'to collect'],
      scouts: ['New now', 'AllBetter', 'to collect'],
    };
    const pages = Object.keys(later) as (keyof typeof later)[];
    const ordinary = await play(open(newGame(7)));
    for (const page of pages) {
      await ordinary.go(page);
      for (const words of later[page]) expect(ordinary.screen.text()).toContain(words);
    }
    const game = await play(fresh(7));
    for (const id of COUNTED) {
      await playTo(game, id);
      for (const page of pages.filter((p) => ASKS[id].tabs.includes(p))) {
        await game.go(page);
        for (const words of later[page]) expect(game.screen.text(), id + ' on ' + page).not.toContain(words);
      }
    }
  });

  it('shows what a deed has done', async () => {
    const game = await play(fresh(7));
    const numbers = () => game.only((m) => m.localName === 'dd' && is(m, 'step')).map((m) => m.text.split(' to ').map((n) => parseFloat(n.replace(/^\$/, ''))));
    for (const id of ['drilled', 'built', 'swapped'] as const) {
      await playTo(game, id);
      expect(numbers().length).toBeGreaterThan(0);
      for (const [before, after] of numbers()) expect(after, id).toBeGreaterThan(before!);
    }
  });

  it('counts a drill as one point more, also where a stat ends in a half', async () => {
    const game = await play(fresh(25));
    await playTo(game, 'drill');
    const reaction = () => Number(game.only((m) => is(m, 'upgrade') && m.text.startsWith('Reaction'))[0]!.text.match(/\d\d/));
    const before = reaction();
    await game.press(game.asked().find((m) => nameOf(m).startsWith('Drill Reaction'))!);
    expect(reaction()).toBe(before + 1);
    // And the Squad page, once it is open, says the same.
    game.client.send({ type: 'tutorial', go: 'skip' });
    await game.go('squad');
    const onSquad = game.only((m) => m.localName === 'div' && /^REA\d+$/.test(m.text));
    expect(onSquad.map((m) => m.text)).toEqual(['REA' + (before + 1)]);
  });

  it('says who chips in, and how much', async () => {
    const game = await play(fresh(7));
    for (const [before, after] of [['drilled', 'build'], ['report', 'sign'], ['swapped', 'level']] as const) {
      await playTo(game, before);
      const { cash } = game.client.state;
      await playTo(game, after);
      const gift = game.client.state.cash - cash;
      expect(gift).toBeGreaterThan(0);
      expect(game.screen.text()).toContain(' chips in ' + money(gift) + '.');
    }
    // Whoever takes their time has earned the money by then.
    const slow = await play(fresh(7));
    await playTo(slow, 'drilled');
    wait(120_000);
    slow.client.tick(Date.now());
    await playTo(slow, 'build');
    expect(slow.screen.text()).not.toContain('chips in');
  });

  it('is skipped with two presses, and a double tap is only one', async () => {
    for (const id of COUNTED) {
      const game = await play(fresh(7));
      await playTo(game, id);
      const { client, screen, only, title, press } = game;
      const before = title();
      const skip = () => only((m) => is(m, 'skip'))[0]!;
      await press(skip());
      wait(200);
      await screen.redraw(() => skip().hear('click'));
      expect(client.state.tutorial).toBe(id);
      await press(skip());
      expect(client.state.tutorial).toBeNull();
      expect(title()).toBe(before); // Nobody is sent anywhere.
      expect(screen.text()).not.toMatch(/locked|tutorial/);
    }
  });

  it('ends with a page that goes through every tab that has just opened', async () => {
    const game = await play(fresh(7));
    await playTo(game, 'done');
    const { client, screen, title, asked, press, tabs } = game;
    expect(title()).toBe(STEPS.done.title);
    expect(screen.text()).toContain('in 2:00');
    const opens = PAGES.filter((p) => !ASKS.level.tabs.includes(p));
    for (const id of opens) expect(game.only((m) => m.localName === 'h2').map((m) => m.text)).toContain(TABS[id]);

    // Right after the press that led here, a second one would be a double tap.
    await screen.redraw(() => asked()[0]!.hear('click'));
    expect(client.state.tutorial).toBe('done');
    // Whoever takes their time is not told that it still takes two minutes.
    wait(150_000);
    await screen.redraw(() => client.tick(Date.now()));
    expect(screen.text()).toContain('back from their course.');
    await press(asked()[0]!);
    expect([client.state.tutorial, title(), location.hash]).toEqual([null, 'Home', '#home']);
    expect(tabs().every((tab) => tab.attributes.has('href'))).toBe(true);
  });

  it('goes on where it was after an absence', async () => {
    const careers = new Map<StepId, GameState>();
    const game = await play(fresh(7));
    await playTo(game, null, (id) => careers.set(id, structuredClone(game.client.state)));
    expect([...careers.keys()]).toEqual(STEP_IDS);
    for (const [id, state] of careers) {
      for (const seconds of [1, 20 * 60]) {
        const { client, screen, asked, press, go } = await play(open(state, seconds));
        if (client.away) await press(asked()[0]!); // "Back to work"
        expect(client.state.tutorial).toBe(id);
        await go(STEPS[id].page);
        expect(screen.text()).toContain(STEPS[id].title);
        expect(asked(), id + ' after ' + seconds + ' s').not.toEqual([]);
      }
    }
  });

  it('tells how a season went without what it takes to go up', async () => {
    const { client, screen } = await play(fresh(7));
    const news = new Set<string>();
    for (let i = 0; i < 400; i++) {
      wait(2000);
      client.tick(Date.now());
      if (client.toast) news.add(client.toast.text);
    }
    await screen.redraw();
    expect([...news].join()).toMatch(/Finished/);
    expect([...news].join()).not.toMatch(/Going up|match-ups/);
  });

  it('leaves no trace in any other career', () => {
    for (const state of [newGame(3), clubAt(4, 7), clubAt(27, 6)]) {
      const client = open(state);
      for (const page of PAGES) {
        const html = renderToString(<Game client={client} now={NOW} page={page} />);
        expect(html).not.toMatch(/data-s|inert|\(locked\)|class="([^"]* )?(guide|part|lit|dim|with-lock)[ "]/);
        expect(html.match(/<nav.*<\/nav>/s)![0].match(/<a [^>]*href="#/g)).toHaveLength(PAGES.length);
      }
    }
  });
});
