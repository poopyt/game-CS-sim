import { readFileSync } from 'node:fs';
import type { VNode } from 'preact';
import renderToString from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import { FACILITIES } from '../../src/content/facilities.ts';
import { PAGE_IDS } from '../../src/content/pages.ts';
import { ROLE_IDS } from '../../src/content/roles.ts';
import { advance, newGame, readSave, Rng, rosterMax, run, sponsorRate, writeSave, type GameState } from '../../src/engine/index.ts';
import { rollPlayer } from '../../src/engine/players.ts';
import { tellRound } from '../../src/narration/commentary.ts';
import { rate } from '../../src/narration/format.ts';
import { Game } from '../../src/ui/app.tsx';
import { Client } from '../../src/ui/client.ts';
import { Broken, Elsewhere, Unreachable, Welcome, WhileAway } from '../../src/ui/cover.tsx';
import { onAir, told } from '../../src/ui/on-air.ts';
import type { SaveSlot } from '../../src/ui/storage.ts';
import { clubAt, HOUR } from '../helpers.ts';

const NOW = Date.UTC(2030, 5, 15, 12);
const PAGES = ['home', 'squad', 'scouts', 'league', 'goals', 'club', 'settings'] as const;
const quiet = () => {};

const nowhere: SaveSlot = { local: false, every: 15_000, failing: false, onTaken: quiet, load: async () => null, save: quiet };

/** Open a career on screen, as if it had been closed for so many seconds. */
function open(state: GameState, closedFor = 1): Client {
  const client = new Client(nowhere, writeSave(state, NOW - closedFor * 1000), NOW);
  client.tick(NOW);
  return client;
}

/** Fill every place on the roster. */
function fullRoster(state: GameState): GameState {
  const rng = new Rng(99);
  while (state.players.length < rosterMax(state)) {
    state.players.push(rollPlayer(rng, state.nextPlayerId++, ROLE_IDS[state.players.length % 5]!, state.players.length % 5, state.players));
  }
  return state;
}

const CAREERS: Record<string, () => GameState> = {
  'a new team': () => newGame(3),
  'an hour in': () => {
    const state = newGame(4);
    for (let i = 0; i < 12; i++) {
      advance(state, 300, quiet);
      run(state, { type: 'drillEvenly' });
    }
    return state;
  },
  'a full playbook and a full roster': () => {
    const state = fullRoster(clubAt(27, 6));
    state.pages = [...PAGE_IDS];
    state.legacy = 29;
    state.scouting.level = 10;
    state.scouting.wanted = 'sniper';
    state.players.forEach((p, i) => (p.matches = i * 400));
    state.cash = 1e12;
    advance(state, 200, quiet);
    return state;
  },
  'pages left to choose': () => ({ ...clubAt(4, 7), legacy: 20 }),
  'a play-off': () => {
    const state = clubAt(5, 8);
    state.league.playoff = { target: 6, won: 1, lost: 1 };
    return state;
  },
  'scouts at work': () => {
    const state = clubAt(9, 9);
    state.cash = 1e9;
    run(state, { type: 'upgradeScouts' });
    advance(state, 100, quiet);
    return state;
  },
  'past the top of the ladder': () => clubAt(34, 10),
  'a career from the first version': () => readSave(readFileSync(new URL('../fixtures/v1-day9.json', import.meta.url), 'utf8')).state,
};

/** What must hold for anything we draw. */
function check(screen: VNode): string {
  const html = renderToString(screen);
  expect(html).not.toMatch(/NaN|undefined|Infinity|\[object|\{n\}|\{rarity\}/);
  for (const [button, , inside] of html.matchAll(/<button([^>]*)>(.*?)<\/button>/gs)) {
    const words = inside!.replace(/<[^>]*>/g, '').trim();
    expect(words || button.includes('aria-label'), button).toBeTruthy();
  }
  const ids = [...html.matchAll(/ id="([^"]*)"/g)].map((m) => m[1]);
  expect(new Set(ids).size).toBe(ids.length);
  return html;
}

describe('pages', () => {
  for (const [name, career] of Object.entries(CAREERS)) {
    it(`draw for ${name}`, () => {
      const client = open(career());
      for (const page of PAGES) check(<Game client={client} now={NOW} page={page} />);
    });
  }

  it('show the five starters and everybody else on the squad page', () => {
    const client = open(CAREERS['a full playbook and a full roster']!());
    const html = check(<Game client={client} now={NOW} page="squad" />);
    for (const { handle } of client.state.players) expect(html).toContain(handle);
    expect(html.match(/class="spot /g)).toHaveLength(5);
  });

  it('lock player upgrades until they open, then offer them for the five', () => {
    const squad = (rank: number) => check(<Game client={open(clubAt(rank, 3))} now={NOW} page="squad" />);
    expect(squad(17)).toContain('Opens in Continental League III');
    expect(squad(17)).not.toContain('Player to upgrade');
    expect(squad(18)).toContain('Player to upgrade');
    expect(squad(18)).toContain('0/20');
  });

  it.each(['partnerships', 'studio'] as const)('say what the next level of the %s upgrade adds to the cash per second on top', (facility) => {
    const state = clubAt(22, 5);
    state.facilities = { partnerships: 81, travel: 72, studio: 54, coaches: 25 };
    state.cash = 1e12;
    const client = open(state);
    const html = () => check(<Game client={client} now={NOW} page="home" />);
    const before = sponsorRate(client.state);
    expect(html()).toContain(`<span>+${rate(before)}/s</span>`);

    const note = html().split(FACILITIES[facility].name)[1]!;
    client.send({ type: 'build', facility, levels: 1 });
    const after = sponsorRate(client.state);
    expect(note).toContain(`+${rate(after - before)} cash per second`);
    expect(rate(after)).not.toBe(rate(before));
    expect(html()).toContain(`<span>+${rate(after)}/s</span>`);
  });

  it('tell a round while it is played, and never say more than can be seen', () => {
    const state = clubAt(10, 6);
    while (!state.match) advance(state, 1, quiet);
    const client = open(state);
    const rounds = new Set<number>();
    for (let now = NOW; client.state.match?.seed === state.match.seed; now += 250) {
      client.tick(now);
      const moment = onAir(client, now)!;
      // There is one panel for narrow screens and one for wide ones.
      const panel = check(<Game client={client} now={now} page="home" />).split('<section class="live">')[1]!;
      expect(panel.match(/class="arena"/g)).toHaveLength(1);
      if (!moment.live) break;
      const { show, done, progress } = moment;
      const happened = tellRound(told(show), show.result.log[done]!, done).filter(({ at }) => at <= progress);
      // Both sides' money comes first. What is left of the round before looks different.
      const feed = panel.split('<ol class="feed">')[1]!.split('</ol>')[0]!;
      const lines = [...feed.matchAll(/<li class="(?:us|them|neutral)">(?:<abbr.*?<\/abbr>)?(.*?)<\/li>/g)].map(([, text]) => text);
      expect(lines).toHaveLength(Math.min(4, happened.length + 1));
      if (happened.length) expect(lines[0]).toBe(happened.at(-1)!.text);
      rounds.add(done);
    }
    expect(rounds.size).toBe(client.finished!.broadcast.result.rounds);
  });

  it('offer no way to pay for anything', () => {
    for (const career of Object.values(CAREERS)) {
      const client = open(career());
      for (const page of PAGES) {
        expect(check(<Game client={client} now={NOW} page={page} />)).not.toMatch(/purchase|store|[€£]|USD|watch an ad/i);
      }
    }
  });
});

describe('covers', () => {
  it('draw', () => {
    check(<Welcome client={new Client(nowhere, null, NOW)} />);
    check(<Welcome client={new Client({ ...nowhere, local: true }, null, NOW)} />);
    check(<Elsewhere takeBack={quiet} />);
    check(<Unreachable retry={quiet} />);
    check(<Broken saved="{" error={new Error('No.')} startOver={quiet} />);
  });

  it('report on time away, and say so once the squad has slowed down', () => {
    const night = open(clubAt(10, 3), 9 * HOUR);
    expect(night.away).not.toBeNull();
    const html = check(<WhileAway client={night} />);
    expect(html).toContain('half speed');
    expect(html).not.toContain('slow down, so');
    expect(check(<WhileAway client={open(clubAt(10, 3), 100 * HOUR)} />)).toContain('slow down, so');
  });
});
