import type { ComponentChildren } from 'preact';
import type { StatId } from '../content/stats.ts';

/** Small drawings on a 24 by 24 grid, in one line weight. */
const DRAWN = {
  home: <path d="M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z" />,
  squad: (
    <>
      <path d="m12 3 8.5 6.2L17.3 19H6.7L3.5 9.2z" />
      <circle cx="12" cy="11.5" r="2.5" />
    </>
  ),
  scouts: (
    <>
      <circle cx="7" cy="15.5" r="3.8" />
      <circle cx="17" cy="15.5" r="3.8" />
      <path d="M10.8 15h2.4M3.8 13.5 6.5 5.5h3l1 7M20.2 13.5l-2.7-8h-3l-1 7" />
    </>
  ),
  league: <path d="M4 20v-5h5.3V10h5.4V5H20v15z" />,
  goals: (
    <>
      <path d="M6 21V4M6 4.5h11l-2.5 4 2.5 4H6" />
    </>
  ),
  club: (
    <>
      <path d="M4 20V8l8-4 8 4v12M8 20v-8h8v8M8 16h8" />
    </>
  ),
  settings: (
    <>
      <path d="m9.9 5.9.4-2.6h3.4l.4 2.6 2.2 1.2 2.4-.9 1.7 2.9-2 1.7v2.4l2 1.7-1.7 2.9-2.4-.9-2.2 1.2-.4 2.6h-3.4l-.4-2.6-2.2-1.2-2.4.9-1.7-2.9 2-1.7v-2.4l-2-1.7 1.7-2.9 2.4.9z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  attack: (
    <>
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5" />
    </>
  ),
  defense: <path d="M12 3.5 19 6v6c0 4.5-3 7.3-7 8.8-4-1.5-7-4.3-7-8.8V6z" />,
  reaction: <path d="M13.5 3 5.5 13.5h5.5L10 21l8.5-11H13z" />,
  tactics: (
    <>
      <circle cx="5.5" cy="18.5" r="2" />
      <path d="M7.5 18.5h5v-7h4.5M14.5 8l3.5 3.5L14.5 15M4 5l4 4M8 5 4 9" />
    </>
  ),
  nerve: <path d="M2.5 12.5h4.7L9.5 6l4.5 12 2.5-5.5h5" />,
  all: <path d="M12 4v16M4 12h16M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  partnerships: <path d="M3 7h4l5 3 5-3h4v9h-4l-5 3.5L7 16H3zM7 7v9M17 7v9" />,
  travel: <path d="M5 8h14v11H5zM9 8V5h6v3M9 8v11M15 8v11" />,
  studio: <path d="M3.5 7h11v10h-11zM14.5 11l6-3.5v9L14.5 13" />,
  coaches: <path d="M4 5h16v10H4zM9 20l3-5 3 5M8 12l2.5-3 2 1.5L16 8" />,
  grass: <path d="M3 20h18M6 20c0-5-1-8-3-10M10 20c0-7 0-11-1-15M14 20c0-6 1-9 3-12M18 20c0-4 1-6 3-7" />,
  focus: (
    <>
      <path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  endurance: <path d="M12 20 4.5 12.5a4.6 4.6 0 0 1 7.5-5 4.6 4.6 0 0 1 7.5 5zM7 12.5h3l1.5-2.5 2 4 1-1.5H17" />,
  aim: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="0.5" />
    </>
  ),
  lock: <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />,
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  pin: <path d="M7 4h10v16.5L12 16l-5 4.5z" />,
  refresh: <path d="M19 12a7 7 0 1 1-2-5M19 4v4.5h-4.5" />,
  swap: <path d="M4 8.5h15l-4-4M20 15.5H5l4 4" />,
  next: <path d="m9 5 7 7-7 7" />,
} satisfies Record<string, ComponentChildren>;

export type IconId = keyof typeof DRAWN;

/** Always next to words that say the same, so screen readers skip it. */
export function Icon({ id, filled }: { id: IconId | StatId; filled?: boolean }) {
  return (
    <svg class={filled ? 'icon filled' : 'icon'} viewBox="0 0 24 24" aria-hidden="true">
      {DRAWN[id]}
    </svg>
  );
}

/** The clout coin: five sides, like the squad. */
export function Coin() {
  return (
    <svg class="coin" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 2 10 7.3-3.8 11.7H5.8L2 9.3z" />
      <path class="cut" d="m12 7 5.3 3.9-2 6.1H8.7l-2-6.1z" />
    </svg>
  );
}
