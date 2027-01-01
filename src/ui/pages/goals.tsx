import { BALANCE } from '../../balance/config.ts';
import { DAILY } from '../../content/daily.ts';
import { DIVISIONS, rankName } from '../../content/leagues.ts';
import { MISSION_IDS, MISSIONS, type MissionDef, type MissionId } from '../../content/missions.ts';
import { RARITIES } from '../../content/rarities.ts';
import {
  checkpointClout,
  checkpointsReady,
  dailyClout,
  dailyReady,
  missionProgress,
  rewardsReady,
  slotPrice,
  type GameState,
  type MissionProgress,
} from '../../engine/index.ts';
import { compact, count } from '../../narration/format.ts';
import { Bar, classes, Clout, Section, type PageProps } from '../bits.tsx';
import { dayOf, type Client } from '../client.ts';
import { Icon } from '../icons.tsx';

/** The last checkpoint we passed, and the next few. */
const CHECKPOINTS_AHEAD = 4;

interface Open {
  id: MissionId;
  def: MissionDef;
  progress: MissionProgress;
  /** How close the current step is, from 0 to 1. */
  share: number;
}

/** Missions that still have something to give, in the order worth reading them. */
function openMissions(state: GameState): Open[] {
  return MISSION_IDS.map((id): Open => {
    const progress = missionProgress(state, id);
    return { id, def: MISSIONS[id], progress, share: progress.next ? progress.now / progress.next.goal : 1 };
  })
    .filter(({ progress }) => progress.ready > 0 || progress.next)
    .sort((a, b) => {
      const rank = ({ progress, def }: Open) => (progress.ready > 0 ? 0 : def.tour ? 1 : 2);
      // The tour keeps its own order; everything else goes by how close it is.
      return rank(a) - rank(b) || (rank(a) === 2 ? b.share - a.share : 0);
    });
}

/** What a step asks for, in words. */
function taskOf({ def, progress }: Open): string {
  const at = progress.ready > 0 ? progress.claimed + progress.ready - 1 : progress.claimed;
  const goal = def.steps[at]?.[0] ?? 0;
  return ((goal === 1 && def.one) || def.task).replace('{n}', compact(goal)).replace('{rarity}', RARITIES[goal]?.name ?? '');
}

function collectAll(client: Client, day: number): void {
  const { state } = client;
  if (dailyReady(state, day)) client.send({ type: 'claimDaily', day });
  if (checkpointsReady(state).count > 0) client.send({ type: 'claimCheckpoints' });
  for (const mission of MISSION_IDS) if (missionProgress(state, mission).ready > 0) client.send({ type: 'claim', mission });
}

export function GoalsPage({ client, now }: PageProps) {
  const { state } = client;
  const day = dayOf(now);
  const waiting = rewardsReady(state, day);
  const open = openMissions(state);
  const finished = MISSION_IDS.length - open.length;
  return (
    <>
      {waiting > 1 && (
        <button type="button" class="main wide" onClick={() => collectAll(client, day)}>
          Collect all {waiting} rewards
        </button>
      )}
      <Daily client={client} day={day} />
      <Checkpoints client={client} />
      <Section title="Missions" aside={finished > 0 && finished + ' of ' + MISSION_IDS.length + ' complete'}>
        <ul class="missions">
          {open.map((mission) => (
            <Mission key={mission.id} client={client} mission={mission} />
          ))}
        </ul>
      </Section>
      <Section title="What clout buys">
        <p class="facts">Clout only comes from this page. There is nowhere to buy it.</p>
        <table class="prices">
          <tbody>
            <Spend what="A new scouting report right now" clout={BALANCE.clout.report} />
            <Spend what="One with a single position in it" clout={BALANCE.clout.reportFor} />
            <Spend what="One more place on the roster" clout={slotPrice(state)} />
            <Spend what="A second position for a player" clout={BALANCE.clout.teach} />
            <Spend what={'Scouting upgrade: every ' + BALANCE.clout.minutes + ' minutes of waiting'} clout={1} />
          </tbody>
        </table>
      </Section>
    </>
  );
}

function Spend({ what, clout }: { what: string; clout: number }) {
  return (
    <tr>
      <td>{what}</td>
      <td>
        <Clout n={clout} />
      </td>
    </tr>
  );
}

function Collect({ label, clout, press }: { label: string; clout: number; press: () => void }) {
  return (
    <button type="button" class="main" aria-label={label + ', ' + clout + ' clout'} onClick={press}>
      Collect <Clout n={clout} />
    </button>
  );
}

function Daily({ client, day }: { client: Client; day: number }) {
  const { daily } = client.state;
  const ready = dailyReady(client.state, day);
  const collected = ready ? daily.count % DAILY.length : ((daily.count - 1) % DAILY.length) + 1;
  return (
    <Section title="Daily login" aside={ready ? 'Ready' : 'Back tomorrow'}>
      <ol class="daily">
        {DAILY.map((clout, i) => {
          const today = ready && i === collected;
          return (
            <li key={i} class={classes(i < collected && 'done', today && 'today')}>
              <span>Day {i + 1}</span>
              {i < collected ? <Icon id="check" /> : <Clout n={clout} />}
            </li>
          );
        })}
      </ol>
      {ready && <Collect label="Collect daily login" clout={dailyClout(daily.count)} press={() => client.send({ type: 'claimDaily', day })} />}
      <p class="facts">Miss a day and nothing resets. The next one simply waits for you.</p>
    </Section>
  );
}

/** Every division reached for the first time, in any era. */
function Checkpoints({ client }: { client: Client }) {
  const { state } = client;
  const { bestRank } = state.career;
  const { count: ready, clout } = checkpointsReady(state);
  return (
    <Section title="Checkpoints" aside={'Best: ' + rankName(bestRank)}>
      <ol class="track">
        {Array.from({ length: CHECKPOINTS_AHEAD }, (_, i) => bestRank + i).map((rank) => (
          <li key={rank} class={classes(rank === bestRank && 'done', rank % DIVISIONS === 0 && 'gate')}>
            <span>{rankName(rank)}</span>
            {rank === bestRank ? <Icon id="check" /> : <Clout n={checkpointClout(rank)} plus />}
          </li>
        ))}
      </ol>
      {ready > 0 && <Collect label={'Collect ' + count(ready, 'checkpoint')} clout={clout} press={() => client.send({ type: 'claimCheckpoints' })} />}
      <p class="facts">Each division pays the first time you get there. A new league pays more, and a gatekeeper stands in front of it.</p>
    </Section>
  );
}

function Mission({ client, mission }: { client: Client; mission: Open }) {
  const { id, def, progress, share } = mission;
  const { next, now, ready, clout } = progress;
  return (
    <li class={ready > 0 ? 'ready' : undefined}>
      <h3>{def.name}</h3>
      <p>{taskOf(mission)}</p>
      {ready > 0 ? (
        <Collect label={'Collect ' + def.name} clout={clout} press={() => client.send({ type: 'claim', mission: id })} />
      ) : (
        next && (
          <>
            <Clout n={next.clout} plus />
            <Bar share={share} label={compact(now) + ' of ' + compact(next.goal)} />
            {def.metric !== 'setOf' && next.goal > 1 && (
              <small>
                {compact(now)} / {compact(next.goal)}
              </small>
            )}
          </>
        )
      )}
    </li>
  );
}

/** On the Home page: rewards to collect, or else the next thing to aim for. */
export function GoalStrip({ client, now }: PageProps) {
  const { state } = client;
  const waiting = rewardsReady(state, dayOf(now));
  const next = openMissions(state)[0];
  if (waiting > 0) {
    return (
      <a class="strip-link ready" href="#goals">
        <span>
          <b>{count(waiting, 'reward')} to collect</b>
          Clout is waiting on the Goals page.
        </span>
        <Icon id="next" />
      </a>
    );
  }
  if (!next?.progress.next) return null;
  return (
    <a class="strip-link" href="#goals">
      <span>
        <b>{next.def.name}</b>
        {taskOf(next)}
        <Bar share={next.share} />
      </span>
      <Clout n={next.progress.next.clout} plus />
      <Icon id="next" />
    </a>
  );
}
