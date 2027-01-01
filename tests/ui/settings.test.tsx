import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPEEDS } from '../../src/content/speeds.ts';
import { writeSave } from '../../src/engine/index.ts';
import { Client } from '../../src/ui/client.ts';
import { SettingsPage } from '../../src/ui/pages/settings.tsx';
import type { SaveSlot } from '../../src/ui/storage.ts';
import { clubAt } from '../helpers.ts';
import { draw } from './paper.ts';

const NOW = Date.UTC(2030, 5, 15, 12);

beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ['Date'] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A career open on the Settings page, and everything it saved since. */
async function open() {
  const kept: string[] = [];
  const slot: SaveSlot = { local: false, every: 15_000, failing: false, onTaken() {}, load: async () => null, save: (text) => void kept.push(text) };
  const client = new Client(slot, writeSave(clubAt(4, 7), NOW), NOW);
  const page = draw(() => <SettingsPage client={client} now={Date.now()} />);
  await page.redraw();
  return { client, kept, page };
}

describe('the Settings page', () => {
  it('changes the speed, shows which one is on, and saves it', async () => {
    const { client, kept, page } = await open();
    const on = () => SPEEDS.filter((speed) => page.button(speed + '×').attributes.get('aria-pressed'));
    expect(on()).toEqual([2]);
    for (const speed of SPEEDS) {
      await page.press(speed + '×');
      expect(client.state.speed).toBe(speed);
      expect(on()).toEqual([speed]);
      expect(JSON.parse(kept.at(-1)!).state.speed).toBe(speed);
    }
  });

  it('renames the team, with a tag to match', async () => {
    const { client, page } = await open();
    await page.press('Rename'); // Nothing to rename yet.
    await page.type('rename', '  Parking Lot Pigeons ');
    await page.press('Rename');
    expect(client.state.org).toEqual({ name: 'Parking Lot Pigeons', tag: 'PLP' });
    expect(page.field('rename').value).toBe('Parking Lot Pigeons');

    await page.type('rename', '★ ★');
    await page.press('Rename');
    expect(client.state.org).toEqual({ name: '★ ★', tag: 'ECO' });
  });

  it('loads a pasted save and shows the club that is in it', async () => {
    const { client, page } = await open();
    const other = clubAt(6, 5);
    other.org = { name: 'Velvet Order', tag: 'VORD' };
    other.speed = 0.5;
    await page.type('save-text', writeSave(other, NOW));
    await page.press('Load pasted save');
    expect(client.state.org).toEqual(other.org);
    expect(page.text()).toContain('Load pasted save' + 'Career loaded.'); // Right under the button.
    expect(page.field('rename').value).toBe('Velvet Order');
    expect(page.button('0.5×').attributes.get('aria-pressed')).toBe(true);
    expect(page.field('save-text').value).toBe('');
  });

  it('says what is wrong with something that is not a save, and leaves the career alone', async () => {
    const { client, kept, page } = await open();
    const { org } = client.state;
    await page.type('save-text', 'half a sa');
    await page.press('Load pasted save');
    expect(page.text()).toContain('Load pasted save' + 'This is not a save file');
    expect(client.state.org).toBe(org);
    expect(page.field('save-text').value).toBe('half a sa');
    expect(kept).toEqual([]);
  });

  it('copies the save, or shows it where the browser does not allow that', async () => {
    const { client, page } = await open();
    let clipboard = '';
    vi.stubGlobal('navigator', { clipboard: { writeText: async (text: string) => void (clipboard = text) } });
    await page.press('Copy save');
    expect(clipboard).toBe(client.export());
    expect(page.text()).toContain('Copy save' + 'Copied.');

    vi.stubGlobal('navigator', {});
    await page.press('Copy save');
    expect(page.text()).toContain('Copy save' + 'Copying was blocked.');
    expect(page.field('save-text').value).toBe(client.export());
  });

  it('starts over after two presses, and never after a double tap', async () => {
    const { client, page } = await open();
    const { career } = client.state;
    const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);
    vi.stubGlobal('location', { hash: '#settings' });

    // Whichever of the two the second tap lands on.
    for (const second of ['Delete this career', 'Keep it']) {
      await page.press('Start over from nothing');
      wait(200);
      await page.press(second);
      expect(client.fresh).toBe(false);
      expect(client.state.career).toBe(career);
      expect(location.hash).toBe('#settings');
      if (second !== 'Keep it') await page.press('Keep it');
      expect(page.text()).not.toContain('Delete this career');
    }

    await page.press('Start over from nothing');
    wait(2_000);
    await page.press('Delete this career');
    expect(client.fresh).toBe(true);
    expect(client.state.career).not.toBe(career);
    expect(location.hash).toBe('home'); // The new team does not begin on the Settings page.
  });
});
