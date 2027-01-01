import { rankName } from '../content/leagues.ts';
import { ROLES } from '../content/roles.ts';
import { tier } from '../content/tiers.ts';
import {
  advance,
  catchUp,
  newGame,
  opponentSheet,
  playMatch,
  powerToEnter,
  ratingIn,
  readSave,
  run,
  starter,
  writeSave,
  type AwayReport,
  type Command,
  type GameEvent,
  type GameState,
  type LiveMatch,
  type MatchResult,
  type Outcome,
  type TeamSheet,
} from '../engine/index.ts';
import { money, place, power } from '../narration/format.ts';
import type { SaveSlot } from './storage.ts';

/** Shorter absences are just played out; longer ones come back to a report. */
const AWAY_AFTER = 5 * 60;

/** A match with its full round-by-round log, rebuilt from the save. */
export interface Broadcast {
  match: LiveMatch;
  them: TeamSheet;
  result: MatchResult;
}

export interface Finished {
  broadcast: Broadcast;
  won: boolean;
  prize: number;
  fans: number;
  star: string;
}

/**
 * Sits between the engine, which knows nothing about clocks or screens, and the
 * UI, which knows nothing about rules. It owns real time and saving.
 */
export class Client {
  state: GameState;
  /** True until a brand-new player has named their team. */
  fresh: boolean;
  /** True once another tab or device plays this career. Two writers would undo each other's work. */
  taken = false;
  away: AwayReport | null = null;
  finished: Finished | null = null;
  news: string[] = [];

  /** The wall-clock moment that `state.beat` stands for. */
  private at: number;
  private showing: Broadcast | null = null;
  private savedAt = 0;
  private listeners = new Set<() => void>();
  private slot: SaveSlot;

  constructor(slot: SaveSlot, saved: string | null, now: number) {
    this.slot = slot;
    slot.onTaken = () => {
      this.taken = true;
      this.announce();
    };
    if (saved) {
      const { state, savedAt } = readSave(saved);
      this.state = state;
      this.at = Math.min(savedAt, now);
      this.fresh = false;
    } else {
      this.state = newGame(Math.floor(Math.random() * 0xffffffff));
      this.at = now;
      this.fresh = true;
    }
  }

  /** True while saves are not getting through. */
  get unsaved(): boolean {
    return this.slot.failing;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Let real time flow into the game. Loading a save and waking a sleeping tab both end up here. */
  tick(now: number): void {
    if (this.taken) return;
    if (this.fresh) {
      this.at = now;
    } else {
      // A clock set backwards simply pauses the game until it catches up.
      const elapsed = Math.floor((now - this.at) / 1000);
      if (elapsed >= AWAY_AFTER) {
        this.finished = null;
        this.away = catchUp(this.state, elapsed);
        this.at = now;
        this.save(now);
      } else if (elapsed > 0) {
        advance(this.state, elapsed, (event) => this.report(event));
        this.at += elapsed * 1000;
      }
      if (now - this.savedAt > this.slot.every) this.save(now);
    }
    this.announce();
  }

  /** Seconds into the current match, with the fraction the engine does not track. */
  matchSeconds(now: number): number {
    const { match, beat } = this.state;
    if (!match) return 0;
    return beat - match.startedAt + Math.max(0, Math.min(0.999, (now - this.at) / 1000));
  }

  send(command: Command): Outcome {
    const outcome = run(this.state, command);
    if (outcome.ok) this.save(Date.now());
    this.announce();
    return outcome;
  }

  /** The match on air. Rebuilt once per match, then remembered. */
  broadcast(): Broadcast | null {
    const { match } = this.state;
    if (!match) return null;
    if (this.showing?.match.seed !== match.seed) {
      const them = opponentSheet(this.state, match.opponent);
      const result = playMatch({ home: match.us, away: them, map: match.map, seed: match.seed }, true);
      this.showing = { match, them, result };
    }
    return this.showing;
  }

  begin(name: string, tag: string): void {
    this.fresh = false; // First, because a fresh game is never saved.
    this.send({ type: 'rename', name, tag });
  }

  dismissAway(): void {
    this.away = null;
  }

  save(now: number): void {
    if (this.fresh || this.taken) return;
    this.savedAt = now;
    this.slot.save(writeSave(this.state, this.at));
  }

  export(): string {
    return writeSave(this.state, this.at);
  }

  /** Replace this career with a pasted one. Throws SaveError if it is not a save. */
  import(text: string): void {
    const { state, savedAt } = readSave(text.trim());
    this.state = state;
    this.at = Math.min(savedAt, Date.now());
    this.reset(false);
    this.save(Date.now());
  }

  startOver(): void {
    this.state = newGame(Math.floor(Math.random() * 0xffffffff));
    this.reset(true);
  }

  private announce(): void {
    for (const listener of this.listeners) listener();
  }

  private reset(fresh: boolean): void {
    this.fresh = fresh;
    this.away = null;
    this.finished = null;
    this.news = [];
    this.showing = null;
  }

  private report(event: GameEvent): void {
    const { state } = this;
    if (event.type === 'match') {
      const broadcast = this.broadcast();
      const star = state.players.find((p) => p.id === event.star);
      if (!broadcast) return;
      this.finished = {
        broadcast,
        won: event.won,
        prize: event.prize,
        fans: event.fans,
        star: star?.handle ?? 'someone who has since left',
      };
    } else if (event.type === 'season') {
      const finish = 'Finished ' + place(event.place) + ' in ' + rankName(event.rank) + ': ' + money(event.payout) + '.';
      if (event.promotedTo !== null) this.tell(finish + ' Promoted to ' + rankName(event.promotedTo) + '!');
      else if (event.tooWeak) this.tell(finish + ' Going up needs ' + power(powerToEnter(event.rank + 1)) + ' Power.');
      else this.tell(finish);
    } else {
      const { role, tier: t, handle } = event.player;
      const better = ratingIn(event.player, role) > ratingIn(starter(state, role), role);
      if (better) this.tell('Scouts found ' + handle + ', a ' + tier(t).name + ' ' + ROLES[role].name + '.');
    }
  }

  private tell(text: string): void {
    this.news = [text, ...this.news].slice(0, 6);
  }
}
