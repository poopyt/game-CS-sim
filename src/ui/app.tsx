import { useEffect, useState } from 'preact/hooks';
import { nextFixture, rewardsReady, sponsorRate, type GameState } from '../engine/index.ts';
import { compact, money, rate } from '../narration/format.ts';
import { dayOf, type Client } from './client.ts';
import { Elsewhere, Welcome, WhileAway } from './cover.tsx';
import { Coin, Icon } from './icons.tsx';
import { LivePanel, MatchBar } from './live.tsx';
import { ClubPage, clubWaiting } from './pages/club.tsx';
import { GoalsPage } from './pages/goals.tsx';
import { HomePage, homeWaiting } from './pages/home.tsx';
import { LeaguePage } from './pages/league.tsx';
import { ScoutsPage, scoutsWaiting } from './pages/scouts.tsx';
import { SettingsPage } from './pages/settings.tsx';
import { SquadPage, squadWaiting } from './pages/squad.tsx';
import { NextMatch } from './plans.tsx';

type Waiting = (state: GameState, client: Client) => boolean;
const nothing: Waiting = () => false;

const PAGES = [
  { id: 'home', name: 'Home', view: HomePage, waiting: homeWaiting as Waiting },
  { id: 'squad', name: 'Squad', view: SquadPage, waiting: squadWaiting as Waiting },
  { id: 'scouts', name: 'Scouts', view: ScoutsPage, waiting: scoutsWaiting as Waiting },
  { id: 'league', name: 'League', view: LeaguePage, waiting: nothing },
  { id: 'goals', name: 'Goals', view: GoalsPage, waiting: nothing },
  { id: 'club', name: 'Club', view: ClubPage, waiting: clubWaiting as Waiting },
  { id: 'settings', name: 'Settings', view: SettingsPage, waiting: nothing },
] as const;

function pageFromHash() {
  return PAGES.find((p) => '#' + p.id === location.hash) ?? PAGES[0];
}

/** Redraw on every tick. Anything heavy on a page is memoized there. */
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
    // Number keys jump between pages.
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
  if (client.away) return <WhileAway client={client} />;
  return <Game client={client} now={now} page={page.id} />;
}

export function Game({ client, now, page }: { client: Client; now: number; page: (typeof PAGES)[number]['id'] }) {
  const { state, toast } = client;
  const { name, view: View } = PAGES.find((p) => p.id === page)!;
  const rewards = rewardsReady(state, dayOf(now));
  return (
    <div class="app">
      <MatchBar client={client} now={now} />
      <header>
        <h1>{name}</h1>
        {client.unsaved && <p class="unsaved">Not saving</p>}
        <p class="cash">
          <b>{money(state.cash)}</b>
          <span>+{rate(sponsorRate(state))}/s</span>
        </p>
        <a class="wallet" href="#goals" aria-label={compact(state.clout) + ' clout'}>
          <Coin />
          {compact(state.clout)}
        </a>
      </header>
      <main id="page" key={page}>
        <View client={client} now={now} />
      </main>
      {/* On a wide screen the match stays on beside whatever you are doing. */}
      <aside aria-label="Match">
        <LivePanel client={client} now={now} />
        <NextMatch client={client} fixture={nextFixture(state)} />
      </aside>
      <p class={'toast ' + (toast?.tone ?? '')} role="status">
        {toast?.text}
      </p>
      <nav aria-label="Pages">
        {PAGES.map((p) => (
          <a key={p.id} href={'#' + p.id} aria-current={p.id === page ? 'page' : undefined}>
            <Icon id={p.id} />
            {p.name}
            {p.id === 'goals' ? (
              rewards > 0 && (
                <i class="badge">
                  {rewards}
                  <span class="hidden"> to collect</span>
                </i>
              )
            ) : (
              p.waiting(state, client) && (
                <i class="dot">
                  <span class="hidden"> (something to do)</span>
                </i>
              )
            )}
          </a>
        ))}
      </nav>
    </div>
  );
}
