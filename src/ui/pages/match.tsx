import { BALANCE } from '../../balance/config.ts';
import { MAPS } from '../../content/maps.ts';
import { rankName } from '../../content/leagues.ts';
import {
  groupSize,
  opponentPower,
  opponentSheet,
  REGULATION,
  squadPower,
  winChance,
  type Buy,
  type Round,
} from '../../engine/index.ts';
import { tellRound } from '../../narration/commentary.ts';
import { clock, compact, money, percent } from '../../narration/format.ts';
import { Section, type PageProps } from '../bits.tsx';
import type { Broadcast } from '../client.ts';

const BUYS: Record<Buy, string> = { pistol: 'pistols', save: 'saving', half: 'half buy', full: 'full buy' };

export function MatchPage({ client, now }: PageProps) {
  const { state, finished, news } = client;
  const live = client.broadcast();
  const show = live ?? finished?.broadcast;
  const seconds = client.matchSeconds(now);
  const perRound = BALANCE.time.beatsPerRound;
  // Rounds fully played; the one after that is happening now.
  const done = live ? Math.min(Math.floor(seconds / perRound), live.result.rounds - 1) : (show?.result.rounds ?? 0);
  const current = live?.result.log[done];

  return (
    <>
      <p class="lead">
        {rankName(state.league.rank)}, match {Math.min(state.league.played + 1, groupSize(state.league.rank) - 1)} of{' '}
        {groupSize(state.league.rank) - 1}
      </p>
      {show && <Scoreboard show={show} done={done} />}
      {live && current ? (
        <NowPlaying show={live} round={current} index={done} progress={seconds / perRound - done} />
      ) : (
        <Interval client={client} />
      )}
      {news[0] && <p class="news">{news[0]}</p>}
      {show && <OurFive show={show} done={done} />}
      {show && done > 0 && <History show={show} done={done} />}
    </>
  );
}

function Scoreboard({ show, done }: { show: Broadcast; done: number }) {
  const { match, them, result } = show;
  const score = result.log[done - 1]?.score ?? [0, 0];
  return (
    <div class="board">
      <div class="names">
        <b>{match.us.name}</b>
        <b>{them.name}</b>
      </div>
      <div class="score">
        <span>{score[0]}</span>
        <small>{MAPS[match.map].name}</small>
        <span>{score[1]}</span>
      </div>
      <Strip rounds={result.log.slice(0, done)} />
    </div>
  );
}

/** Every round as a block: ours on the top row, theirs on the bottom. */
function Strip({ rounds }: { rounds: Round[] }) {
  const cells = Math.max(REGULATION, rounds.length + (rounds.length % 6 ? 6 - (rounds.length % 6) : 0));
  return (
    <div class="strip" role="img" aria-label="Round history" style={{ gridTemplateColumns: 'repeat(' + cells + ', 1fr)' }}>
      {Array.from({ length: cells }, (_, i) => {
        const round = rounds[i];
        return <i key={i} class={round ? (round.winner === 0 ? 'us' : 'them') : ''} />;
      })}
    </div>
  );
}

function NowPlaying(props: { show: Broadcast; round: Round; index: number; progress: number }) {
  const { show, round, index, progress } = props;
  const told = { home: show.match.us, away: show.them, map: show.match.map, seed: show.match.seed };
  const story = tellRound(told, round, index);
  const shown = Math.floor(progress * (story.lines.length + 1.2));
  return (
    <div class="now">
      <h3>
        Round {index + 1} <small>{round.attackers === 0 ? 'attacking' : 'defending'}</small>
      </h3>
      <p class="buys">
        {BUYS[round.buys[0]]} against {BUYS[round.buys[1]]}
      </p>
      <ol>
        {story.lines.slice(0, shown).map((line, i) => (
          <li key={i} class={line.side}>
            {line.text}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Between matches: what just happened, and who is next. */
function Interval({ client }: Pick<PageProps, 'client'>) {
  const { state, finished } = client;
  const index = state.league.played;
  const next = opponentSheet(state, index);
  const chance = winChance(squadPower(state), opponentPower(state, index));
  return (
    <div class="now">
      {finished && (
        <>
          <h3>{finished.won ? 'We win!' : 'We lose.'}</h3>
          <p>
            {money(finished.prize)} prize money, {compact(finished.fans)} new fans. Best on the server: {finished.star}.
          </p>
        </>
      )}
      <h3>Next up: {next.name}</h3>
      <p>
        {percent(chance)} to win. Starts in {clock(state.nextMatchAt - state.beat)}.
      </p>
    </div>
  );
}

function OurFive({ show, done }: { show: Broadcast; done: number }) {
  const tally = show.match.us.fighters.map((f) => ({ name: f.handle, kills: 0, deaths: 0, assists: 0 }));
  for (const round of show.result.log.slice(0, done)) {
    for (const k of round.kills) {
      if (k.team === 0) {
        tally[k.killer]!.kills++;
        if (k.assist >= 0) tally[k.assist]!.assists++;
      } else {
        tally[k.victim]!.deaths++;
      }
    }
  }
  return (
    <Section title="Our five">
      <table class="stats">
        <thead>
          <tr>
            <th>Player</th>
            <th>Kills</th>
            <th>Deaths</th>
            <th>Assists</th>
          </tr>
        </thead>
        <tbody>
          {[...tally]
            .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
            .map((t) => (
              <tr key={t.name}>
                <td>{t.name}</td>
                <td>{t.kills}</td>
                <td>{t.deaths}</td>
                <td>{t.assists}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </Section>
  );
}

function History({ show, done }: { show: Broadcast; done: number }) {
  const told = { home: show.match.us, away: show.them, map: show.match.map, seed: show.match.seed };
  const rounds = show.result.log.slice(0, done);
  return (
    <Section title="Round by round">
      <ol class="history">
        {rounds
          .map((round, i) => (
            <li key={i} class={round.winner === 0 ? 'us' : 'them'}>
              <span>{i + 1}</span>
              <b>{round.score.join('-')}</b>
              <span>{tellRound(told, round, i).summary}</span>
            </li>
          ))
          .reverse()}
      </ol>
    </Section>
  );
}
