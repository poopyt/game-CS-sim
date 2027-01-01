import { useState } from 'preact/hooks';
import { FACILITIES, FACILITY_IDS, type BoostId, type FacilityDef, type FacilityId } from '../../content/facilities.ts';
import { rankName } from '../../content/leagues.ts';
import { STAT_IDS, STATS, wholeStat } from '../../content/stats.ts';
import {
  cheapestDrill,
  drillPrice,
  evenDrills,
  facilityBonus,
  facilityLevel,
  facilityMax,
  facilityPrice,
  facilityUnlocked,
  groupSize,
  isOpen,
  nextFixture,
  powerToEnter,
  sponsorRate,
  squadPower,
  squadSheet,
  standings,
  teamStats,
  upgraded,
  type GameState,
} from '../../engine/index.ts';
import { bonus, place, rate } from '../../narration/format.ts';
import { AmountPicker, Change, classes, planPurchase, PriceButton, Section, UpgradeCard, type Amount, type PageProps } from '../bits.tsx';
import type { Client } from '../client.ts';
import { bought, Part, part, turn } from '../guide.tsx';
import { Icon } from '../icons.tsx';
import { LivePanel } from '../live.tsx';
import { NextMatch } from '../plans.tsx';
import { GoalStrip } from './goals.tsx';

export function HomePage({ client, now }: PageProps) {
  const { state } = client;
  const [amount, setAmount] = useState<Amount>(1);
  const everything = isOpen(state, 'everything');
  return (
    <>
      {everything && client.headline && <HeadlineCard client={client} />}
      {everything && <LeagueStrip client={client} />}
      {/* On a wide screen these two are always in view on the side. */}
      <div class="narrow-only">
        <Part state={state} spot="live" lit>
          <LivePanel client={client} now={now} />
        </Part>
        {everything && <NextMatch client={client} fixture={nextFixture(state)} />}
      </div>
      {everything && <GoalStrip client={client} now={now} />}
      {isOpen(state, 'drills') && (
        <Section {...part(state, 'drills')} title="Drills" aside={everything && <AmountPicker amount={amount} pick={setAmount} />}>
          <Drills client={client} amount={amount} />
        </Section>
      )}
      {isOpen(state, 'upgrades') && (
        <Section {...part(state, 'upgrades')} title="Club upgrades">
          <ul class="upgrades">
            {FACILITY_IDS.map((id) => (
              <Facility key={id} client={client} id={id} amount={amount} />
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function HeadlineCard({ client }: { client: Client }) {
  const { title, text, tone } = client.headline!;
  return (
    <section class={'headline ' + tone}>
      <h2>{title}</h2>
      <p>{text}</p>
      <button type="button" class="ghost" onClick={() => client.dismissHeadline()}>
        OK
      </button>
    </section>
  );
}

/** Where we are and what it takes to get further. */
function LeagueStrip({ client }: { client: Client }) {
  const { state } = client;
  const { rank, played, table, playoff } = state.league;
  const at = standings(table).indexOf(0);
  const need = powerToEnter(rank + 1);
  const power = squadPower(state);
  const matchUps = client.matchUps();
  return (
    <a class="strip-link" href="#league">
      <span>
        <b>{rankName(rank)}</b>
        {playoff
          ? 'Play-off for ' + rankName(playoff.target)
          : (played ? place(at) + ' of ' + groupSize(rank) : groupSize(rank) + ' teams') + ', match ' + Math.min(played + 1, groupSize(rank) - 1) + ' of ' + (groupSize(rank) - 1)}
      </span>
      {playoff ? (
        <span>
          <b>
            {playoff.won}-{playoff.lost}
          </b>
          Best of three
        </span>
      ) : (
        <span>
          <b class={power + matchUps >= need ? 'met' : undefined}>
            {power} <Change n={matchUps} />
          </b>
          {need} Power to go up
        </span>
      )}
      <Icon id="next" />
    </a>
  );
}

function Drills({ client, amount }: { client: Client; amount: Amount }) {
  const { state } = client;
  const stats = teamStats(squadSheet(state));
  const even = evenDrills(state);
  const power = squadPower(state);
  return (
    <ul class="upgrades">
      {STAT_IDS.map((stat) => {
        const now = wholeStat(stats[stat]);
        const buy = planPurchase((owned) => drillPrice(state, owned), state.drills[stat], amount, state.cash);
        return (
          <UpgradeCard
            key={stat}
            class={bought(state, 'drills', state.drills[stat])}
            icon={stat}
            name={STATS[stat].name}
            from={String(now)}
            to={String(now + buy.levels)}
            note={STATS[stat].does}
            button={
              <PriceButton
                {...turn(state, { type: 'drill', stat, levels: buy.levels })}
                label={'Drill ' + STATS[stat].name + ' to ' + (now + buy.levels)}
                price={buy.cost}
                have={state.cash}
                press={() => client.send({ type: 'drill', stat, levels: buy.levels })}
              />
            }
          />
        );
      })}
      {isOpen(state, 'everything') && (
        <UpgradeCard
          icon="all"
          name="All round"
          from={String(power)}
          to={String(power + Math.max(1, even.levels))}
          note="Puts all your cash into Team Power, cheapest drill first."
          button={
            <PriceButton
              label="Spend all cash on drills"
              price={even.levels ? even.cost : drillPrice(state, state.drills[cheapestDrill(state.drills)])}
              have={state.cash}
              press={() => client.send({ type: 'drillEvenly' })}
            />
          }
        />
      )}
    </ul>
  );
}

const BOOSTS: Record<BoostId, string> = {
  sponsorIncome: 'Cash per second',
  prizeMoney: 'Prize money',
  drillDiscount: 'Drill prices',
};

function Facility({ client, id, amount }: { client: Client; id: FacilityId; amount: Amount }) {
  const { state } = client;
  const def: FacilityDef = FACILITIES[id];
  const level = facilityLevel(state, id);
  const max = facilityMax(id);
  const effect = (at: number) => bonus(facilityBonus(def, at));
  if (!facilityUnlocked(state, id)) {
    return (
      <li class={classes('upgrade locked', bought(state, 'upgrades', level))}>
        <Icon id="lock" />
        <h3>{def.name}</h3>
        <p class="note">Opens in {rankName(def.unlockRank)}.</p>
      </li>
    );
  }
  if (level >= max) {
    return (
      <li class="upgrade long">
        <Icon id={id} />
        <h3>{def.name}</h3>
        <p class="step">
          <b>{effect(level)}</b>
        </p>
        <p class="note">{BOOSTS[def.boost]}. As good as it gets.</p>
      </li>
    );
  }
  const buy = planPurchase((owned) => facilityPrice(id, owned), level, amount, state.cash, max);
  // Cash per second is always in view, so a card says exactly how much will be added to it.
  const extra = sponsorRate(upgraded(state, id, buy.levels)) - sponsorRate(state);
  return (
    <UpgradeCard
      class={classes('long', bought(state, 'upgrades', level))}
      icon={id}
      name={def.name}
      from={effect(level)}
      to={effect(level + buy.levels)}
      note={(extra > 0 ? '+' + rate(extra) + ' cash per second' : BOOSTS[def.boost]) + '. ' + def.blurb}
      button={
        <PriceButton
          {...turn(state, { type: 'build', facility: id, levels: buy.levels })}
          label={'Upgrade ' + def.name + ' to level ' + (level + buy.levels)}
          price={buy.cost}
          have={state.cash}
          press={() => client.send({ type: 'build', facility: id, levels: buy.levels })}
        />
      }
    />
  );
}

/** Is there an upgrade to buy? */
export function homeWaiting(state: GameState): boolean {
  if (drillPrice(state, state.drills[cheapestDrill(state.drills)]) <= state.cash) return true;
  return FACILITY_IDS.some((id) => {
    const level = facilityLevel(state, id);
    return facilityUnlocked(state, id) && level < facilityMax(id) && facilityPrice(id, level) <= state.cash;
  });
}
