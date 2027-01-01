import { memo } from 'preact/compat';
import { rarity } from '../content/rarities.ts';
import { ROLES, type RoleId } from '../content/roles.ts';
import { Change, classes } from './bits.tsx';
import { Portrait } from './portrait.tsx';

/** A player as a card: position and Power on top, a face, a name. */
export const PlayerCard = memo(function PlayerCard(props: {
  id: number;
  name: string;
  level: number;
  /** The position on the card. */
  role: RoleId;
  power: number;
  /** When that is not their own position: which one is, and the share of Power lost. */
  away?: RoleId;
  lost?: number;
  chosen?: boolean;
  /** What tapping this card would do to Team Power. */
  change?: number;
  short?: boolean;
  /** What the tutorial does to it. */
  mood?: 'lit' | 'dim';
  /** Nothing to tap right now. */
  off?: boolean;
  tap: (id: number) => void;
}) {
  const { name, level, role, power, away, lost = 0, change, chosen } = props;
  const label = [
    name + ', ' + rarity(level).name + ' ' + ROLES[role].name + ', ' + power + ' Power',
    away && 'out of position, really a ' + ROLES[away].name,
    change !== undefined && 'swapping changes Team Power by ' + change,
  ];
  return (
    <button
      type="button"
      class={classes('card', 'r' + (level + 1), chosen && 'chosen', change !== undefined && 'target', props.mood)}
      disabled={props.off}
      aria-pressed={Boolean(chosen)}
      aria-label={label.filter(Boolean).join(', ')}
      onClick={() => props.tap(props.id)}
    >
      <span class="top">
        <span>{props.short ? ROLES[role].short : ROLES[role].name}</span>
        <b>{power}</b>
      </span>
      <Portrait name={name} />
      {away && (
        <span class="away">
          {ROLES[away].short} −{Math.round(lost * 100)}%
        </span>
      )}
      {change !== undefined && <Change n={change} />}
      <span class="name">{name}</span>
    </button>
  );
});
