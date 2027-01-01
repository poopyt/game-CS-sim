import { Fragment, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { BALANCE } from '../../balance/config.ts';
import { GATEKEEPERS } from '../../content/gatekeepers.ts';
import { DIVISIONS, leagueAt, LEAGUES, rankName } from '../../content/leagues.ts';
import { STYLES } from '../../content/styles.ts';
import {
  checkpointClout,
  gatekeeper,
  knows,
  leagueIndex,
  powerToEnter,
  seasonPrize,
  squadPower,
  standings,
  teamStats,
  type GameState,
} from '../../engine/index.ts';
import { clock, money, place, signed } from '../../narration/format.ts';
import { classes, Clout, Section, StatRow, type PageProps } from '../bits.tsx';
import type { Client } from '../client.ts';
import { Icon } from '../icons.tsx';
import { PlanPicker, StyleFacts } from '../plans.tsx';

export function LeaguePage({ client }: PageProps) {
  const { state } = client;
  const { rank, stretch } = state.league;
  const pays = (at: number) => money(seasonPrize(state, at) * stretch);
  return (
    <>
      <p class="facts">
        <b>{rankName(rank)}.</b> {leagueAt(rank).blurb}
      </p>
      <Table client={client} />
      <p class="facts">
        1st place pays {pays(0)}, {place(1)} pays {pays(1)}. Tap a team to see how they play.
      </p>
      <GoingUp client={client} />
      <Section title="Roadmap">
        <Roadmap state={state} />
      </Section>
    </>
  );
}

function Table({ client }: { client: Client }) {
  const { state } = client;
  const { table } = state.league;
  const [open, setOpen] = useState<number | null>(null);
  const group = client.group();
  return (
    <table class="standings">
      <thead>
        <tr>
          <th>
            <abbr title="Place">#</abbr>
          </th>
          <th>Team</th>
          <th>
            <abbr title="Won and lost">W-L</abbr>
          </th>
          <th>
            <abbr title="Round difference">+/-</abbr>
          </th>
          <th>Power</th>
        </tr>
      </thead>
      <tbody>
        {standings(table).map((row, i) => {
          const line = table[row]!;
          const rival = row === 0 ? null : group[row - 1]!;
          const isOpen = open === row;
          return (
            <Fragment key={row}>
              <tr class={classes(!rival && 'us', i === BALANCE.ladder.promoted - 1 && !isOpen && 'cut')}>
                <td>{i + 1}</td>
                <td>
                  {rival ? (
                    <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : row)}>
                      <b>{rival.name}</b>
                      <small>{STYLES[rival.style].name}</small>
                    </button>
                  ) : (
                    <b>{state.org.name}</b>
                  )}
                </td>
                <td>
                  {line.won}-{line.lost}
                </td>
                <td>{signed(line.diff)}</td>
                <td>{rival ? rival.power : squadPower(state)}</td>
              </tr>
              {rival && isOpen && (
                <tr class={classes('about', i === BALANCE.ladder.promoted - 1 && 'cut')}>
                  <td colSpan={5}>
                    <StyleFacts style={rival.style} />
                    {knows(state, 'film') && <StatRow stats={teamStats(rival.sheet)} />}
                    <h3>Against {STYLES[rival.style].name} we always play</h3>
                    <PlanPicker client={client} style={rival.style} />
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

/** What it takes to get out of here, and how far along we are. */
function GoingUp({ client }: { client: Client }) {
  const { state } = client;
  const { rank, table, played, playoff, rematchAt } = state.league;
  const up = playoff?.target ?? rank + 1;
  const at = standings(table).indexOf(0);
  const power = squadPower(state);
  const matchUps = client.matchUps();
  const need = powerToEnter(up);
  const gate = playoff || leagueIndex(up) > leagueIndex(rank) ? gatekeeper(state, up) : null;
  const wait = rematchAt - state.beat;
  return (
    <Section title={(playoff ? 'Play-off for ' : 'Going up to ') + rankName(up)}>
      <ul class="needs">
        {!playoff && (
          <>
            <Need met={played > 0 && at < BALANCE.ladder.promoted}>
              Finish in the top two. {played > 0 ? 'We are ' + place(at) + '.' : 'The season has just begun.'}
            </Need>
            <Need met={power + matchUps >= need}>
              Have {need} Power, match-ups included. We have {power} {matchUps < 0 ? '−' : '+'} {Math.abs(matchUps)} = <b>{power + matchUps}</b>.
              <small>Match-ups are what your game plans are worth against this group. Good answers to every style add Power here.</small>
            </Need>
          </>
        )}
        {gate && (
          <Need met={false}>
            Beat {gate.name} ({gate.power} Power) in a best of three.{playoff && ' It stands ' + playoff.won + '-' + playoff.lost + '.'}
            {wait > 0 && <small>They will play us again in {clock(wait)}.</small>}
            <StyleFacts style={gate.style} />
            <h3>Against {STYLES[gate.style].name} we always play</h3>
            <PlanPicker client={client} style={gate.style} />
          </Need>
        )}
      </ul>
      <p class="facts">Nobody is ever relegated. Ground you take stays yours until you start a new era.</p>
    </Section>
  );
}

function Need({ met, children }: { met: boolean; children: ComponentChildren }) {
  return (
    <li class={met ? 'met' : undefined}>
      <Icon id={met ? 'check' : 'next'} />
      <div>
        {met && <span class="hidden">Done: </span>}
        {children}
      </div>
    </li>
  );
}

/** The whole ladder, top league first, so that climbing is up. */
function Roadmap({ state }: { state: GameState }) {
  const { rank } = state.league;
  return (
    <ol class="roadmap">
      {LEAGUES.map((league, i) => {
        const first = i * DIVISIONS;
        const here = leagueIndex(rank) === i;
        const passed = leagueIndex(rank) > i;
        const ranks = Array.from({ length: DIVISIONS }, (_, d) => first + d);
        const left = ranks.filter((r) => r > state.career.bestRank).reduce((sum, r) => sum + checkpointClout(r), 0);
        return (
          <li key={league.name} class={classes(here && 'here', passed && 'passed')} aria-current={here ? 'step' : undefined}>
            <span class="pips" role="img" aria-label={passed ? 'Passed' : here ? 'Division ' + rankName(rank).split(' ').pop() : 'Ahead'}>
              {ranks.map((r) => (
                <i key={r} class={r < rank ? 'done' : r === rank ? 'now' : undefined} />
              ))}
            </span>
            <h3>{league.name}</h3>
            <p>
              {here ? league.blurb : i > 0 && !passed ? 'Guarded by ' + GATEKEEPERS[i - 1]!.name + ', ' + STYLES[GATEKEEPERS[i - 1]!.style].name + '.' : null}
              {first === BALANCE.era.unlockRank && state.legacy === null && ' New eras open here.'}
            </p>
            {left > 0 && <Clout n={left} plus />}
          </li>
        );
      }).reverse()}
    </ol>
  );
}
