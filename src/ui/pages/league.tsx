import { BALANCE } from '../../balance/config.ts';
import { FACILITIES, FACILITY_IDS } from '../../content/facilities.ts';
import { leagueAt, NAMED_RANKS, rankName } from '../../content/leagues.ts';
import { TIERS } from '../../content/tiers.ts';
import {
  groupSize,
  opponentPower,
  opponentSheet,
  powerToEnter,
  seasonPrize,
  squadPower,
  standings,
  type GameState,
} from '../../engine/index.ts';
import { money, place, power, signed } from '../../narration/format.ts';
import { Meter, Section, type PageProps } from '../bits.tsx';

export function LeaguePage({ client }: PageProps) {
  const { state } = client;
  const { rank, table, played } = state.league;
  const ours = squadPower(state);
  const needed = powerToEnter(rank + 1);
  const order = standings(table);

  return (
    <>
      <p class="lead">
        <b>{rankName(rank)}.</b> {leagueAt(rank).blurb}
      </p>
      <table class="standings">
        <thead>
          <tr>
            <th aria-label="Place" />
            <th>Team</th>
            <th>W-L</th>
            <th>+/-</th>
            <th>Power</th>
          </tr>
        </thead>
        <tbody>
          {order.map((row, i) => {
            const us = row === 0;
            const line = table[row]!;
            return (
              <tr key={row} class={[us ? 'us' : '', i === BALANCE.ladder.promoted - 1 ? 'cut' : ''].join(' ')}>
                <td>{i + 1}</td>
                <td>{us ? state.org.name : opponentSheet(state, row - 1).name}</td>
                <td>
                  {line.won}-{line.lost}
                </td>
                <td>{signed(line.diff)}</td>
                <td>{power(us ? ours : opponentPower(state, row - 1))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>
        {groupSize(rank) - 1 - played} to play this season. Winning it pays {money(seasonPrize(state, 0))}, {place(1)} pays{' '}
        {money(seasonPrize(state, 1))}.
      </p>

      <Section title="Going up">
        <p>
          Finish in the top {BALANCE.ladder.promoted} with at least <b>{power(needed)} Power</b>.{' '}
          {ours >= needed ? 'You have enough.' : 'You have ' + power(ours) + '.'}
        </p>
        <Meter share={ours / needed} label={'Power ' + power(ours) + ' of ' + power(needed)} />
        <p class="dim">There is no relegation. Ground you take while away stays yours.</p>
      </Section>

      <Section title="Further up the ladder">
        <ul class="plain">
          {ahead(state).map((u) => (
            <li key={u.what}>
              {u.what} <span class="dim">{rankName(u.rank)}</span>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

/** The next few things climbing will open up. */
function ahead(state: GameState): { rank: number; what: string }[] {
  const list = [
    ...FACILITY_IDS.filter((id) => FACILITIES[id].unlockRank > state.era.bestRank).map((id) => ({
      rank: FACILITIES[id].unlockRank,
      what: FACILITIES[id].name,
    })),
    ...TIERS.filter((t) => t.unlockRank > state.career.bestRank).map((t) => ({
      rank: t.unlockRank,
      what: t.name + ' players',
    })),
    { rank: NAMED_RANKS - 1, what: 'The top division' },
  ];
  if (state.career.bestRank < BALANCE.era.unlockRank) list.push({ rank: BALANCE.era.unlockRank, what: 'New eras' });
  return list
    .filter((u) => u.rank > state.league.rank)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 4);
}
