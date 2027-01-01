import { useState } from 'preact/hooks';
import { ATTRIBUTE_INFO, ATTRIBUTES, ROLE_IDS, ROLES, type RoleId } from '../../content/roles.ts';
import {
  beatsPerFind,
  bench,
  ratingIn,
  signingFee,
  squadPower,
  squadSheet,
  starter,
  trainingPrice,
  type Player,
  type TeamSheet,
} from '../../engine/index.ts';
import { change, clock, compact, money, power } from '../../narration/format.ts';
import { AmountPicker, BuyKey, Meter, Section, Talent, type Amount, type PageProps } from '../bits.tsx';

export function SquadPage({ client }: PageProps) {
  const { state } = client;
  const [amount, setAmount] = useState<Amount>(1);
  const [open, setOpen] = useState<RoleId | null>(null);
  const sheet = squadSheet(state);
  const cheapest = Math.min(...ROLE_IDS.map((r) => trainingPrice(state.training[r])));

  return (
    <>
      <p class="lead">
        Squad Power <b>{power(squadPower(state))}</b>. Training belongs to the role, so a new signing keeps every level.
      </p>
      <div class="tools">
        <AmountPicker amount={amount} pick={setAmount} />
        <button
          type="button"
          class="key"
          disabled={cheapest > state.cash}
          onClick={() => client.send({ type: 'trainEvenly' })}
        >
          Train all evenly
        </button>
      </div>

      <ul class="rows">
        {ROLE_IDS.map((role, i) => {
          const player = starter(state, role);
          return (
            <li key={role}>
              <button
                type="button"
                class="who"
                aria-expanded={open === role}
                onClick={() => setOpen(open === role ? null : role)}
              >
                <span class="role">{ROLES[role].name}</span>
                <strong>{player.handle}</strong>
                <span>
                  Level {state.training[role]}, <Talent tier={player.tier} />
                </span>
              </button>
              <BuyKey
                verb="Train"
                label={'Train ' + ROLES[role].name}
                amount={amount}
                owned={state.training[role]}
                cash={state.cash}
                priceAt={trainingPrice}
                buy={(levels) => client.send({ type: 'train', role, levels })}
              />
              {open === role && <Profile player={player} role={role} index={i} sheet={sheet} />}
            </li>
          );
        })}
      </ul>

      <Shortlist client={client} />
      <Bench client={client} />
    </>
  );
}

function Profile(props: { player: Player; role: RoleId; index: number; sheet: TeamSheet }) {
  const { player, role, index, sheet } = props;
  const fighter = sheet.fighters[index]!;
  return (
    <div class="profile">
      <p>{ROLES[role].does}</p>
      {ATTRIBUTES.map((a) => {
        const best = Math.max(...sheet.fighters.map((f) => f[a]));
        return (
          <div key={a} class="attribute" title={ATTRIBUTE_INFO[a].does}>
            <span>{ATTRIBUTE_INFO[a].name}</span>
            <Meter share={fighter[a] / best} label={ATTRIBUTE_INFO[a].name + ' compared with the best in the squad'} />
            <span>{compact(fighter[a])}</span>
          </div>
        );
      })}
      <p>{record(player)}</p>
    </div>
  );
}

function record(player: Player): string {
  if (player.matches === 0) return 'Yet to play a match for you.';
  const average = (player.ratingSum / player.matches).toFixed(2);
  return [
    compact(player.matches) + ' matches',
    compact(player.kills) + ' kills',
    compact(player.deaths) + ' deaths',
    'average rating ' + average,
  ].join(', ') + '.';
}

function Shortlist({ client }: Pick<PageProps, 'client'>) {
  const { state } = client;
  const found = ROLE_IDS.flatMap((role) => {
    const player = state.scouting.shortlist[role];
    return player ? [{ role, player }] : [];
  });
  const wait = 'next report ' + clock(state.scouting.nextFindAt - state.beat);
  return (
    <Section title="Scouts" aside={wait}>
      {found.length === 0 && (
        <p>
          Your scouts file a report every {clock(beatsPerFind(state))}. They keep only the best player they find for each role.
        </p>
      )}
      <ul class="rows">
        {found.map(({ role, player }) => {
          const fee = signingFee(state, player);
          const gain = ratingIn(player, role) / ratingIn(starter(state, role), role);
          return (
            <li key={role}>
              <div class="who">
                <span class="role">{ROLES[role].name}</span>
                <strong>{player.handle}</strong>
                <span>
                  <Talent tier={player.tier} />
                </span>
                <span class={gain >= 1 ? 'good' : 'bad'}>
                  {change(gain)} on {starter(state, role).handle}
                </span>
              </div>
              <div class="pair">
                <button
                  type="button"
                  class="key buy"
                  disabled={fee > state.cash}
                  onClick={() => client.send({ type: 'sign', role })}
                >
                  <span>Sign</span>
                  <b>{money(fee)}</b>
                </button>
                <button type="button" class="key quiet" onClick={() => client.send({ type: 'dismiss', role })}>
                  Pass
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function Bench({ client }: Pick<PageProps, 'client'>) {
  const { state } = client;
  const spare = bench(state);
  if (spare.length === 0) return null;
  return (
    <Section title="Bench">
      <ul class="rows">
        {spare.map((player) => {
          const gain = ratingIn(player, player.role) / ratingIn(starter(state, player.role), player.role);
          return (
            <li key={player.id}>
              <div class="who">
                <span class="role">{ROLES[player.role].name}</span>
                <strong>{player.handle}</strong>
                <span>
                  <Talent tier={player.tier} />
                </span>
                <span class={gain >= 1 ? 'good' : 'bad'}>
                  {change(gain)} on {starter(state, player.role).handle}
                </span>
              </div>
              <div class="pair">
                <button
                  type="button"
                  class="key quiet"
                  onClick={() => client.send({ type: 'assign', role: player.role, playerId: player.id })}
                >
                  Start
                </button>
                <button
                  type="button"
                  class="key quiet"
                  onClick={() => client.send({ type: 'release', playerId: player.id })}
                >
                  Release
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
