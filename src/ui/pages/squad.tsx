import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { BALANCE } from '../../balance/config.ts';
import { ROLE_IDS, ROLES, type RoleId } from '../../content/roles.ts';
import { STAT_IDS } from '../../content/stats.ts';
import {
  bench,
  drillPower,
  experience,
  isOpen,
  knows,
  lineupWith,
  newcomer,
  notYet,
  offPosition,
  powerIn,
  rosterMax,
  sellPrice,
  slotPrice,
  squadPower,
  squadSheet,
  starter,
  statsIn,
  teamStats,
  type GameState,
  type Player,
} from '../../engine/index.ts';
import { compact, count, money } from '../../narration/format.ts';
import { Change, Choice, PriceButton, Rarity, Section, StatRow, SureButton, type PageProps } from '../bits.tsx';
import { PlayerCard } from '../cards.tsx';
import type { Client } from '../client.ts';
import { part, stepOf } from '../guide.tsx';
import { Icon } from '../icons.tsx';

export function SquadPage({ client }: PageProps) {
  const { state } = client;
  const [chosenId, choose] = useState<number | null>(null);
  const chosen = state.players.find((p) => p.id === chosenId) ?? null;
  const now = useRef({ client, chosen });
  now.current = { client, chosen };

  /** First tap picks somebody up, the second one puts them down in somebody's place. */
  const tap = useCallback((id: number) => {
    const { client, chosen } = now.current;
    if (!chosen) return choose(id);
    const swap = chosen.id === id ? null : swapFor(client.state, chosen.id, id);
    if (swap) put(client, swap.role, swap.playerId);
    choose(swap || chosen.id === id ? null : id);
  }, []);

  const step = stepOf(state);
  const everything = isOpen(state, 'everything');
  /** In the tutorial one card is lit at a time: who to send in, then who makes room, then how it turned out. */
  const guided = (player: Player, role?: RoleId): { mood?: 'lit' | 'dim'; off?: boolean } => {
    if (!step) return {};
    const may = (to: RoleId, id: number) => notYet(state, { type: 'assign', role: to, playerId: id }) === null;
    if (step.deed !== 'assign') return { mood: step.spot === 'five' && role === newcomer(state)?.role ? 'lit' : undefined, off: true };
    const lit = chosen ? role !== undefined && may(role, chosen.id) : role === undefined && may(player.role, player.id);
    return { mood: lit ? 'lit' : player === chosen ? undefined : 'dim', off: !lit };
  };
  // The second card can be far from the first one. Whoever plays by keyboard is taken along.
  useLayoutEffect(() => {
    if (step && chosenId !== null) document.querySelector<HTMLElement>('.card.lit')?.focus({ preventScroll: true });
  }, [chosenId]);

  const reserves = bench(state).sort((a, b) => powerIn(state, b, b.role) - powerIn(state, a, a.role));
  const places = rosterMax(state) - state.players.length;
  const change = (id: number) => {
    const swap = chosen && chosen.id !== id ? swapFor(state, chosen.id, id) : null;
    return swap ? squadPower(state, lineupWith(state, swap.role, swap.playerId)) - squadPower(state) : undefined;
  };
  return (
    <div class="squad">
      <div {...part(state, 'five', 'field')}>
        <Backdrop />
        {ROLE_IDS.map((role) => {
          const player = starter(state, role);
          const power = powerIn(state, player, role);
          const off = offPosition(player, role);
          return (
            <div key={role} class={'spot ' + role}>
              <PlayerCard
                id={player.id}
                name={player.handle}
                level={player.rarity}
                role={role}
                power={power}
                away={off ? player.role : undefined}
                lost={off ? 1 - power / powerIn(state, player, player.role) : undefined}
                chosen={player === chosen}
                change={change(player.id)}
                {...guided(player, role)}
                tap={tap}
              />
            </div>
          );
        })}
        <Middle client={client} />
      </div>
      {everything && <TeamStats state={state} />}
      <Section {...part(state, 'bench')} title="Bench" aside={places > 0 ? count(places, 'free place') : 'Full'}>
        <div class="bench">
          {reserves.map((player) => (
            <PlayerCard
              key={player.id}
              id={player.id}
              name={player.handle}
              level={player.rarity}
              role={player.role}
              power={powerIn(state, player, player.role)}
              chosen={player === chosen}
              change={change(player.id)}
              short
              {...guided(player)}
              tap={tap}
            />
          ))}
          {reserves.length === 0 && (
            <a class="empty-card" href="#scouts">
              <Icon id="scouts" />
              Nobody here yet. Scouts can help.
            </a>
          )}
          {everything && state.extraSlots < BALANCE.clout.slotsMax && (
            <div class="empty-card">
              One more place
              <PriceButton label="Add a place to the roster" price={slotPrice(state)} have={state.clout} clout press={() => client.send({ type: 'addSlot' })} />
            </div>
          )}
        </div>
      </Section>
      {everything && chosen && <Inspect key={chosen.id} client={client} player={chosen} done={() => choose(null)} />}
    </div>
  );
}

/** Change the five by hand. Whoever does that has taken over from the coach. */
function put(client: Client, role: RoleId, playerId: number): void {
  if (client.state.auto.five && knows(client.state, 'rotation')) client.send({ type: 'auto', job: 'five', on: false });
  client.send({ type: 'assign', role, playerId });
}

/** Which position changes hands when one card is tapped after another. Two benched players have nothing to swap. */
function swapFor(state: GameState, chosen: number, tapped: number): { role: RoleId; playerId: number } | null {
  const to = ROLE_IDS.find((role) => state.lineup[role] === tapped);
  if (to) return { role: to, playerId: chosen };
  const from = ROLE_IDS.find((role) => state.lineup[role] === chosen);
  return from ? { role: from, playerId: tapped } : null;
}

/** Team Power in the middle of the pentagon, and the shortcut to the most of it. */
function Middle({ client }: { client: Client }) {
  const { state } = client;
  const { gain } = client.bestFive();
  const coached = state.auto.five && knows(state, 'rotation');
  return (
    <div class="team-power">
      <b>{squadPower(state)}</b>
      <span>Team Power</span>
      {coached ? null : gain > 0 ? (
        isOpen(state, 'everything') && (
          <button type="button" class="main" onClick={() => client.send({ type: 'bestFive' })}>
            Best five <Change n={gain} />
          </button>
        )
      ) : (
        <span>Your best five</span>
      )}
      {knows(state, 'rotation') && (
        <button type="button" class="switch" role="switch" aria-checked={state.auto.five} onClick={() => client.send({ type: 'auto', job: 'five', on: !state.auto.five })}>
          Coach picks
        </button>
      )}
    </div>
  );
}

/** A quiet floor plan, and the five lines that hold the squad together. */
function Backdrop() {
  return (
    <svg class="backdrop" viewBox="0 0 354 353" preserveAspectRatio="none" aria-hidden="true">
      <path class="floor" d="M0 0h354v353H0z" />
      <path class="wall" d="M0 92h34v30H0zM0 250h62v16H0zM92 0h16v34H92zM246 0h16v34h-16zM320 92h34v30h-34zM292 250h62v16h-62zM169 318h16v35h-16zM120 196h10v44h-10zM224 196h10v44h-10z" />
      <path class="route" d="M177 353v-40l-60-40v-80l60-60V0" />
      <text x="26" y="46">A</text>
      <text x="312" y="46">B</text>
      <path class="five" d="M177 60 300 149 253 293H101L54 149z" />
    </svg>
  );
}

function TeamStats({ state }: { state: GameState }) {
  const stats = teamStats(squadSheet(state));
  const drilled = drillPower(state);
  return (
    <section class="team-stats">
      <h2>
        Team stats <small>Tap a card to move someone</small>
      </h2>
      <StatRow stats={stats} bars={Math.max(...STAT_IDS.map((stat) => stats[stat])) * 1.1} />
      <p class="facts">{drilled > 0 ? drilled + ' of your Team Power comes from drills. They stay when players go.' : 'The five cards add up to Team Power. Drills come on top.'}</p>
    </section>
  );
}

/** One player up close, in a sheet within reach of the thumb, and everything that can be done with them. */
function Inspect({ client, player, done }: { client: Client; player: Player; done: () => void }) {
  const { state } = client;
  const [teaching, setTeaching] = useState<RoleId | 'open' | null>(null);
  const at = ROLE_IDS.find((role) => state.lineup[role] === player.id);
  const shown = at ?? player.role;
  const extra = Math.round(experience(player));
  const before = squadPower(state);

  // The sheet must not hide the card it is about.
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.querySelector('.card.chosen')?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }, []);

  return (
    <section class="inspect">
      <h2>
        {player.handle}{' '}
        <small>
          <Rarity level={player.rarity} /> {ROLES[player.role].name}
          {player.second && ' and ' + ROLES[player.second].name}
        </small>
        <button type="button" class="ghost icon-only" aria-label="Close" onClick={done}>
          <Icon id="close" />
        </button>
      </h2>
      <StatRow stats={statsIn(state, player, shown)} keys={(stat) => ROLES[shown].weights[stat] >= 0.25} bars={110} />
      <p class="facts">
        {player.matches === 0
          ? 'Has not played for us yet.'
          : count(player.matches, 'match', 'matches') + ', ' + (player.ratingSum / player.matches).toFixed(2) + ' rating, ' + compact(player.kills) + ' kills.'}
        {extra > 0 && ' Experience adds ' + extra + ' to every stat.'}
      </p>
      {teaching === null ? (
        <>
          <h3>{at ? 'Move to' : 'Swap in as'}</h3>
          <Choice
            label={(at ? 'Move ' : 'Swap in ') + player.handle}
            value={at ?? null}
            pick={(role) => {
              if (role !== at) put(client, role, player.id);
              done();
            }}
            options={ROLE_IDS.map((role) => ({
              id: role,
              name: ROLES[role].short,
              note: role === at ? 'Now' : <Change n={squadPower(state, lineupWith(state, role, player.id)) - before} />,
            }))}
          />
          <div class="actions">
            {!at && <SellButton client={client} player={player} sold={done} />}
            <button type="button" class="ghost" onClick={() => setTeaching('open')}>
              Teach a position
            </button>
          </div>
        </>
      ) : (
        <div class="teach">
          <p class="facts">
            A second position costs nothing to play in{player.second && ', and replaces ' + ROLES[player.second].name}. Power there once they know it:
          </p>
          <Choice
            label={'Position to teach ' + player.handle}
            value={teaching === 'open' ? null : teaching}
            pick={setTeaching}
            options={ROLE_IDS.filter((role) => role !== player.role && role !== player.second).map((role) => ({
              id: role,
              name: ROLES[role].name,
              note: powerIn(state, player, role) + ' → ' + powerIn(state, { ...player, second: role }, role),
            }))}
          />
          <div class="actions">
            <PriceButton
              label={'Teach ' + player.handle}
              verb="Teach"
              price={BALANCE.clout.teach}
              have={state.clout}
              clout
              blocked={teaching === 'open'}
              press={() => {
                client.send({ type: 'teach', playerId: player.id, role: teaching as RoleId });
                setTeaching(null);
              }}
            />
            <button type="button" class="ghost" onClick={() => setTeaching(null)}>
              Not now
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function SellButton(props: { client: Client; player: Player; named?: boolean; sold?: () => void }) {
  const { client, player } = props;
  return (
    <SureButton
      ask="Really sell?"
      press={() => {
        client.send({ type: 'sell', playerId: player.id });
        props.sold?.();
      }}
    >
      {'Sell ' + (props.named ? player.handle + ' (' + powerIn(client.state, player, player.role) + ') ' : '') + 'for ' + money(sellPrice(client.state, player))}
    </SureButton>
  );
}

/** Is there a stronger five on the roster than the one that plays? */
export function squadWaiting(_: GameState, client: Client): boolean {
  const { state } = client;
  return !(state.auto.five && knows(state, 'rotation')) && client.bestFive().gain > 0;
}
