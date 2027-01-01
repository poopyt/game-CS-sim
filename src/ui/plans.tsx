import { PLAN_IDS, PLANS, type Check } from '../content/plans.ts';
import { STAT_IDS, STATS, wholeStat } from '../content/stats.ts';
import { STYLE_IDS, STYLES, type StyleDef, type StyleId } from '../content/styles.ts';
import {
  chanceWith,
  currentPatch,
  formFor,
  knows,
  paperChance,
  playerById,
  squadPower,
  squadSheet,
  teamStats,
  type Fixture,
  type GameState,
} from '../engine/index.ts';
import { ROLE_IDS } from '../content/roles.ts';
import { checkName } from '../narration/commentary.ts';
import { percent, signed } from '../narration/format.ts';
import { Change, Choice, classes } from './bits.tsx';
import type { Client } from './client.ts';

/** Where a style is strong and where it is soft. */
export function StyleFacts({ style }: { style: StyleId }) {
  const { strong, soft, does }: StyleDef = STYLES[style];
  return (
    <p class="facts">
      {does}
      {strong && (
        <>
          {' '}
          Strong in {checkName(strong)}, <b>soft in {checkName(soft as Check)}</b>.
        </>
      )}
    </p>
  );
}

/** A standing order: how we play against one style of team from now on. */
export function PlanPicker({ client, style, fixture }: { client: Client; style: StyleId; fixture?: Fixture }) {
  const { state } = client;
  const coached = state.auto.plan && knows(state, 'answers');
  const ready = fixture && client.prepared(fixture);
  const chosen = ready ? ready.plan : coached ? null : state.plans[style];
  const sees = fixture && ready && knows(state, 'odds');
  return (
    <Choice
      class="plans"
      label={'Game plan against ' + STYLES[style].name}
      value={chosen}
      pick={(plan) => {
        // Taking over from the coach is one press, like everything else here.
        if (coached) client.send({ type: 'auto', job: 'plan', on: false });
        client.send({ type: 'plan', against: style, plan });
      }}
      options={PLAN_IDS.map((id) => ({
        id,
        name: PLANS[id].name,
        note: sees ? percent(chanceWith(state, fixture, id, ready.lineup)) : checkNote(PLANS[id].check),
      }))}
    />
  );
}

/** "Attack and Defense" does not fit on a button. */
function checkNote(check: Check): string {
  return check === 'fight' ? STATS.attack.short + ' ' + STATS.defense.short : STATS[check].name;
}

/** Everything known about the next opponent, and how to play them. */
export function NextMatch({ client, fixture }: { client: Client; fixture: Fixture | null }) {
  const { state } = client;
  const { playoff } = state.league;
  if (!fixture) {
    return (
      <section class="next">
        <h2>{playoff ? 'Decider' : 'Season finale'}</h2>
        <p class="facts">Who comes next depends on the match being played right now.</p>
        <AllPlans client={client} />
      </section>
    );
  }
  const { rival } = fixture;
  const ours = squadPower(state);
  const coached = state.auto.plan && knows(state, 'answers');
  const patch = currentPatch(state);
  const mood = formNote(state, client, fixture);
  return (
    <section class="next">
      <h2>
        {playoff ? 'Play-off: ' : 'Next: '}
        {rival.name}
        <small>{playoff ? 'Best of three, ' + playoff.won + '-' + playoff.lost : percent(paperChance(ours, rival.power)) + ' on paper'}</small>
      </h2>
      <p class="facts">
        <b>{STYLES[rival.style].name}</b>, {rival.power} Power against our {ours}.
      </p>
      <StyleFacts style={rival.style} />
      {knows(state, 'film') && <FilmRoom client={client} fixture={fixture} />}
      {mood && <p class="facts">{mood}</p>}
      <h3>
        {coached ? 'The coach will pick' : 'Against ' + STYLES[rival.style].name + ' we always play'}
        {knows(state, 'answers') && <CoachSwitch client={client} />}
      </h3>
      <PlanPicker client={client} style={rival.style} fixture={fixture} />
      {patch.favours && (
        <p class="facts">
          This era: {patch.name.toLowerCase()}. {checkName(patch.favours)} {patch.favours === 'fight' ? 'get' : 'gets'} checked more often.
        </p>
      )}
      <AllPlans client={client} />
    </section>
  );
}

export function CoachSwitch({ client }: { client: Client }) {
  const { auto } = client.state;
  return (
    <button type="button" class="switch" role="switch" aria-checked={auto.plan} onClick={() => client.send({ type: 'auto', job: 'plan', on: !auto.plan })}>
      Coach decides
    </button>
  );
}

/** One standing order per style, all in one place. */
function AllPlans({ client }: { client: Client }) {
  return (
    <details class="more">
      <summary>
        All standing orders
        <Change n={client.matchUps()} unit=" Power" />
      </summary>
      {STYLE_IDS.map((style) => (
        <div key={style} class="order">
          <h3>{STYLES[style].name}</h3>
          <StyleFacts style={style} />
          <PlanPicker client={client} style={style} />
        </div>
      ))}
    </details>
  );
}

/** Both teams' five stats next to each other. */
function FilmRoom({ client, fixture }: { client: Client; fixture: Fixture }) {
  const { state } = client;
  const us = teamStats(squadSheet(state, client.prepared(fixture).lineup));
  const them = teamStats(fixture.rival.sheet);
  const most = Math.max(...STAT_IDS.flatMap((stat) => [us[stat], them[stat]]));
  return (
    <table class="film">
      <thead class="hidden">
        <tr>
          <th>Stat</th>
          <th>Us</th>
          <th>Them</th>
        </tr>
      </thead>
      <tbody>
        {STAT_IDS.map((stat) => {
          const lead = wholeStat(us[stat]) - wholeStat(them[stat]);
          return (
            <tr key={stat}>
              <td>{STATS[stat].name}</td>
              <td class={classes(lead > 0 && 'ahead')}>{wholeStat(us[stat])}</td>
              <td>{wholeStat(them[stat])}</td>
              <td aria-hidden="true">
                <i style={{ width: (us[stat] / most) * 100 + '%' }} />
                <i style={{ width: (them[stat] / most) * 100 + '%' }} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Who is hot and who is not, for those who have learned to look. */
function formNote(state: GameState, client: Client, fixture: Fixture) {
  if (!knows(state, 'form')) return null;
  const { lineup } = client.prepared(fixture);
  return (
    <>
      Form:{' '}
      {ROLE_IDS.map((role) => {
        const points = formFor(fixture.seed, lineup[role]);
        return (
          <span key={role} class="form">
            {playerById(state, lineup[role]).handle} <b class={classes(points > 0 && 'up', points < 0 && 'down')}>{signed(points)}</b>
          </span>
        );
      })}
    </>
  );
}
