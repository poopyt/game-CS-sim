import { useEffect, useState } from 'preact/hooks';
import { FACILITY_IDS } from '../content/facilities.ts';
import { rankName } from '../content/leagues.ts';
import { ROLE_IDS, ROLES } from '../content/roles.ts';
import { makeTag } from '../content/names.ts';
import { tier } from '../content/tiers.ts';
import {
  canStartEra,
  facilityLevel,
  facilityPrice,
  facilityUnlocked,
  ratingIn,
  signingFee,
  sponsorRate,
  squadPower,
  starter,
  trainingPrice,
  type GameState,
} from '../engine/index.ts';
import { compact, money, percent, power, rate, span } from '../narration/format.ts';
import type { PageProps } from './bits.tsx';
import type { Client } from './client.ts';
import { ClubPage } from './pages/club.tsx';
import { HqPage } from './pages/hq.tsx';
import { LeaguePage } from './pages/league.tsx';
import { MatchPage } from './pages/match.tsx';
import { SquadPage } from './pages/squad.tsx';

const PAGES = [
  { id: 'match', number: 100, name: 'Match', view: MatchPage, waiting: () => false },
  { id: 'squad', number: 200, name: 'Squad', view: SquadPage, waiting: squadWaiting },
  { id: 'hq', number: 300, name: 'HQ', view: HqPage, waiting: hqWaiting },
  { id: 'league', number: 400, name: 'League', view: LeaguePage, waiting: () => false },
  { id: 'club', number: 500, name: 'Club', view: ClubPage, waiting: canStartEra },
] as const;

function pageFromHash() {
  return PAGES.find((p) => '#' + p.id === location.hash) ?? PAGES[0];
}

/** Redraw on every tick: the whole game is a few dozen lines of text, so this is cheap. */
function useNow(client: Client): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => client.subscribe(() => setNow(Date.now())), [client]);
  return now;
}

export function App({ client, restart }: { client: Client; restart: () => void }) {
  const now = useNow(client);
  const [page, setPage] = useState(pageFromHash);

  useEffect(() => {
    const follow = () => {
      setPage(pageFromHash());
      document.getElementById('page')?.scrollTo(0, 0);
    };
    // Number keys jump between pages, the way a remote control would.
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      const target = PAGES[Number(e.key) - 1];
      if (target) location.hash = target.id;
    };
    addEventListener('hashchange', follow);
    addEventListener('keydown', press);
    return () => {
      removeEventListener('hashchange', follow);
      removeEventListener('keydown', press);
    };
  }, []);

  if (client.taken) return <Elsewhere takeBack={restart} />;
  if (client.fresh) return <Welcome client={client} />;
  if (client.away) return <WhileAway client={client} now={now} />;

  const View = page.view;
  return (
    <div class={'app ' + page.id}>
      <Header client={client} number={page.number} now={now} />
      <main id="page" key={page.id}>
        <h1>{page.name}</h1>
        <View client={client} now={now} />
      </main>
      {/* On a wide screen the match stays on air beside whatever you are doing. */}
      {page.id !== 'match' && (
        <aside aria-label="Live match">
          <MatchPage client={client} now={now} />
        </aside>
      )}
      <nav aria-label="Pages">
        {PAGES.map((p) => (
          <a key={p.id} href={'#' + p.id} class={p.id} aria-current={p.id === page.id ? 'page' : undefined}>
            {p.name}
            {p.waiting(client.state) && <i aria-label="something to do here" />}
          </a>
        ))}
      </nav>
    </div>
  );
}

function Header(props: { client: Client; number: number; now: number }) {
  const { client, number, now } = props;
  const { state, unsaved } = client;
  const date = new Date(now);
  const day = date.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
  return (
    <header>
      <p class="service">
        <span>P{number}</span>
        <span class={unsaved ? 'bad' : ''}>{unsaved ? 'Not saving!' : 'Eco Round'}</span>
        <span>
          {day} {date.toLocaleTimeString('en-GB')}
        </span>
      </p>
      <p class="cash">
        <strong>{money(state.cash)}</strong>
        <span>{rate(sponsorRate(state))} a second</span>
      </p>
      <p class="where">
        <span>{rankName(state.league.rank)}</span>
        <span>Power {power(squadPower(state))}</span>
      </p>
    </header>
  );
}

function Elsewhere({ takeBack }: { takeBack: () => void }) {
  return (
    <div class="app card">
      <main id="page">
        <h1>Playing elsewhere</h1>
        <p>This career is open in another tab or on another device, so it has stopped here.</p>
        <button type="button" class="key" onClick={takeBack}>
          Play here instead
        </button>
      </main>
    </div>
  );
}

function Welcome({ client }: { client: Client }) {
  const [name, setName] = useState('');
  const tag = name.trim() ? makeTag(name).replace(/[^A-Z0-9]/g, '') || 'ECO' : '';
  return (
    <div class="app card">
      <main id="page">
        <h1>Eco Round</h1>
        <p>
          In a tactical shooter, an eco round is the one where you spend nothing and try to win anyway. That is this whole game.
          Nothing in it is for sale.
        </p>
        <p>
          You run five nobodies out of a basement. They play matches around the clock, whether you are watching or not. Train
          them, build the club around them, and sign better players as word gets out. There are thirty divisions above you.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            client.begin(name.trim() || 'Basement Five', tag || 'B5');
          }}
        >
          <label for="team-name">Name your team</label>
          <input
            id="team-name"
            maxLength={24}
            autocomplete="off"
            placeholder="Basement Five"
            value={name}
            onInput={(e) => setName(e.currentTarget.value)}
          />
          <button type="submit" class="key">
            Play the first match
          </button>
        </form>
      </main>
    </div>
  );
}

function WhileAway({ client }: PageProps) {
  const away = client.away!;
  const star = client.state.players.find((p) => p.id === away.star);
  return (
    <div class="app card">
      <main id="page">
        <h1>While you were away</h1>
        <p class="lead">{span(away.secondsAway)}, and the squad never stopped.</p>
        <p class="haul">{money(away.cash)}</p>
        <ul class="plain">
          <li>
            Won {compact(away.wins)} of {compact(away.matches)} matches <b>{percent(away.wins / Math.max(1, away.matches))}</b>
          </li>
          <li>
            New fans <b>{compact(away.fans)}</b>
          </li>
          {away.titles > 0 && (
            <li>
              Seasons won <b>{compact(away.titles)}</b>
            </li>
          )}
          {away.toRank > away.fromRank && (
            <li>
              Promoted to <b>{rankName(away.toRank)}</b>
            </li>
          )}
          {star && (
            <li>
              Player of the week <b>{star.handle}</b>
            </li>
          )}
          {away.found.map(({ role, player }) => (
            <li key={role}>
              Scouted: {player.handle}{' '}
              <b>
                {tier(player.tier).name} {ROLES[role].name}
              </b>
            </li>
          ))}
        </ul>
        <button
          type="button"
          class="key"
          onClick={() => {
            client.dismissAway();
            location.hash = 'squad';
          }}
        >
          Spend it
        </button>
      </main>
    </div>
  );
}

/** Is there something worth doing on a page you are not looking at? */
function squadWaiting(state: GameState): boolean {
  if (ROLE_IDS.some((role) => trainingPrice(state.training[role]) <= state.cash)) return true;
  return ROLE_IDS.some((role) => {
    const found = state.scouting.shortlist[role];
    return found && ratingIn(found, role) > ratingIn(starter(state, role), role) && signingFee(state, found) <= state.cash;
  });
}

function hqWaiting(state: GameState): boolean {
  return FACILITY_IDS.some((id) => facilityUnlocked(state, id) && facilityPrice(id, facilityLevel(state, id)) <= state.cash);
}
