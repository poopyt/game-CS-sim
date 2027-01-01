import { useState } from 'preact/hooks';
import { patchFor } from '../../content/eras.ts';
import { rankName } from '../../content/leagues.ts';
import { makeTag } from '../../content/names.ts';
import { CHAPTER_IDS, CHAPTERS, PAGE_IDS, PAGES, type PageId } from '../../content/pages.ts';
import {
  canStartEra,
  coreSlots,
  currentPatch,
  legacyBonus,
  nextPages,
  pagesFor,
  pagesToLearn,
  powerIn,
  rankToEndEra,
  type GameState,
} from '../../engine/index.ts';
import { bonus, compact, count, money, percent, span } from '../../narration/format.ts';
import { classes, Section, type PageProps } from '../bits.tsx';
import { PlayerCard } from '../cards.tsx';
import type { Client } from '../client.ts';
import { Icon } from '../icons.tsx';
import { keeps } from '../storage.ts';

export function ClubPage({ client }: PageProps) {
  const { state } = client;
  return (
    <>
      <Playbook client={client} />
      <Era client={client} />
      <Career state={state} />
      <Name client={client} />
      <Saves client={client} />
    </>
  );
}

// --- The playbook ----------------------------------------------------------

function Playbook({ client }: { client: Client }) {
  const { state } = client;
  const left = pagesToLearn(state);
  const open = nextPages(state);
  return (
    <Section title="Playbook" aside={left > 0 ? count(left, 'page') + ' to choose' : state.pages.length + ' of ' + PAGE_IDS.length + ' pages'}>
      <p class="facts">
        {left > 0
          ? 'Choose what the club has learned. Chapters are read from top to bottom, and pages are never lost again.'
          : 'Pages are what the club learns from a whole era. They make the next climb easier to read, and they are never lost.'}
      </p>
      <div class="playbook">
        {CHAPTER_IDS.map((chapter) => (
          <section key={chapter}>
            <h3>
              {CHAPTERS[chapter].name} <small>{CHAPTERS[chapter].does}</small>
            </h3>
            <ol>
              {PAGE_IDS.filter((id) => PAGES[id].chapter === chapter).map((id) => (
                <Page key={id} client={client} id={id} known={state.pages.includes(id)} next={left > 0 && open.includes(id)} />
              ))}
            </ol>
          </section>
        ))}
      </div>
    </Section>
  );
}

function Page(props: { client: Client; id: PageId; known: boolean; next: boolean }) {
  const { client, id, known, next } = props;
  const { name, does } = PAGES[id];
  return (
    <li class={classes(known && 'known', next && 'next')}>
      <Icon id={known ? 'check' : next ? 'next' : 'lock'} />
      <div>
        <b>{name}</b>
        {known && <span class="hidden"> (learned)</span>}
        <p>{does}</p>
        {next && (
          <button type="button" class="main" onClick={() => client.send({ type: 'learn', page: id })}>
            Learn {name}
          </button>
        )}
      </div>
    </li>
  );
}

// --- Eras ------------------------------------------------------------------

/** Starting over, told as what really happens to shooters: a new version ships and the ladder is wiped. */
function Era({ client }: { client: Client }) {
  const { state } = client;
  const [leaving, setLeaving] = useState(false);
  const { number, startedAt, bestRank } = state.era;
  const patch = currentPatch(state);
  const ready = canStartEra(state);
  const bank = ready ? bestRank : rankToEndEra(state);
  const pages = pagesFor(bank) - pagesFor(state.legacy);
  return (
    <Section title={'Era ' + number + ': ' + patch.name} aside={span(state.beat - startedAt)}>
      <p class="facts">{patch.notes}</p>
      <p class="facts">
        {ready
          ? 'You can start a new era now, or keep climbing first: every record rank makes it worth more.'
          : 'A new era opens at ' + rankName(bank) + '. Best in this one: ' + rankName(bestRank) + '.'}
      </p>
      <dl class="trade">
        <div>
          <dt>You get</dt>
          <dd>
            {count(pages, 'playbook page')} for {rankName(bank)}, and {bonus(legacyBonus(bank))} income instead of {bonus(legacyBonus(state.legacy))}.
          </dd>
        </div>
        <div>
          <dt>You keep</dt>
          <dd>
            {count(coreSlots(state), 'player')} of your choice, clout, playbook, roster places, missions and records. Scouting levels you had before cost a tenth.
          </dd>
        </div>
        <div>
          <dt>You lose</dt>
          <dd>Your rank, cash, fans, drills, club upgrades, scouting level and everybody else.</dd>
        </div>
      </dl>
      {ready && !leaving && (
        <button type="button" class="main wide" onClick={() => setLeaving(true)}>
          Plan era {number + 1}: {patchFor(number + 1).name.toLowerCase()}
        </button>
      )}
      {ready && leaving && <Leave client={client} stay={() => setLeaving(false)} />}
    </Section>
  );
}

/** The last choice of an era: who comes along. */
function Leave({ client, stay }: { client: Client; stay: () => void }) {
  const { state } = client;
  const slots = coreSlots(state);
  const own = (id: number) => state.players.find((p) => p.id === id)!;
  const ranked = [...state.players].sort((a, b) => powerIn(state, b, b.role) - powerIn(state, a, a.role));
  const [keep, setKeep] = useState(() => ranked.slice(0, slots).map((p) => p.id));
  const tap = (id: number) => setKeep((now) => (now.includes(id) ? now.filter((other) => other !== id) : [...now, id].slice(-slots)));
  const going = keep.filter((id) => own(id));
  const next = patchFor(state.era.number + 1);
  return (
    <div class="leave">
      <h3>
        Who comes along? <small>{going.length + ' of ' + slots}</small>
      </h3>
      <p class="facts">
        {next.name}: {next.notes}
      </p>
      <div class="bench">
        {ranked.map((player) => (
          <PlayerCard
            key={player.id}
            id={player.id}
            name={player.handle}
            level={player.rarity}
            role={player.role}
            power={powerIn(state, player, player.role)}
            chosen={keep.includes(player.id)}
            short
            tap={tap}
          />
        ))}
      </div>
      <div class="actions">
        <button
          type="button"
          class="main"
          onClick={() => {
            if (client.send({ type: 'newEra', keep: going }).ok) document.getElementById('page')?.scrollTo(0, 0);
            stay();
          }}
        >
          Start era {state.era.number + 1}
        </button>
        <button type="button" class="ghost" onClick={stay}>
          Keep climbing
        </button>
      </div>
    </div>
  );
}

// --- Records and housekeeping ----------------------------------------------

function Career({ state }: { state: GameState }) {
  const { career } = state;
  const facts: [string, string][] = [
    ['In business for', span(state.beat)],
    ['Highest rank', rankName(career.bestRank)],
    ['Most Team Power', compact(career.bestPower)],
    ['Matches', compact(career.matches)],
    ['Won', career.matches ? percent(career.wins / career.matches) : '–'],
    ['Longest winning streak', compact(career.bestStreak)],
    ['Seasons won', compact(career.titles)],
    ['Play-offs won', compact(career.playoffs)],
    ['Players signed', compact(career.signings)],
    ['Most fans', compact(career.mostFans)],
    ['Earned in total', money(career.earned)],
    ['Eras seen through', compact(career.eras)],
  ];
  return (
    <Section title="Career">
      <table class="prices">
        <tbody>
          {facts.map(([name, value]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function Name({ client }: { client: Client }) {
  const { org } = client.state;
  const [name, setName] = useState(org.name);
  return (
    <Section title="Team name">
      <form
        class="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          client.send({ type: 'rename', name, tag: tagFor(name) });
        }}
      >
        <label class="hidden" for="rename">
          Team name
        </label>
        <input id="rename" maxLength={24} autocomplete="off" value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <button type="submit" class="ghost" disabled={!name.trim() || name.trim() === org.name}>
          Rename
        </button>
      </form>
    </Section>
  );
}

/** Up to four letters for a team name somebody typed. */
export function tagFor(name: string): string {
  return makeTag(name).replace(/[^A-Z0-9]/g, '') || 'ECO';
}

/** What to know about a career that lives in this browser alone. */
const KEPT = {
  frame: 'The game saves by itself, in this browser only. Some phones clear that when the browser closes, so copy the save now and then.',
  iphone:
    'The game saves by itself, in this browser only. iPhones and iPads can delete that when you have not opened the game for a week. To be safe, copy the save, put the game on your Home Screen (Share, then Add to Home Screen) and paste the save there.',
  mac: 'The game saves by itself, in this browser only. Safari can delete that when you have not opened the game for a week. To be safe, copy the save, put the game in your Dock (File, then Add to Dock) and paste the save there.',
  long: 'The game saves by itself, on this device only. Copy the save to keep a backup or to move it somewhere else.',
};

function Saves({ client }: { client: Client }) {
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
      <p class="facts">{client.local ? KEPT[keeps()] : 'The game saves by itself. Copy the save to keep a backup or to move it somewhere else.'}</p>
      <div class="actions">
        <button type="button" class="ghost" onClick={copy}>
          Copy save
        </button>
        <button type="button" class="ghost" disabled={!text.trim()} onClick={load}>
          Load pasted save
        </button>
      </div>
      <label for="save-text">Paste a save here</label>
      <textarea id="save-text" rows={3} spellcheck={false} value={text} onInput={(e) => setText(e.currentTarget.value)} />
      {note && <p role="status">{note}</p>}
      <div class="actions">
        {sure ? (
          <>
            <button type="button" class="danger" onClick={() => client.startOver()}>
              Delete this career
            </button>
            <button type="button" class="ghost" onClick={() => setSure(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button type="button" class="ghost" onClick={() => setSure(true)}>
            Start over from nothing
          </button>
        )}
      </div>
    </Section>
  );
}

/** A page to choose or an era to end. */
export function clubWaiting(state: GameState): boolean {
  return pagesToLearn(state) > 0 || canStartEra(state);
}
