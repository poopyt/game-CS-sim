import { useState } from 'preact/hooks';
import { BALANCE } from '../../balance/config.ts';
import { rankName } from '../../content/leagues.ts';
import { canStartEra, legacyBonus } from '../../engine/index.ts';
import { compact, money, percent, span, times } from '../../narration/format.ts';
import { Section, type PageProps } from '../bits.tsx';

export function ClubPage({ client }: PageProps) {
  const { state } = client;
  const { career } = state;
  return (
    <>
      <p class="lead">
        <b>{state.org.name}</b> ({state.org.tag}), {span(state.beat)} in business.
      </p>
      <Era client={client} />
      <Section title="Career">
        <table class="stats two">
          <tbody>
            <Fact name="Best league" value={rankName(career.bestRank)} />
            <Fact name="Matches" value={compact(career.matches)} />
            <Fact name="Win rate" value={career.matches ? percent(career.wins / career.matches) : '-'} />
            <Fact name="Seasons won" value={compact(career.seasonsWon)} />
            <Fact name="Players signed" value={compact(career.signings)} />
            <Fact name="Fans" value={compact(state.fans)} />
            <Fact name="Earned in total" value={money(career.earned)} />
          </tbody>
        </table>
      </Section>
      <Saves client={client} />
    </>
  );
}

function Fact(props: { name: string; value: string }) {
  return (
    <tr>
      <td>{props.name}</td>
      <td>{props.value}</td>
    </tr>
  );
}

/** Prestige, told as what really happens to shooters: a sequel comes out and everyone starts again. */
function Era({ client }: Pick<PageProps, 'client'>) {
  const { state } = client;
  const [sure, setSure] = useState(false);
  const ready = canStartEra(state);
  const target = Math.max(BALANCE.era.unlockRank, (state.legacy ?? -1) + 1);
  const offer = ready ? state.era.bestRank : target;
  const row = (rank: number | null) =>
    times(legacyBonus(rank, 'sponsorIncome')) + ' money, ' + times(legacyBonus(rank, 'strength')) + ' strength';

  return (
    <Section title={'Breachline ' + state.era.number} aside={span(state.beat - state.era.startedAt) + ' so far'}>
      <p>
        When a new version of the game ships, every team starts from the bottom again. Your ladder rank, cash, fans, training
        and HQ reset. Your players, their experience and your legacy carry over.
      </p>
      <ul class="plain">
        <li>
          Legacy now <b>{row(state.legacy)}</b>
        </li>
        <li>
          {ready ? 'If you move on now' : 'After reaching ' + rankName(target)} <b>{row(offer)}</b>
        </li>
      </ul>
      {ready && !sure && (
        <button type="button" class="key" onClick={() => setSure(true)}>
          Move on to Breachline {state.era.number + 1}
        </button>
      )}
      {ready && sure && (
        <div class="pair">
          <button
            type="button"
            class="key danger"
            onClick={() => {
              client.send({ type: 'newEra' });
              setSure(false);
            }}
          >
            Yes, start again
          </button>
          <button type="button" class="key quiet" onClick={() => setSure(false)}>
            Not yet
          </button>
        </div>
      )}
    </Section>
  );
}

function Saves({ client }: Pick<PageProps, 'client'>) {
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);

  const copy = async () => {
    const save = client.export();
    try {
      await navigator.clipboard.writeText(save);
      setNote('Copied. Keep it somewhere safe.');
    } catch {
      setText(save);
      setNote('Copying was blocked, so here it is to copy by hand.');
    }
  };
  const load = () => {
    try {
      client.import(text);
      setText('');
      setNote('Career loaded.');
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'That did not work.');
    }
  };

  return (
    <Section title="Your save">
      <p>The game saves itself on this device. Copy the save to back it up or move it to another one.</p>
      <div class="pair">
        <button type="button" class="key quiet" onClick={copy}>
          Copy save
        </button>
        <button type="button" class="key quiet" disabled={!text.trim()} onClick={load}>
          Load pasted save
        </button>
      </div>
      <label for="save-text">Paste a save here</label>
      <textarea
        id="save-text"
        rows={3}
        spellcheck={false}
        value={text}
        onInput={(e) => setText(e.currentTarget.value)}
      />
      {note && <p role="status">{note}</p>}
      {sure ? (
        <div class="pair">
          <button type="button" class="key danger" onClick={() => client.startOver()}>
            Delete this career
          </button>
          <button type="button" class="key quiet" onClick={() => setSure(false)}>
            Keep it
          </button>
        </div>
      ) : (
        <button type="button" class="key quiet" onClick={() => setSure(true)}>
          Start over from nothing
        </button>
      )}
    </Section>
  );
}
