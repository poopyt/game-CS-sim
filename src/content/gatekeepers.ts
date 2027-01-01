import type { StyleId } from './styles.ts';

/**
 * One team guards the way into every league after the first. They are the same
 * in every era, with an extreme version of their style, so what you learn about
 * them stays useful.
 */
export interface GatekeeperDef {
  name: string;
  tag: string;
  style: StyleId;
  says: string;
}

/** In ladder order: the first one stands in front of the second league. */
export const GATEKEEPERS = [
  { name: 'The Landlords', tag: 'RENT', style: 'gunslingers', says: 'It is their router, so it is their rules.' },
  { name: 'Night Bus', tag: 'N8', style: 'rushers', says: 'Always in a hurry. Never on time.' },
  { name: 'Lost Property', tag: 'LOST', style: 'closers', says: 'They turn up. Eventually.' },
  { name: 'Second Opinion', tag: 'SOP', style: 'planners', says: 'Nothing happens before the meeting.' },
  { name: 'Toll Booth', tag: 'TOLL', style: 'gunslingers', says: 'Nobody gets past for free.' },
  { name: 'The Understudies', tag: 'UND', style: 'rushers', says: 'Waiting for this all their lives, and it shows.' },
  { name: 'Cold Supper', tag: 'COLD', style: 'closers', says: 'They will still be here when you are tired.' },
  { name: 'Grand Archive', tag: 'ARCH', style: 'planners', says: 'They have a folder about you.' },
  { name: 'Old Growth', tag: 'OLD', style: 'allrounders', says: 'They were here before the league was.' },
] as const satisfies readonly GatekeeperDef[];
