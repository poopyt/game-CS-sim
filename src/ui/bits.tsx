import type { ComponentChildren } from 'preact';
import { TIERS, tier } from '../content/tiers.ts';
import { buySteps } from '../engine/index.ts';
import { money } from '../narration/format.ts';
import type { Client } from './client.ts';

export interface PageProps {
  client: Client;
  /** Wall-clock time of this frame, in milliseconds. */
  now: number;
}

/** How many levels one press buys. */
export type Amount = 1 | 10 | 'max';
const AMOUNTS: readonly Amount[] = [1, 10, 'max'];

export function AmountPicker(props: { amount: Amount; pick: (amount: Amount) => void }) {
  return (
    <div class="amounts" role="group" aria-label="Levels per press">
      <span>Buy</span>
      {AMOUNTS.map((a) => (
        <button key={a} type="button" aria-pressed={a === props.amount} onClick={() => props.pick(a)}>
          {a === 'max' ? 'Max' : 'x' + a}
        </button>
      ))}
    </div>
  );
}

/** A buy key that always shows what this press will cost. */
export function BuyKey(props: {
  verb: string;
  /** Said to screen readers in place of the terse label. */
  label: string;
  amount: Amount;
  owned: number;
  cash: number;
  priceAt: (owned: number) => number;
  buy: (levels: number) => void;
}) {
  const { amount, owned, cash, priceAt } = props;
  const affordable = amount === 'max' ? buySteps(priceAt, owned, Infinity, cash) : null;
  const plan = affordable?.levels ? affordable : buySteps(priceAt, owned, amount === 'max' ? 1 : amount, Infinity);
  return (
    <button
      type="button"
      class="key buy"
      disabled={plan.cost > cash}
      aria-label={props.label + ', ' + plan.levels + ' level' + (plan.levels > 1 ? 's' : '') + ', ' + money(plan.cost)}
      onClick={() => props.buy(plan.levels)}
    >
      <span>
        {props.verb}
        {plan.levels > 1 ? ' +' + plan.levels : ''}
      </span>
      <b>{money(plan.cost)}</b>
    </button>
  );
}

/** Talent as a word and a row of blocks, so it never depends on colour alone. */
export function Talent(props: { tier: number }) {
  return (
    <span class={'talent t' + (props.tier + 1)}>
      {tier(props.tier).name}{' '}
      <i aria-hidden="true">
        {TIERS.map((_, i) => (
          <s key={i} class={i <= props.tier ? 'on' : ''} />
        ))}
      </i>
    </span>
  );
}

export function Meter(props: { share: number; label: string }) {
  const width = Math.max(0, Math.min(1, props.share)) * 100 + '%';
  return (
    <div class="meter" role="img" aria-label={props.label}>
      <div style={{ width }} />
    </div>
  );
}

export function Section(props: { title: string; aside?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section>
      <h2>
        {props.title}
        {props.aside && <small>{props.aside}</small>}
      </h2>
      {props.children}
    </section>
  );
}
