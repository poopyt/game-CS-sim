import { useEffect, useRef, useState } from 'preact/hooks';
import { makeTag } from '../../content/names.ts';
import { SPEEDS } from '../../content/speeds.ts';
import { roundBeats } from '../../engine/index.ts';
import { Choice, Section, type PageProps } from '../bits.tsx';
import type { Client } from '../client.ts';
import { keeps } from '../storage.ts';

export function SettingsPage({ client }: PageProps) {
  return (
    <>
      <GameSpeed client={client} />
      <Name client={client} />
      <Saves client={client} />
      <StartOver client={client} />
    </>
  );
}

function GameSpeed({ client }: { client: Client }) {
  return (
    <Section title="Game speed" aside="Length of a round">
      <Choice
        class="speeds"
        label="Game speed"
        value={client.state.speed}
        pick={(speed) => client.send({ type: 'speed', speed })}
        options={SPEEDS.map((id) => ({ id, name: id + '×', note: roundBeats(id) + ' seconds' }))}
      />
      <p class="facts">
        Slower rounds leave you time to read along. Longer matches pay more, so money comes in just as fast, but seasons take longer and so does the climb.
        While the game is closed, matches always run at&nbsp;2×.
      </p>
    </Section>
  );
}

function Name({ client }: { client: Client }) {
  const { org } = client.state;
  /** What is being typed. Until then the field shows the name the club has, also after another career was loaded. */
  const [typed, setTyped] = useState<string | null>(null);
  const name = typed ?? org.name;
  return (
    <Section title="Team name">
      <form
        class="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          client.send({ type: 'rename', name, tag: makeTag(name) });
          setTyped(null);
        }}
      >
        <label class="hidden" for="rename">
          Team name
        </label>
        <input id="rename" maxLength={24} autocomplete="off" value={name} onInput={(e) => setTyped(e.currentTarget.value)} />
        <button type="submit" class="ghost" disabled={!name.trim() || name.trim() === org.name}>
          Rename
        </button>
      </form>
    </Section>
  );
}

/** What to know about a career that lives in this browser alone. */
const KEPT = {
  frame: 'The game saves by itself, in this browser only. Some phones clear that when the browser closes, so copy the save now and then.',
  iphone:
    'The game saves by itself, in this browser only. iPhones and iPads can delete that when you have not opened the game for a week. To be safe, copy the save and put the game on your Home Screen (Share, then Add to Home Screen). Start it from there and paste the save under "I already have a career".',
  mac: 'The game saves by itself, in this browser only. Safari can delete that when you have not opened the game for a week. To be safe, copy the save and put the game in your Dock (File, then Add to Dock). Start it from there and paste the save under "I already have a career".',
  long: 'The game saves by itself, on this device only. Copy the save to keep a backup or to move it somewhere else.',
};

function Saves({ client }: { client: Client }) {
  const [text, setText] = useState('');
  const [said, setSaid] = useState({ copy: '', load: '' });

  const copy = async () => {
    const save = client.export();
    try {
      await navigator.clipboard.writeText(save);
      setSaid({ copy: 'Copied. Keep it somewhere safe.', load: '' });
    } catch {
      setText(save);
      setSaid({ copy: 'Copying was blocked. Your save is in the field below, to copy by hand.', load: '' });
    }
  };
  const load = () => {
    try {
      client.import(text);
      setText('');
      setSaid({ copy: '', load: 'Career loaded.' });
    } catch (error) {
      setSaid({ copy: '', load: error instanceof Error ? error.message : 'That did not work.' });
    }
  };

  return (
    <Section title="Your save">
      <p class="facts">{client.local ? KEPT[keeps()] : 'The game saves by itself. Copy the save to keep a backup or to move it somewhere else.'}</p>
      <button type="button" class="ghost wide" onClick={copy}>
        Copy save
      </button>
      <Answer text={said.copy} />
      <label for="save-text">Paste a save here</label>
      <textarea id="save-text" rows={3} spellcheck={false} value={text} onInput={(e) => setText(e.currentTarget.value)} />
      <button type="button" class="ghost wide" disabled={!text.trim()} onClick={load}>
        Load pasted save
      </button>
      <Answer text={said.load} />
    </Section>
  );
}

/** What came of a press, right under its button. It is brought into view, because a keyboard on the screen leaves little room. */
function Answer({ text }: { text: string }) {
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (text) line.current!.scrollIntoView({ block: 'nearest' });
  }, [text]);
  return (
    <p role="status" ref={line}>
      {text}
    </p>
  );
}

/** Two taps this close together, in milliseconds, are one decision. */
const DOUBLE_TAP = 500;

function StartOver({ client }: { client: Client }) {
  /** When the button was pressed for the first time, or null while nobody has. */
  const [asked, setAsked] = useState<number | null>(null);
  const startOver = () => {
    if (Date.now() - asked! <= DOUBLE_TAP) return;
    client.startOver();
    location.hash = 'home'; // Or the new team would begin on this page.
  };
  return (
    <Section title="Start over">
      <p class="facts">
        This deletes the career for good: the squad, your rank, clout, the playbook and every record. Copy the save first if you might want it back.
      </p>
      <div class="actions">
        {/* One and the same button, so that whoever came by keyboard stays on it. */}
        <button type="button" class="ghost" onClick={() => setAsked(asked === null ? Date.now() : null)}>
          {asked === null ? 'Start over from nothing' : 'Keep it'}
        </button>
        {asked !== null && (
          <button type="button" class="danger" onClick={startOver}>
            Delete this career
          </button>
        )}
      </div>
    </Section>
  );
}
