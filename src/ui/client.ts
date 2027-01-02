import { BALANCE } from '../balance/config.ts';
import { leagueAt, rankName } from '../content/leagues.ts';
import { PAGES } from '../content/pages.ts';
import type { PlanId } from '../content/plans.ts';
import { ROLES } from '../content/roles.ts';
import { STYLES, type StyleDef } from '../content/styles.ts';
import {
  advance,
  bestFive,
  catchUp,
  chanceAtKickOff,
  gatekeeper,
  gatekeeperDef,
  groupSize,
  leagueIndex,
  matchInput,
  matchUps,
  newGame,
  opponent,
  playerById,
  playMatch,
  prepare,
  powerToEnter,
  readSave,
  run,
  rivalIn,
  squadPower,
  writeSave,
  type AwayReport,
  type Command,
  type Fixture,
  type GameEvent,
  type GameState,
  type Lineup,
  type LiveMatch,
  type MatchResult,
  type Outcome,
  type Rival,
} from '../engine/index.ts';
import { checkName } from '../narration/commentary.ts';
import { money, place, span } from '../narration/format.ts';
import type { SaveSlot } from './storage.ts';

/** Shorter absences are just played out; longer ones come back to a report. */
const AWAY_AFTER = 5 * 60;
/** How long a message stays up, in milliseconds. Bad news takes longer to read. */
const TOAST = { good: 4_000, bad: 6_000 };

/** A match with its full round-by-round log, rebuilt from the save. */
export interface Broadcast {
  match: LiveMatch;
  rival: Rival;
  result: MatchResult;
  /** Our chance of winning, as we saw it at kick-off. */
  chance: number;
}

export interface Finished {
  broadcast: Broadcast;
  won: boolean;
  prize: number;
  fans: number;
  star: string;
}

/** News in passing. */
export interface Toast {
  text: string;
  tone: 'good' | 'bad';
  until: number;
}

/** News worth stopping for. Stays on the Home page until it is dismissed or something bigger happens. */
export interface Headline {
  title: string;
  text: string;
  tone: 'good' | 'bad';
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
  toast: Toast | null = null;
  headline: Headline | null = null;
  /** What somebody has just chipped in, so that the next step of the tutorial can be paid for. */
  gift = 0;

  /** The wall-clock moment that `state.beat` stands for. */
  private at: number;
  private showing: Broadcast | null = null;
  private savedAt = 0;
  private listeners = new Set<() => void>();
  private slot: SaveSlot;
  /** Goes up whenever something other than time and money has changed. */
  private revision = 0;
  /** What was worked out since then. */
  private thoughts = new Map<string, unknown>();
  private thoughtAt = -1;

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

  /** True when the career lives in this browser and nowhere else. */
  get local(): boolean {
    return this.slot.local;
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
        this.headline = null;
        this.away = catchUp(this.state, elapsed);
        this.revision++;
        this.at = now;
        this.save(now);
      } else if (elapsed > 0) {
        advance(this.state, elapsed, (event) => this.report(event, now));
        this.at += elapsed * 1000;
      }
      if (now - this.savedAt > this.slot.every) this.save(now);
    }
    if (this.toast && now >= this.toast.until) this.toast = null;
    this.announce();
  }

  /**
   * Seconds into the current match, with the fraction the engine does not
   * track. The next tick is always a little late, and the picture of the match
   * should not stand still until it comes.
   */
  matchSeconds(now: number): number {
    const { match, beat } = this.state;
    if (!match) return 0;
    return beat - match.startedAt + Math.max(0, Math.min(1.5, (now - this.at) / 1000));
  }

  send(command: Command): Outcome {
    const { cash } = this.state;
    const outcome = run(this.state, command);
    if (outcome.ok) {
      this.revision++;
      this.save(Date.now());
      if (command.type === 'tutorial') this.gift = this.state.cash - cash;
      const news = this.newsOf(command);
      if (news) this.tell(news, 'good', Date.now());
    } else {
      this.tell(outcome.reason, 'bad', Date.now());
    }
    this.announce();
    return outcome;
  }

  /** What to say about a command that worked, where the page alone does not show it. */
  private newsOf(command: Command): string | null {
    const { state } = this;
    if (state.tutorial) return null; // Its card says what happened and what comes next.
    if (command.type === 'sign') {
      const { handle } = playerById(state, command.playerId);
      const { gain } = this.bestFive();
      return handle + (gain > 0 ? ' signed. Your best five just got ' + gain + ' Power better.' : ' signed. They start on the bench.');
    }
    if (command.type === 'teach') return playerById(state, command.playerId).handle + ' can play ' + ROLES[command.role].name + ' now.';
    if (command.type === 'learn') return PAGES[command.page].name + ' learned.';
    return null;
  }

  /** The match on air. Rebuilt once per match, then remembered: after the season it cannot be worked out any more. */
  broadcast(): Broadcast | null {
    const { state } = this;
    const { match } = state;
    if (!match) return null;
    if (this.showing?.match.seed !== match.seed) {
      const rival = rivalIn(state, match);
      const result = playMatch(matchInput(state, match), true);
      this.showing = { match, rival, result, chance: chanceAtKickOff(state, match, rival) };
    }
    return this.showing;
  }

  // A few things take some thinking, so they are only worked out again when something has changed.

  /** What our game plans are worth against this group, in points of Team Power. */
  matchUps(): number {
    return this.think('matchUps', matchUps);
  }

  /** The other teams in our group, in table order. */
  group(): Rival[] {
    return this.think('group', (state) => Array.from({ length: groupSize(state.league.rank) - 1 }, (_, i) => opponent(state, i)));
  }

  /** The strongest line-up, and how much Team Power it would add to the one we have. */
  bestFive(): { lineup: Lineup; gain: number } {
    return this.think('bestFive', (state) => {
      const lineup = bestFive(state);
      return { lineup, gain: squadPower(state, lineup) - squadPower(state) };
    });
  }

  /** What would happen in a match if it kicked off now. */
  prepared(fixture: Fixture): { lineup: Lineup; plan: PlanId } {
    return this.think('prepared ' + fixture.seed, (state) => prepare(state, fixture));
  }

  private think<T>(about: string, work: (state: GameState) => T): T {
    if (this.thoughtAt !== this.revision) {
      this.thoughts.clear();
      this.thoughtAt = this.revision;
    }
    if (!this.thoughts.has(about)) this.thoughts.set(about, work(this.state));
    return this.thoughts.get(about) as T;
  }

  begin(name: string, tag: string): void {
    this.fresh = false; // First, because a fresh game is never saved.
    this.send({ type: 'rename', name, tag });
    this.send({ type: 'tutorial', go: 'start' });
  }

  dismissAway(): void {
    this.away = null;
    this.announce();
  }

  dismissHeadline(): void {
    this.headline = null;
    this.announce();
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
    this.announce();
  }

  startOver(): void {
    this.state = newGame(Math.floor(Math.random() * 0xffffffff));
    this.reset(true);
    this.announce();
  }

  private announce(): void {
    for (const listener of this.listeners) listener();
  }

  private reset(fresh: boolean): void {
    this.fresh = fresh;
    this.away = null;
    this.finished = null;
    this.toast = null;
    this.headline = null;
    this.showing = null;
    this.revision++;
  }

  private tell(text: string, tone: Toast['tone'], now: number): void {
    this.toast = { text, tone, until: now + TOAST[tone] };
  }

  private report(event: GameEvent, now: number): void {
    const { state } = this;
    this.revision++;
    switch (event.type) {
      case 'match': {
        const broadcast = this.broadcast()!;
        const star = state.players.find((p) => p.id === event.star)?.handle ?? 'someone who has since left';
        this.finished = { broadcast, won: event.won, prize: event.prize, fans: event.fans, star };
        return;
      }
      case 'season': {
        const finish = 'Finished ' + place(event.place) + ' in ' + rankName(event.rank) + ': ' + money(event.payout) + '.';
        const gate = event.target !== null ? gatekeeperDef(event.target) : null;
        // What it takes to go up can wait until the League page is open.
        if (event.then === 'tooWeak' && !state.tutorial) {
          this.tell(finish + ' Going up takes ' + powerToEnter(event.rank + 1) + ' Power, match-ups included.', 'bad', now);
        } else if (event.then === 'wait') {
          this.tell(finish + ' ' + gate!.name + ' will play us again in ' + span(state.league.rematchAt - state.beat + 59) + '.', 'bad', now);
        } else if (event.then === 'playoff') {
          const style: StyleDef = STYLES[gatekeeper(state, event.target!).style];
          this.headline = {
            title: 'Play-off for the ' + leagueAt(event.target!).name,
            text:
              'Best of three against ' + gate!.name + '. ' + style.name + (style.soft ? ', soft in ' + checkName(style.soft) : '') + '. ' + gate!.says,
            tone: 'good',
          };
        } else {
          this.tell(finish, event.then === 'promoted' || event.place < 2 ? 'good' : 'bad', now);
        }
        return;
      }
      case 'playoff': {
        if (event.won) return; // The promotion that follows says it all.
        this.headline = {
          title: 'Lost the play-off',
          text:
            gatekeeperDef(event.target).name + ' will take ' + span(state.league.rematchAt - state.beat) + ' to agree to a rematch. Time to find a better plan.',
          tone: 'bad',
        };
        return;
      }
      case 'promoted': {
        if (leagueIndex(event.to) === leagueIndex(event.from)) {
          this.tell('Promoted to ' + rankName(event.to) + '!', 'good', now);
          return;
        }
        const { blurb } = leagueAt(event.to);
        const { unlockRank } = BALANCE.habits;
        const opened = event.from < unlockRank && event.to >= unlockRank && state.career.bestRank === event.to;
        const news = opened ? ' Player upgrades are open: see the Squad page.' : '';
        this.headline = { title: 'Welcome to the ' + leagueAt(event.to).name, text: blurb + news, tone: 'good' };
        return;
      }
      case 'scouts':
        this.tell('Scouting level ' + event.level + ' is ready.', 'good', now);
        return;
      case 'report':
        return;
    }
  }
}

/** Number of the day on the player's own calendar. */
export function dayOf(now: number): number {
  return Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / 86_400_000);
}
