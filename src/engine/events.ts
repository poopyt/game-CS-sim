import type { Player } from './state.ts';

/** Things that happened, for feeds and summaries. The engine never reads these back. */
export type GameEvent =
  | {
      type: 'match';
      won: boolean;
      score: [number, number];
      opponent: number;
      prize: number;
      fans: number;
      /** Player id of our best performer. */
      star: number;
    }
  | {
      type: 'season';
      rank: number;
      place: number;
      payout: number;
      promotedTo: number | null;
      /** Finished high enough to go up, but without the power the next league asks for. */
      tooWeak: boolean;
    }
  | { type: 'scouted'; player: Player };

export type Emit = (event: GameEvent) => void;
