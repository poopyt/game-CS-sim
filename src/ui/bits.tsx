import type { ComponentChildren } from 'preact';
import { RARITIES } from '../content/rarities.ts';
import { STAT_IDS, STATS, type Stats, type StatId } from '../content/stats.ts';
import { buySteps, type Purchase } from '../engine/index.ts';
import { compact, money } from '../narration/format.ts';
import type { Client } from './client.ts';
import { Coin, Icon, type IconId } from './icons.tsx';

export interface PageProps {
  client: Client;
  /** Wall-clock time of this frame, in milliseconds. */
  now: number;
}

/** Class names, leaving out whatever does not apply. */
export const classes = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

export function Section(props: { title: string; aside?: ComponentChildren; class?: string; children: ComponentChildren }) {
  return (
    <section class={props.class}>
      <h2>
        {props.title}
        {props.aside && <small>{props.aside}</small>}
      </h2>
      {props.children}
    </section>
  );
}

// --- Buttons ---------------------------------------------------------------

/**
 * A button with a price on it. Yellow once you can pay. Until then it fills up
 * as you get closer.
 */
export function PriceButton(props: {
  /** What a press does, said in full to screen readers. */
  label: string;
  /** The word on the button, next to the price. */
  verb?: string;
  price: number;
  have: number;
  clout?: boolean;
  /** Off for another reason than money. */
  blocked?: boolean;
  press: () => void;
}) {
  const { price, have, clout, verb } = props;
  const enough = price <= have;
  const share = enough ? 1 : Math.floor((have / price) * 50) / 50;
  const cost = clout ? compact(price) : money(price);
  return (
    <button
      type="button"
      class="price"
      disabled={!enough || props.blocked}
      style={{ '--share': share * 100 + '%' }}
      aria-label={props.label + ', ' + (clout ? price + ' clout' : cost)}
      onClick={props.press}
    >
      {verb && <span>{verb}</span>}
      <b>
        {clout && <Coin />}
        {cost}
      </b>
    </button>
  );
}

/** How many levels one press buys. */
export type Amount = 1 | 10 | 'max';
const AMOUNTS: readonly Amount[] = [1, 10, 'max'];

export function AmountPicker(props: { amount: Amount; pick: (amount: Amount) => void }) {
  return (
    <Choice
      class="amounts"
      label="Levels per press"
      value={props.amount}
      pick={props.pick}
      options={AMOUNTS.map((id) => ({ id, name: id === 'max' ? 'Max' : 'x' + id }))}
    />
  );
}

/** What a press would buy, or the next level if there is no money for any. */
export function planPurchase(priceAt: (owned: number) => number, owned: number, amount: Amount, cash: number, max = Infinity): Purchase {
  const room = max - owned;
  const affordable = amount === 'max' ? buySteps(priceAt, owned, room, cash) : null;
  return affordable?.levels ? affordable : buySteps(priceAt, owned, Math.min(room, amount === 'max' ? 1 : amount), Infinity);
}

/** One out of a few. */
export function Choice<T extends string | number>(props: {
  label: string;
  value: T | null;
  options: readonly { id: T; name: ComponentChildren; note?: ComponentChildren }[];
  pick: (id: T) => void;
  class?: string;
}) {
  return (
    <div class={classes('choice', props.class)} role="group" aria-label={props.label}>
      {props.options.map(({ id, name, note }) => (
        <button key={id} type="button" aria-pressed={id === props.value} onClick={() => props.pick(id)}>
          <span>{name}</span>
          {note !== undefined && <small>{note}</small>}
        </button>
      ))}
    </div>
  );
}

// --- Numbers ---------------------------------------------------------------

export function Bar(props: { share: number; label?: string; class?: string }) {
  const width = Math.max(0, Math.min(1, props.share)) * 100 + '%';
  return (
    <div class={classes('bar', props.class)} role={props.label ? 'img' : undefined} aria-label={props.label}>
      <i style={{ width }} />
    </div>
  );
}

/** Clout as a price or a reward. */
export function Clout({ n, plus }: { n: number; plus?: boolean }) {
  return (
    <span class="clout">
      <Coin />
      {plus && '+'}
      {compact(n)}
      <span class="quiet-word"> clout</span>
    </span>
  );
}

/** A change for the better or the worse. Says so with its sign as well as its colour. */
export function Change({ n, unit }: { n: number; unit?: string }) {
  return (
    <span class={classes('change', n > 0 && 'up', n < 0 && 'down')}>
      {n > 0 ? '+' + n : n === 0 ? '±0' : '−' + -n}
      {unit}
    </span>
  );
}

/** The five stats in a row, the ones that matter in bold. */
export function StatRow(props: { stats: Stats; keys?: (stat: StatId) => boolean; bars?: number }) {
  return (
    <dl class="stat-row">
      {STAT_IDS.map((stat) => (
        <div key={stat} class={props.keys?.(stat) ? 'key' : undefined}>
          <dt>
            <abbr title={STATS[stat].name}>{STATS[stat].short}</abbr>
          </dt>
          <dd>{Math.round(props.stats[stat])}</dd>
          {props.bars && <Bar share={props.stats[stat] / props.bars} />}
        </div>
      ))}
    </dl>
  );
}

export function Rarity({ level }: { level: number }) {
  return <span class={'rarity r' + (level + 1)}>{RARITIES[level]!.name}</span>;
}

// --- Cards -----------------------------------------------------------------

/** Something to upgrade: what it is, what one press changes, and the price. */
export function UpgradeCard(props: {
  icon: IconId;
  name: string;
  level?: ComponentChildren;
  from: string;
  to: string;
  note: string;
  button: ComponentChildren;
}) {
  return (
    <li class="upgrade">
      <Icon id={props.icon} />
      <h3>{props.name}</h3>
      <p class="step">
        {props.from}
        <Icon id="next" />
        <b>{props.to}</b>
      </p>
      <p class="note">{props.note}</p>
      {props.button}
    </li>
  );
}

