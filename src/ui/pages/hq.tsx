import { useState } from 'preact/hooks';
import { FACILITIES, FACILITY_IDS, STAT_NAMES, type FacilityDef } from '../../content/facilities.ts';
import { rankName } from '../../content/leagues.ts';
import {
  bonuses,
  facilityBonus,
  facilityLevel,
  facilityPrice,
  facilityUnlocked,
  matchPrize,
  sponsorRate,
} from '../../engine/index.ts';
import { money, rate, times } from '../../narration/format.ts';
import { AmountPicker, BuyKey, Section, type Amount, type PageProps } from '../bits.tsx';

export function HqPage({ client }: PageProps) {
  const { state } = client;
  const [amount, setAmount] = useState<Amount>(1);
  const open = FACILITY_IDS.filter((id) => facilityUnlocked(state, id));
  const locked = FACILITY_IDS.filter((id) => !facilityUnlocked(state, id));

  return (
    <>
      <p class="lead">
        Sponsors pay <b>{rate(sponsorRate(state))}</b> a second. A win is worth <b>{money(matchPrize(state, true))}</b>.
      </p>
      <div class="tools">
        <AmountPicker amount={amount} pick={setAmount} />
      </div>
      <ul class="rows">
        {open.map((id) => {
          const def: FacilityDef = FACILITIES[id];
          const level = facilityLevel(state, id);
          return (
            <li key={id}>
              <div class="who">
                <strong>{def.name}</strong>
                <span>
                  Level {level}, {STAT_NAMES[def.stat]} {times(facilityBonus(def, level))}
                </span>
                <small>{def.blurb}</small>
              </div>
              <BuyKey
                verb="Build"
                label={'Build ' + def.name}
                amount={amount}
                owned={level}
                cash={state.cash}
                priceAt={(owned) => facilityPrice(id, owned)}
                buy={(levels) => client.send({ type: 'build', facility: id, levels })}
              />
            </li>
          );
        })}
      </ul>

      {locked.length > 0 && (
        <Section title="Not yet">
          <ul class="plain">
            {locked.map((id) => (
              <li key={id}>
                {FACILITIES[id].name} <span class="dim">opens in {rankName(FACILITIES[id].unlockRank)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Where sponsor money comes from">
        <ul class="plain">
          <li>
            Base rate in this league <b>{rate(sponsorRate(state) / total(bonuses(state, 'sponsorIncome')))}</b>
          </li>
          {bonuses(state, 'sponsorIncome').map((b) => (
            <li key={b.source}>
              {b.source} <b>{times(b.mult)}</b>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

function total(list: { mult: number }[]): number {
  return list.reduce((product, b) => product * b.mult, 1);
}
