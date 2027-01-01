import { render, type ComponentChild } from 'preact';
import { App } from './app.tsx';
import { claudeSlot, type ClaudeHost } from './claude-slot.ts';
import { Client } from './client.ts';
import { Broken, Unreachable } from './cover.tsx';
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
  show(<p class="loading">Loading your club</p>);
  try {
    const { slot, saved } = await inTime(findSave());
    open(slot, saved);
  } catch {
    show(<Unreachable retry={() => void start()} />);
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

setInterval(() => client?.tick(Date.now()), 200);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) client?.save(Date.now());
  else client?.tick(Date.now());
});
addEventListener('pagehide', () => client?.save(Date.now()));
void start();
