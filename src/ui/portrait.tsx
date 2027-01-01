import type { ComponentChildren } from 'preact';
import { memo } from 'preact/compat';
import { Rng } from '../engine/index.ts';

/**
 * Everybody gets a face, drawn from their name: same name, same face, for as
 * long as they play. Three tones only, taken from the card they are on.
 */
const INK = 'ink';
const LIGHT = 'light';
const SHADE = 'shade';

const HEADS = [
  'M27 30c0-10 6-15 13-15s13 5 13 15c0 11-6 19-13 19s-13-8-13-19z',
  'M26.5 28c0-9 6-13 13.5-13s13.5 4 13.5 13v6c0 8-6 15-13.5 15S26.5 42 26.5 34z',
  'M28 29c0-10 5.5-14 12-14s12 4 12 14c0 10-5 20.5-12 20.5S28 39 28 29z',
];

const HAIR: readonly ComponentChildren[] = [
  // Cropped
  <path class={INK} d="M26 30c-.5-11 6-16.5 14-16.5S54.5 19 54 30c-1.5-4.5-3-7.5-5-9-5 1.5-13 1.5-18 0-2 1.5-3.5 4.5-5 9z" />,
  // Parted
  <path class={INK} d="M25.5 32c-2.5-13 5-21 15.5-21 9 0 15 6 13.5 19-1.5-4-3.5-7-6.5-9-6 2.5-12 2-16.5-1-3 3-5 7-6 12z" />,
  // Curls
  <g class={INK}>
    <circle cx="28" cy="23" r="5" />
    <circle cx="33" cy="16.5" r="6" />
    <circle cx="40.5" cy="14" r="6.5" />
    <circle cx="48" cy="17" r="6" />
    <circle cx="52.5" cy="23.5" r="4.8" />
    <circle cx="27" cy="29" r="3.2" />
    <circle cx="53" cy="29.5" r="3" />
  </g>,
  // Spikes
  <path class={INK} d="m26 31-2.5-9 5 1.5-1-8 6.5 3.5 2-8 5.5 5.5L47 10l1 8 6.5-2-1.5 7.5 4-.5-3 8c-1.5-4-3-7-5.5-8.5-5 2-12 2-16.5 0-2.5 1.5-4.5 4-6 8.5z" />,
  // Shaved
  null,
  // Strip
  <path class={INK} d="M35.5 24c-1.5-8-.5-16 4.5-18 5 2 6 10 4.5 18-2.5-1.2-6.5-1.2-9 0z" />,
  // Bob
  <path class={INK} d="M24.5 43c-3-21 3-32.5 15.5-32.5S58.5 22 55.5 43l-4.5-1c1.5-8 .5-13.5-2-18-6 1.5-12.5.5-17-2.5-2.5 5-3.5 12-2.5 20.5z" />,
  // Topknot
  <g class={INK}>
    <circle cx="40" cy="8.5" r="5" />
    <path d="M26 29c0-10.5 6.5-16 14-16s14 5.5 14 16c-2-5-4-8-6.5-9.5-4.5 1-10.5 1-15 0C30 21 28 24 26 29z" />
  </g>,
];

/** Hair that hangs behind the head. */
const LONG = <path class={INK} d="M23.5 31C23.5 17 30 10.5 40 10.5S56.5 17 56.5 31v23c-4 3-8 4-16.5 4s-12.5-1-16.5-4z" />;
const FRINGE = <path class={INK} d="M26 33c-1-13 5-19.5 14-19.5S55 20 54 33c-2-5.5-6-9.5-14-12-8 2.5-12 6.5-14 12z" />;

const HATS: readonly ComponentChildren[] = [
  // Cap
  <g>
    <path class={INK} d="M25 26.5C25 16.5 31 12 40 12s15 4.5 15 14.5z" />
    <path class={INK} d="M38 23.5h19c3 1 4.5 2.5 4.5 4H40z" />
    <path class={LIGHT} d="M36 17.5h8v5h-8z" />
  </g>,
  // Beanie
  <g>
    <path class={INK} d="M26 25c-.5-10.5 5-15.5 14-15.5S54.5 14.5 54 25z" />
    <path class={SHADE} d="M25 22.5h30v6H25z" />
  </g>,
  // Headband
  <g>
    {/* Worn over cropped hair. */}
    <path class={INK} d="M26 30c-.5-11 6-16.5 14-16.5S54.5 19 54 30c-1.5-4.5-3-7.5-5-9-5 1.5-13 1.5-18 0-2 1.5-3.5 4.5-5 9z" />
    <path class={LIGHT} d="M26.8 21.5c8-2.5 18.4-2.5 26.4 0l.6 4.5c-9-2.5-18.6-2.5-27.6 0z" />
  </g>,
];

const HOOD = <path class={INK} d="M17.5 62C13 28 22 6.5 40 6.5S67 28 62.5 62l-8 2c4-22 1.5-40-14.5-40S21.5 42 25.5 64z" />;

const EYES: readonly ComponentChildren[] = [
  <path class="line" d="M34.5 32v2.5M45.5 32v2.5" />,
  <path class="line" d="M32.5 33.5h4M43.5 33.5h4" />,
  <path class="line" d="M32.5 34c1-1.5 3-1.5 4 0M43.5 34c1-1.5 3-1.5 4 0" />,
];
const BROWS: readonly ComponentChildren[] = [
  <path class="line" d="m31.5 28.5 6 1M42.5 29.5l6-1" />,
  <path class="line" d="M31.5 29.5h6M42.5 29.5h6" />,
  <path class="line" d="m31.5 27.5 6 2.5M42.5 29.5l6-1" />,
];
const MOUTHS: readonly ComponentChildren[] = [
  <path class="line" d="M36.5 43h7" />,
  <path class="line" d="M35.5 42c2 2.5 7 2.5 9 0" />,
  <path class="line" d="M36.5 43.5c3 .3 5.5-.3 7.5-1.8" />,
];

const GLASSES: readonly ComponentChildren[] = [
  <g class="line">
    <rect x="30.5" y="30" width="8" height="7" rx="2.5" />
    <rect x="41.5" y="30" width="8" height="7" rx="2.5" />
    <path d="M38.5 33h3" />
  </g>,
  <path class={INK} d="M29.5 30h21l-1 5c-.5 2-2 3-4 3-2.5 0-4-1.5-4.5-4h-2c-.5 2.5-2 4-4.5 4-2 0-3.5-1-4-3z" />,
];

const BEARD = 'M27.5 34c0 11 6 17 12.5 17s12.5-6 12.5-17c-1.5 4-3 5.8-5 6.3-4-1.5-11-1.5-15 0-2-.5-3.5-2.3-5-6.3z';

const TOPS: readonly ComponentChildren[] = [
  // Hoodie with strings
  <g>
    <path class={INK} d="M7 80c0-14 8-20.5 22-23.5 3 5 7 7.5 11 7.5s8-2.5 11-7.5c14 3 22 9.5 22 23.5z" />
    <path class="line pale" d="M35 64v9M45 64v8" />
  </g>,
  // Jersey with a collar
  <g>
    <path class={INK} d="M7 80c0-14 8-20 23-23l10 11 10-11c15 3 23 9 23 23z" />
    <path class={LIGHT} d="m28 57.5 3-2.5 9 11 9-11 3 2.5L40 72z" />
  </g>,
  // Training top with a stripe
  <g>
    <path class={INK} d="M7 80c0-14 8-20.5 24-23 2.5 2.5 5.5 3.5 9 3.5s6.5-1 9-3.5c16 2.5 24 9 24 23z" />
    <path class={LIGHT} d="M15.5 65.5c2-2 4-3.5 6.5-4.8L26.5 80h-5zM64.5 65.5c-2-2-4-3.5-6.5-4.8L53.5 80h5z" />
  </g>,
];

const HEADSET = (
  <g>
    <path class="line band" d="M25 33C23.5 16.5 30.5 9 40 9s16.5 7.5 15 24" />
    <rect class="cup" x="21.5" y="28" width="7" height="12" rx="3" />
    <rect class="cup" x="51.5" y="28" width="7" height="12" rx="3" />
    <path class="line pale" d="M25 40c.5 5 4 7.5 9 7.5" />
  </g>
);

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const Portrait = memo(function Portrait({ name }: { name: string }) {
  const rng = new Rng(hash(name));
  const head = rng.pick(HEADS);
  const wears = rng.next();
  const long = rng.chance(0.22);
  const hat = wears < 0.34 ? rng.pick(HATS) : null;
  const hood = wears > 0.9;
  const hair = rng.pick(HAIR);
  const shades = rng.next();
  const chin = long ? 1 : rng.next();
  const headset = rng.chance(0.72);
  return (
    <svg class="portrait" viewBox="6 2 68 76" aria-hidden="true">
      {long && !hood && LONG}
      <path class={SHADE} d="M33 43h14v14c-2 4-4 5.5-7 5.5S35 61 33 57z" />
      {rng.pick(TOPS)}
      <circle class={LIGHT} cx="27" cy="34" r="3.2" />
      <circle class={LIGHT} cx="53" cy="34" r="3.2" />
      <path class={LIGHT} d={head} />
      {chin < 0.18 && <path class={INK} d={BEARD} />}
      {chin >= 0.18 && chin < 0.4 && <path class={SHADE} d={BEARD} />}
      {rng.pick(EYES)}
      {rng.pick(BROWS)}
      <path class="line soft" d="M40 34v4.5l-2 1" />
      <g class={chin < 0.18 ? 'inverse' : undefined}>{rng.pick(MOUTHS)}</g>
      {hood ? HOOD : (hat ?? (long ? FRINGE : hair))}
      {shades < 0.16 && GLASSES[0]}
      {shades > 0.93 && GLASSES[1]}
      {headset && HEADSET}
    </svg>
  );
});
