import '@fontsource/vt323/latin-400.css';
import { render, type ComponentChild } from 'preact';
import { App } from './app.tsx';
import { claudeSlot, type ClaudeHost } from './claude-slot.ts';
import { Client } from './client.ts';
import { browserSlot, type SaveSlot } from './storage.ts';
import './style.css';

/** How long a save may take to answer before we say that something is wrong. */
const PATIENCE = 10_000;

const root = document.getElementById('app')!;
let client: Client | null = null;

function show(view: ComponentChild): void {
  render(null, root);
  root.textContent = ''; // index.html comes with a line of its own.
  render(view, root);
}

/** Find the save and play on from it. Runs again when this tab takes a career back from another. */
async function start(): Promise<void> {
  client = null;
  show(<p class="tuning">Tuning in...</p>);
  try {
    const { slot, saved } = await inTime(findSave());
    open(slot, saved);
  } catch {
    show(<Unreachable />);
  }
}

async function findSave(): Promise<{ slot: SaveSlot; saved: string | null }> {
  const host = (globalThis as { claude?: ClaudeHost }).claude;
  const slot = (host?.use && (await claudeSlot(host))) || browserSlot;
  return { slot, saved: await slot.load() };
}

function open(slot: SaveSlot, saved: string | null): void {
  try {
    client = new Client(slot, saved, Date.now());
  } catch (error) {
    show(<Broken saved={saved ?? ''} error={error} startOver={() => open(slot, null)} />);
    return;
  }
  client.tick(Date.now());
  show(<App client={client} restart={() => void start()} />);
}

function inTime<T>(work: Promise<T>): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_, fail) => setTimeout(() => fail(new Error('No answer.')), PATIENCE)),
  ]);
}

function Unreachable() {
  return (
    <div class="app card">
      <main id="page">
        <h1>No signal</h1>
        <p>Your saved career did not load. The squad plays on in the meantime, so nothing is lost.</p>
        <button type="button" class="key" onClick={() => void start()}>
          Try again
        </button>
      </main>
    </div>
  );
}

/** Never overwrite a save we could not read: show it, and let its owner decide. */
function Broken(props: { saved: string; error: unknown; startOver: () => void }) {
  return (
    <div class="app card">
      <main id="page">
        <h1>This save will not open</h1>
        <p>{props.error instanceof Error ? props.error.message : 'Something in it is damaged.'}</p>
        <div>
          <label for="broken-save">Your save, untouched. Copy it before doing anything else.</label>
          <textarea id="broken-save" rows={6} readOnly value={props.saved} />
        </div>
        <button type="button" class="key danger" onClick={props.startOver}>
          Give up on it and start over
        </button>
      </main>
    </div>
  );
}

setInterval(() => client?.tick(Date.now()), 200);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) client?.save(Date.now());
  else client?.tick(Date.now());
});
addEventListener('pagehide', () => client?.save(Date.now()));
void start();
