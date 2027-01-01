/** Things that happened, for feeds and summaries. The engine never reads these back. */
export type GameEvent =
  | {
      type: 'match';
      won: boolean;
      score: [number, number];
      /** They had clearly more Power, and we won anyway. */
      upset: boolean;
      playoff: boolean;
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
      /**
       * What the finish led to. 'tooWeak' is a top place without the Power to go
       * up; 'wait' is one while the gatekeeper is not up for a rematch yet.
       */
      then: 'stay' | 'promoted' | 'playoff' | 'tooWeak' | 'wait';
      /** The rank a top finish leads to, straight away or after a play-off. */
      target: number | null;
    }
  | { type: 'playoff'; won: boolean; target: number }
  | { type: 'promoted'; from: number; to: number }
  | { type: 'report'; players: number }
  | { type: 'scouts'; level: number };

export type Emit = (event: GameEvent) => void;
