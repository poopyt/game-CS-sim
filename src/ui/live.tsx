import { BALANCE } from '../balance/config.ts';
import { MAPS } from '../content/maps.ts';
import { STAT_IDS, STATS } from '../content/stats.ts';
import {
  nextFixture,
  paperChance,
  REGULATION,
  squadPower,
  tallyChecks,
  type Buy,
  type MatchResult,
  type Round,
} from '../engine/index.ts';
import { tellChecks, tellRound, type Line, type Told } from '../narration/commentary.ts';
import { clock, compact, money, percent, signed } from '../narration/format.ts';
import { classes, type PageProps } from './bits.tsx';
import type { Broadcast, Client } from './client.ts';

/** What each side brings into a round, as a sentence and its ending. */
const BUYS: Record<Buy, [string, string]> = {
  pistol: ['Pistols', 'pistols'],
  save: ['Saving', 'a team that saves'],
  half: ['A half buy', 'a half buy'],
  full: ['A full buy', 'a full buy'],
};
/** Lines of commentary on screen. */
const LINES = 7;

/** Where a broadcast has got to. */
interface Moment {
  show: Broadcast;
  live: boolean;
  /** Rounds fully played. The one after that is happening now. */
  done: number;
  /** How far into the current round, from 0 to 1. */
  progress: number;
  score: [number, number];
}

/** What is on air: the match being played, or the one that just ended. */
export function onAir(client: Client, now: number): Moment | null {
  const live = client.broadcast();
  const show = live ?? client.finished?.broadcast;
  if (!show) return null;
  const at = client.matchSeconds(now) / BALANCE.time.beatsPerRound;
  const done = live ? Math.min(Math.floor(at), show.result.rounds - 1) : show.result.rounds;
  return { show, live: live !== null, done, progress: at - done, score: show.result.log[done - 1]?.score ?? [0, 0] };
}

const told = (show: Broadcast): Told => ({
  home: show.match.us,
  away: show.rival.sheet,
  map: show.match.map,
  seed: show.match.seed,
});

// --- On every page ---------------------------------------------------------

/** The score, always in sight: us on yellow, them on grey. */
export function MatchBar({ client, now }: PageProps) {
  const { state } = client;
  const moment = onAir(client, now);
  const wait = state.nextMatchAt - state.beat;
  // The result stays up for the first half of the break, then it is on to the next one.
  const next = !moment?.live && (!moment || wait <= BALANCE.time.breakBeats / 2) ? nextFixture(state) : null;

  if (next) {
    const ours = squadPower(state);
    return (
      <div class="match-bar">
        <Team name={state.org.name} power={ours} chance={paperChance(ours, next.rival.power)} />
        <p class="middle">
          <b>{clock(wait)}</b>
          <span>Next match</span>
        </p>
        <Team name={next.rival.name} power={next.rival.power} chance={1 - paperChance(ours, next.rival.power)} />
        <Strip rounds={[]} />
      </div>
    );
  }
  if (!moment) return null;
  const { show, live, done, score } = moment;
  const won = score[0] > score[1];
  return (
    <div class="match-bar">
      <Team name={show.match.us.name} power={show.match.power[0]} chance={show.chance} />
      <p class="middle">
        <b>
          {score[0]}
          <i>:</i>
          {score[1]}
        </b>
        <span>{live ? (done >= REGULATION ? 'Overtime' : 'Round ' + (done + 1)) : won ? 'We win' : 'We lose'}</span>
      </p>
      <Team name={show.rival.name} power={show.rival.power} chance={1 - show.chance} />
      <Strip rounds={show.result.log.slice(0, done)} />
    </div>
  );
}

function Team(props: { name: string; power: number; chance: number }) {
  return (
    <p class="team">
      <b>{props.name}</b>
      <span>
        {props.power} Power <em>{percent(props.chance)}</em>
      </span>
    </p>
  );
}

/** Every round so far as a block: yellow for ours, grey for theirs. */
function Strip({ rounds }: { rounds: Round[] }) {
  const cells = Math.max(REGULATION, Math.ceil(rounds.length / 6) * 6);
  const ours = rounds.filter((r) => r.winner === 0).length;
  return (
    <div class="strip" role="img" aria-label={'Rounds won: ' + ours + ', lost: ' + (rounds.length - ours)}>
      {Array.from({ length: cells }, (_, i) => (
        <i key={i} class={rounds[i] && (rounds[i].winner === 0 ? 'us' : 'them')} />
      ))}
    </div>
  );
}

// --- On the Home page ------------------------------------------------------

/** The match in words: who shot whom, and which stat decided it. */
export function LivePanel({ client, now }: PageProps) {
  const moment = onAir(client, now);
  if (!moment) {
    return (
      <section class="live">
        <h2>First match</h2>
        <ol class="feed">
          <li class="neutral">Cables untangled. Everybody is on the server.</li>
        </ol>
      </section>
    );
  }
  const { show, live, done, progress } = moment;
  const rounds = show.result.log;
  const round = live ? rounds[done]! : null;
  const checks = tallyChecks(rounds.slice(0, done));
  return (
    <section class="live">
      <h2>
        {round ? 'Round ' + (done + 1) : client.finished?.won ? 'We win' : 'We lose'}
        <small>
          {round ? (round.attackers === 0 ? 'Attacking on ' : 'Defending on ') : 'On '}
          {MAPS[show.match.map].name}
        </small>
      </h2>
      {round ? <Feed show={show} round={round} index={done} progress={progress} /> : <FinalWhistle client={client} />}
      <CheckCells checks={checks} />
      <details class="more">
        <summary>Round by round</summary>
        <OurFive show={show} done={done} />
        <History show={show} done={done} />
      </details>
    </section>
  );
}

function Feed(props: { show: Broadcast; round: Round; index: number; progress: number }) {
  const { show, round, index, progress } = props;
  const story = tellRound(told(show), round, index).lines;
  const shown = story.slice(0, Math.floor(progress * (story.length + 1.5)));
  return (
    <ol class="feed">
      {shown.length < LINES && (
        <li class="neutral">
          {BUYS[round.buys[0]][0]} against {BUYS[round.buys[1]][1]}
        </li>
      )}
      {shown.slice(-LINES).map((line, i) => (
        <FeedLine key={index + '-' + (shown.length > LINES ? shown.length - LINES : 0) + '-' + i} line={line} />
      ))}
    </ol>
  );
}

function FeedLine({ line }: { line: Line }) {
  return (
    <li class={line.side}>
      <abbr title={line.check ? 'Decided by ' + STATS[line.check].name : undefined}>{line.check && STATS[line.check].short}</abbr>
      {line.text}
    </li>
  );
}

/** Between two matches: what it paid, who stood out, and where it was won or lost. */
function FinalWhistle({ client }: { client: Client }) {
  const { broadcast, prize, fans, star } = client.finished!;
  const { match, result } = broadcast;
  return (
    <div class="feed whistle">
      <p>
        {money(prize)} prize money and {compact(fans)} new fans. Best on the server: {star}.
      </p>
      <p>{tellChecks(result.checks)}</p>
      <p>
        Form on the day:{' '}
        {match.us.fighters.map((f, i) => (
          <span key={f.role} class="form">
            {f.handle} <b class={classes(match.form[i]! > 0 && 'up', match.form[i]! < 0 && 'down')}>{signed(match.form[i]!)}</b>
          </span>
        ))}
      </p>
    </div>
  );
}

/** Duels won and lost per stat, which is the whole match in five numbers. */
function CheckCells({ checks }: { checks: MatchResult['checks'] }) {
  return (
    <dl class="checks" aria-label="Duels won and lost by stat">
      {STAT_IDS.map((stat) => {
        const [won, lost] = checks[stat];
        return (
          <div key={stat}>
            <dt>{STATS[stat].name}</dt>
            <dd>
              <b>{won}</b>-{lost}
            </dd>
            <div class="duel" aria-hidden="true">
              <i style={{ flexGrow: won + 0.5 }} />
              <i style={{ flexGrow: lost + 0.5 }} />
            </div>
          </div>
        );
      })}
    </dl>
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
    <table>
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
  );
}

function History({ show, done }: { show: Broadcast; done: number }) {
  return (
    <ol class="history">
      {show.result.log
        .slice(0, done)
        .map((round, i) => (
          <li key={i} class={round.winner === 0 ? 'us' : 'them'}>
            <b>{round.score.join(':')}</b> {tellRound(told(show), round, i).summary}
          </li>
        ))
        .reverse()}
    </ol>
  );
}
