import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { STATS } from '../content/stats.ts';
import { STEP_IDS, STEPS, type Spot, type StepDef } from '../content/tutorial.ts';
import { effects, notYet, swapNames, type Command, type Effect, type GameState } from '../engine/index.ts';
import { money, percent, rate } from '../narration/format.ts';
import { classes, NextButton, SureButton } from './bits.tsx';
import type { Client } from './client.ts';
import { Icon } from './icons.tsx';

/**
 * The tutorial on screen: the card that says what to do next, and what the
 * pages ask to find out which of their parts to light and which to dim.
 * In a career without a tutorial none of it leaves a trace.
 */

/** The last step has a page of its own, so the card counts up to the one before. */
const COUNTED = STEP_IDS.length - 1;

/** The step the tutorial is at, or null once everything is open. */
export function stepOf(state: GameState): StepDef | null {
  return state.tutorial && STEPS[state.tutorial];
}

/** Attributes for a part of a page: dimmed and out of reach while the step is about something else. */
export function part(state: GameState, spot: Spot, name?: string) {
  const step = stepOf(state);
  if (!step) return { class: name };
  // A swap starts on the bench and ends in the five.
  const on = step.spot === spot || (step.deed === 'assign' && spot === 'five');
  return { class: classes(name, !on && 'dim'), 'data-spot': spot, inert: !on };
}

/** The same for what has no element of its own to put them on. */
export function Part(props: { state: GameState; spot: Spot; lit?: boolean; children: ComponentChildren }) {
  const { state, spot, lit, children } = props;
  const step = stepOf(state);
  return step ? <div {...part(state, spot, classes('part', lit && step.spot === spot && 'lit'))}>{children}</div> : <>{children}</>;
}

/** Attributes for a button: lit if the tutorial waits for its command, blocked if it does not. */
export function turn(state: GameState, command: Command) {
  if (!state.tutorial) return {};
  const wait = notYet(state, command) !== null;
  return { lit: !wait, blocked: wait };
}

/** For a card with an upgrade on it: lit while the step tells what that one did, dimmed next to it. */
export function bought(state: GameState, spot: Spot, level: number): 'lit' | 'dim' | undefined {
  const step = stepOf(state);
  return step?.spot === spot && !step.deed ? (level > 0 ? 'lit' : 'dim') : undefined;
}

// --- The card --------------------------------------------------------------

/** What to do now and what it is good for. Between the page and the tabs on a phone, above the page on a wide screen. */
export function Guide({ client, page }: { client: Client; page: string }) {
  const { state } = client;
  const id = state.tutorial!;
  const step: StepDef = STEPS[id];
  const here = step.page === page;
  const at = STEP_IDS.indexOf(id) + 1;
  const shown = here ? effects(state).filter(visible) : [];
  const card = useRef<HTMLElement>(null);
  const seen = useRef<Element | null>(null);

  // Something new to read: a keyboard or a screen reader starts at the card.
  useLayoutEffect(() => card.current!.focus({ preventScroll: true }), [id, here]);

  // Something new is lit: bring it into view, once. After that, scrolling belongs to the player.
  useLayoutEffect(() => {
    const lit = lights()[0] ?? null;
    if (lit && lit !== seen.current) reveal(lit, seen.current?.isConnected ?? false);
    seen.current = lit;
  });
  // After a reload, the typeface arrives last and moves everything once more.
  useEffect(() => void document.fonts.ready.then(() => (seen.current = null)), []);

  // Whoever presses something that has to wait, or the page they are already on, is shown what to press.
  useEffect(() => {
    const point = ({ target }: Event) => {
      if ((target as Element).closest('.guide, a[href]:not([aria-current]), button:enabled')) return;
      const next = card.current!.querySelector('.main');
      const wanted = next ? [next] : lights();
      if (wanted[0]) reveal(wanted[0], true);
      if (!calm()) for (const e of wanted) e.animate([{ boxShadow: '0 0 0 14px #ffd21a80' }, { boxShadow: '0 0 0 0 #ffd21a00' }], 600);
    };
    addEventListener('pointerup', point);
    return () => removeEventListener('pointerup', point);
  }, []);

  return (
    <section class="guide" data-step={id} ref={card} tabIndex={-1} aria-labelledby="guide-title" aria-describedby="guide-text">
      <div class="strip" role="img" aria-label={'Step ' + at + ' of ' + COUNTED}>
        {Array.from({ length: COUNTED }, (_, i) => (
          <i key={i} class={i < at ? 'us' : undefined} />
        ))}
      </div>
      <h2 id="guide-title">{step.title}</h2>
      <p id="guide-text">{withNames(state, here ? step.text : step.way!)}</p>
      {step.gift && client.gift > 0 && <p class="gift">{step.gift.replace('{gift}', money(client.gift))}</p>}
      {shown.length > 0 && (
        <dl class="effects">
          {shown.map((effect) => (
            <div key={effect.what}>
              <dt>{effect.stat ? STATS[effect.stat].name : NUMBERS[effect.what].name}</dt>
              <dd class="step">
                {NUMBERS[effect.what].show(effect.before)}
                <Icon id="next" />
                <span class="hidden"> to </span>
                <b>{NUMBERS[effect.what].show(effect.after)}</b>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {here && !step.deed && (
        <NextButton key={id} press={() => client.send({ type: 'tutorial', go: 'next' })}>
          Next
        </NextButton>
      )}
      <SureButton class="skip" ask="Really skip?" press={() => client.send({ type: 'tutorial', go: 'skip' })}>
        Skip tutorial
      </SureButton>
    </section>
  );
}

const NUMBERS: Record<Effect['what'], { name: string; show: (n: number) => string }> = {
  stat: { name: 'Stat', show: String },
  power: { name: 'Team Power', show: String },
  chance: { name: 'Next match', show: percent },
  sponsors: { name: 'Sponsors', show: (n) => rate(n) + '/s' },
};

/** A single drill moves the chance by less than a point. When rounding hides that, there is nothing to show. */
function visible({ what, before, after }: Effect): boolean {
  const { show } = NUMBERS[what];
  return show(before) !== show(after);
}

/** A text about the player who has just signed, with the names in it. */
function withNames(state: GameState, text: string): ComponentChildren {
  const names: Record<string, string> | null = swapNames(state);
  return text.split(/\{(\w+)\}/).map((piece, i) => (i % 2 ? <b key={i}>{names?.[piece]}</b> : piece));
}

// --- Scrolling -------------------------------------------------------------

/** Room to leave around what is lit, for its outline. */
const MARGIN = 8;

/** Whatever is lit in this layout: the live match is drawn twice, and one of the two is out of sight. */
const lights = () => [...document.querySelectorAll('.lit')].filter((e) => e.getClientRects().length > 0);

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Scroll to something lit, with as much of what belongs to it as fits on the screen. */
function reveal(lit: Element, smooth: boolean): void {
  const scroller = lit.closest('#page, aside');
  if (!scroller) return; // A tab is always in view.
  const view = scroller.getBoundingClientRect();
  const room = view.height - 2 * MARGIN;
  let { top, bottom } = lit.getBoundingClientRect();
  const whole = lit.closest('[data-spot]')!.getBoundingClientRect();
  if (bottom - whole.top <= room) {
    // Its part of the page, from the heading down.
    top = whole.top;
    bottom = Math.min(whole.bottom, top + room);
  } else {
    // Or the largest thing around it that fits.
    for (let e = lit.parentElement!; e.offsetHeight <= room; e = e.parentElement!) ({ top, bottom } = e.getBoundingClientRect());
  }
  const up = top - MARGIN - view.top;
  const down = bottom + MARGIN - view.bottom;
  scroller.scrollBy({ top: up < 0 ? up : Math.max(0, Math.min(up, down)), behavior: smooth && !calm() ? 'smooth' : 'auto' });
}
