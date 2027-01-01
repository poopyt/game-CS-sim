import { useEffect, useState } from 'preact/hooks';
import type { Feature } from '../content/tutorial.ts';
import { isOpen, nextFixture, rewardsReady, sponsorRate, type GameState } from '../engine/index.ts';
import { compact, money, rate } from '../narration/format.ts';
import { dayOf, type Client } from './client.ts';
import { AllYours, Elsewhere, Welcome, WhileAway } from './cover.tsx';
import { Guide, Part, stepOf } from './guide.tsx';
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

/** `opens` is what the tutorial has to get to first. */
const PAGES = [
  { id: 'home', name: 'Home', opens: null, view: HomePage, waiting: homeWaiting as Waiting },
  { id: 'squad', name: 'Squad', opens: 'squad', view: SquadPage, waiting: squadWaiting as Waiting },
  { id: 'scouts', name: 'Scouts', opens: 'scouts', view: ScoutsPage, waiting: scoutsWaiting as Waiting },
  { id: 'league', name: 'League', opens: 'everything', view: LeaguePage, waiting: nothing },
  { id: 'goals', name: 'Goals', opens: 'everything', view: GoalsPage, waiting: nothing },
  { id: 'club', name: 'Club', opens: 'everything', view: ClubPage, waiting: clubWaiting as Waiting },
  { id: 'settings', name: 'Settings', opens: 'everything', view: SettingsPage, waiting: nothing },
] as const;
type Page = (typeof PAGES)[number];

const canOpen = (state: GameState, { opens }: { opens: Feature | null }) => opens === null || isOpen(state, opens);

function pageFromHash(): Page {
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
  const { state } = client;
  const [asked, setPage] = useState(pageFromHash);
  // The tutorial keeps pages locked. Whoever asks for one of those gets the page of the step they are at.
  const step = stepOf(state);
  const page = step && (step.spot === null || !canOpen(state, asked)) ? PAGES.find((p) => p.id === step.page)! : asked;

  // Correct the address as well, or the locked page would come up as soon as it opens.
  useEffect(() => {
    if (page === asked) return;
    history.replaceState(null, '', '#' + page.id);
    setPage(page);
  }, [page, asked]);

  useEffect(() => {
    const follow = () => {
      setPage(pageFromHash());
      // In the tutorial, the card decides what is in view.
      if (!client.state.tutorial) document.getElementById('page')?.scrollTo(0, 0);
    };
    // Number keys jump between pages.
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      const target = PAGES[Number(e.key) - 1];
      if (target && canOpen(client.state, target)) location.hash = target.id;
    };
    addEventListener('hashchange', follow);
    addEventListener('keydown', press);
    return () => {
      removeEventListener('hashchange', follow);
      removeEventListener('keydown', press);
    };
  }, [client]);

  if (client.taken) return <Elsewhere takeBack={restart} />;
  if (client.fresh) return <Welcome client={client} />;
  if (client.away) return <WhileAway client={client} />;
  if (state.tutorial === 'done') return <AllYours client={client} />;
  return <Game client={client} now={now} page={page.id} />;
}

export function Game({ client, now, page }: { client: Client; now: number; page: Page['id'] }) {
  const { state, toast } = client;
  const { name, view: View } = PAGES.find((p) => p.id === page)!;
  const rewards = rewardsReady(state, dayOf(now));
  const step = stepOf(state);
  const everything = isOpen(state, 'everything');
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
        {everything && (
          <a class="wallet" href="#goals" aria-label={compact(state.clout) + ' clout'}>
            <Coin />
            {compact(state.clout)}
          </a>
        )}
      </header>
      {step && <Guide client={client} page={page} />}
      {/* A page that the tutorial has narrowed down starts afresh once it is over. */}
      <main id="page" key={step ? page + ', guided' : page}>
        <View client={client} now={now} />
      </main>
      {/* On a wide screen the match stays on beside whatever you are doing. */}
      <aside aria-label="Match">
        <Part state={state} spot="live" lit>
          <LivePanel client={client} now={now} />
        </Part>
        {everything && <NextMatch client={client} fixture={nextFixture(state)} />}
      </aside>
      <p class={'toast ' + (toast?.tone ?? '')} role="status">
        {toast?.text}
      </p>
      <nav aria-label="Pages">
        {PAGES.map((p) => {
          const open = canOpen(state, p);
          const next = step?.page === p.id && p.id !== page;
          return (
            <a
              key={p.id}
              class={open ? (next ? 'lit' : undefined) : 'locked'}
              href={open ? '#' + p.id : undefined}
              aria-current={p.id === page ? 'page' : undefined}
            >
              <Icon id={open ? p.id : 'lock'} />
              {p.name}
              {!open && <span class="hidden"> (locked)</span>}
              {!everything ? null : p.id === 'goals' ? (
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
          );
        })}
      </nav>
    </div>
  );
}
