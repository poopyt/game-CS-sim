import { memo } from 'preact/compat';
import { useState } from 'preact/hooks';
import { BALANCE } from '../../balance/config.ts';
import { RARITIES } from '../../content/rarities.ts';
import { ROLE_IDS, ROLES, type RoleId } from '../../content/roles.ts';
import { SCOUT_LEVELS, scoutLevel, TOP_SCOUT_LEVEL } from '../../content/scouts.ts';
import {
  bench,
  holdSlots,
  improvement,
  knows,
  kept,
  nextScouts,
  powerIn,
  rosterMax,
  rushPrice,
  statsIn,
  type GameState,
  type Listing,
} from '../../engine/index.ts';
import { clock, count, money, span } from '../../narration/format.ts';
import { Bar, Change, Choice, classes, PriceButton, Rarity, Section, StatRow, type PageProps } from '../bits.tsx';
import type { Client } from '../client.ts';
import { Icon } from '../icons.tsx';
import { Portrait } from '../portrait.tsx';
import { SellButton } from './squad.tsx';

type Tab = 'report' | 'level';
type Filter = 'all' | 'better' | RoleId;

export function ScoutsPage({ client }: PageProps) {
  const [tab, setTab] = useState<Tab>('report');
  const { scouting } = client.state;
  const building = scouting.upgradeDoneAt !== null;
  return (
    <>
      <Choice
        class="tabs"
        label="Scouts"
        value={tab}
        pick={setTab}
        options={[
          { id: 'report', name: 'Report (' + scouting.report.length + ')' },
          { id: 'level', name: 'Scouting level ' + scouting.level + (building ? ' → ' + (scouting.level + 1) : '') },
        ]}
      />
      {tab === 'report' ? <Report client={client} /> : <Level client={client} />}
    </>
  );
}

// --- The report ------------------------------------------------------------

function Report({ client }: { client: Client }) {
  const { state } = client;
  const { scouting } = state;
  const [filter, setFilter] = useState<Filter>('all');
  const role = filter === 'all' || filter === 'better' ? null : filter;
  const fits = (l: Listing) => (role ? l.player.role === role : filter === 'all' || improvement(state, l) > 0);
  const byPower = (a: Listing, b: Listing) => powerIn(state, b.player, b.player.role) - powerIn(state, a.player, a.player.role);
  const held = kept(state);
  const full = state.players.length >= rosterMax(state);
  const weakest = full ? bench(state).sort((a, b) => powerIn(state, a, a.role) - powerIn(state, b, b.role))[0] : undefined;
  const shown = scouting.report.filter(fits).sort(byPower);
  const row = (listing: Listing, isHeld: boolean) => (
    <Row
      key={listing.player.id}
      client={client}
      listing={listing}
      held={isHeld}
      better={improvement(state, listing)}
      share={Math.min(1, Math.floor((state.cash / listing.price) * 20) / 20)}
      room={!full}
      canHold={scouting.held.length < holdSlots(state)}
    />
  );
  return (
    <>
      <div class="report-head">
        <p>
          New report in <b>{clock(scouting.nextReportAt - state.beat)}</b>
          <small>+/− is the change in Team Power</small>
        </p>
        <PriceButton
          label={role ? 'New report with only ' + ROLES[role].name + 's' : 'New report now'}
          verb={role ? 'Only ' + ROLES[role].name + 's' : 'New now'}
          price={role ? BALANCE.clout.reportFor : BALANCE.clout.report}
          have={state.clout}
          clout
          press={() => client.send(role ? { type: 'newReport', role } : { type: 'newReport' })}
        />
      </div>
      <Choice
        class="chips"
        label="Show"
        value={filter}
        pick={setFilter}
        options={[
          { id: 'all', name: 'All' },
          { id: 'better', name: 'Better' },
          ...ROLE_IDS.map((id) => ({ id, name: ROLES[id].short })),
        ]}
      />
      {weakest && (
        <section class="full">
          <p>
            <b>Roster full.</b> Sell somebody, or add a place on the <a href="#squad">Squad page</a>.
          </p>
          <SellButton key={weakest.id} client={client} player={weakest} named />
        </section>
      )}
      {knows(state, 'wanted') && role && (
        <button
          type="button"
          class="switch"
          role="switch"
          aria-checked={scouting.wanted === role}
          onClick={() => client.send({ type: 'want', role: scouting.wanted === role ? null : role })}
        >
          Wanted: half of every report is a {ROLES[role].name}
        </button>
      )}
      {held.length > 0 && (
        <Section title="Held for you" aside={scouting.held.length + ' of ' + holdSlots(state)}>
          <ul class="listings">{held.map((l) => row(l, true))}</ul>
        </Section>
      )}
      <ul class="listings">{shown.map((l) => row(l, false))}</ul>
      {shown.length === 0 && (
        <p class="facts">
          {filter === 'better' ? 'Nobody in this report beats who you have.' : role ? 'No ' + ROLES[role].name + ' in this report.' : 'You signed everyone. Impressive.'}
        </p>
      )}
    </>
  );
}

/** Drawn again only when something about it changes, because there are up to twenty of them. */
const Row = memo(function Row(props: {
  client: Client;
  listing: Listing;
  held: boolean;
  better: number;
  /** How much of the price we have, in steps. */
  share: number;
  room: boolean;
  canHold: boolean;
}) {
  const { client, listing, held, better } = props;
  const { player, price } = listing;
  const { state } = client;
  return (
    <li class={classes('listing', 'r' + (player.rarity + 1))}>
      <Portrait name={player.handle} />
      <h3>{player.handle}</h3>
      <p class="what">
        <Rarity level={player.rarity} /> {ROLES[player.role].name}
      </p>
      <StatRow stats={statsIn(state, player, player.role)} keys={(stat) => ROLES[player.role].weights[stat] >= 0.25} />
      <p class="worth">
        <b>{powerIn(state, player, player.role)}</b>
        <Change n={better} />
      </p>
      <button
        type="button"
        class="ghost icon-only"
        aria-pressed={held}
        disabled={!held && !props.canHold}
        aria-label={(held ? 'Let go of ' : 'Hold on to ') + player.handle}
        title={held ? 'Let go' : 'Hold for the next report'}
        onClick={() => client.send({ type: held ? 'drop' : 'hold', playerId: player.id })}
      >
        <Icon id="pin" filled={held} />
      </button>
      <PriceButton
        label={props.room ? 'Sign ' + player.handle : 'Your roster is full. Sell someone first'}
        price={price}
        have={props.share >= 1 ? price : props.share * price}
        blocked={!props.room}
        press={() => client.send({ type: 'sign', playerId: player.id })}
      />
    </li>
  );
});

// --- The scouts themselves -------------------------------------------------

function Level({ client }: { client: Client }) {
  const { state } = client;
  const { level, upgradeDoneAt } = state.scouting;
  const next = nextScouts(state);
  return (
    <>
      <section class="odds">
        <h2>Chance of finding</h2>
        <table>
          <thead>
            <tr>
              <th>Rarity</th>
              <th class="now">Level {level}</th>
              {next && <th>Level {next.level}</th>}
            </tr>
          </thead>
          <tbody>
            {RARITIES.map((r, i) => (
              <tr key={r.name}>
                <td>
                  <Rarity level={i} /> <small>about {r.power} Power</small>
                </td>
                <td class="now">{odds(level, i)}</td>
                {next && <td>{odds(next.level, i)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {next && upgradeDoneAt === null && (
          <>
            <p class="facts">
              Level {next.level} takes the scouts {span(next.beats)} after you pay. Reports keep coming in the meantime.
              {next.level <= state.career.bestScouts && ' They have done this before, so it costs a tenth.'}
            </p>
            <PriceButton
              label={'Upgrade scouting to level ' + next.level}
              verb={'Upgrade to level ' + next.level}
              price={next.cost}
              have={state.cash}
              press={() => client.send({ type: 'upgradeScouts' })}
            />
          </>
        )}
        {next && upgradeDoneAt !== null && (
          <div class="building">
            <p>
              Level {next.level} ready in <b>{clock(upgradeDoneAt - state.beat)}</b>
            </p>
            <Bar class="hazard" share={1 - (upgradeDoneAt - state.beat) / next.beats} label="Building" />
            <PriceButton
              blocked={upgradeDoneAt <= state.beat}
              label={'Finish level ' + next.level + ' now'}
              verb="Finish now"
              price={rushPrice(state)}
              have={state.clout}
              clout
              press={() => client.send({ type: 'rushScouts' })}
            />
          </div>
        )}
        {!next && <p class="facts">These are the best scouts anybody has.</p>}
      </section>
      <details class="more">
        <summary>All {TOP_SCOUT_LEVEL} levels</summary>
        <div class="scroll-x">
          <table class="levels">
            <thead>
              <tr>
                <th>Level</th>
                {RARITIES.map((r) => (
                  <th key={r.name}>{r.name}</th>
                ))}
                <th>Price</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {SCOUT_LEVELS.map((l, i) => (
                <tr key={i} class={i + 1 === level ? 'us' : undefined}>
                  <td>{i + 1}</td>
                  {RARITIES.map((r, j) => (
                    <td key={r.name}>{odds(i + 1, j)}</td>
                  ))}
                  <td>{l.cost ? money(l.cost) : ''}</td>
                  <td>{l.minutes ? span(l.minutes * 60) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p class="facts">
        A report lists {BALANCE.scouting.least} to {BALANCE.scouting.most} players and is replaced every {BALANCE.scouting.reportMinutes} minutes. You can hold{' '}
        {count(holdSlots(state), 'player')} from one report to the next.
      </p>
    </>
  );
}

function odds(level: number, rarity: number): string {
  const share = scoutLevel(level).odds[rarity]!;
  return share ? share + '%' : '–';
}

/** Somebody better who we can pay, or a level to start on? */
export function scoutsWaiting(state: GameState): boolean {
  const next = nextScouts(state);
  if (next && state.scouting.upgradeDoneAt === null && next.cost <= state.cash) return true;
  return [...state.scouting.report, ...kept(state)].some((l) => l.price <= state.cash && improvement(state, l) > 0);
}
