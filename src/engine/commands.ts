import { BALANCE } from '../balance/config.ts';
import type { FacilityId } from '../content/facilities.ts';
import { ROLE_IDS, type RoleId } from '../content/roles.ts';
import { buySteps } from './curves.ts';
import { emptyTable } from './league.ts';
import {
  bench,
  beatsPerFind,
  canStartEra,
  facilityLevel,
  facilityPrice,
  facilityUnlocked,
  signingFee,
  trainingPrice,
} from './selectors.ts';
import type { GameState } from './state.ts';

/** Everything a player can do. The UI sends these; it never edits the state itself. */
export type Command =
  | { type: 'train'; role: RoleId; levels: number }
  /** Spend everything on training, always topping up the least-trained role. */
  | { type: 'trainEvenly' }
  | { type: 'build'; facility: FacilityId; levels: number }
  /** Sign the shortlisted player for a role and start them straight away. */
  | { type: 'sign'; role: RoleId }
  | { type: 'dismiss'; role: RoleId }
  | { type: 'assign'; role: RoleId; playerId: number }
  | { type: 'release'; playerId: number }
  | { type: 'rename'; name: string; tag: string }
  | { type: 'newEra' };

export type Outcome = { ok: true } | { ok: false; reason: string };

const OK: Outcome = { ok: true };
const no = (reason: string): Outcome => ({ ok: false, reason });

export function run(state: GameState, command: Command): Outcome {
  switch (command.type) {
    case 'train': {
      const level = state.training[command.role];
      const buy = buySteps(trainingPrice, level, command.levels, state.cash);
      if (buy.levels === 0) return no('Not enough cash.');
      state.cash -= buy.cost;
      state.training[command.role] = level + buy.levels;
      return OK;
    }

    case 'trainEvenly': {
      let bought = 0;
      for (;;) {
        const role = ROLE_IDS.reduce((a, b) => (state.training[b] < state.training[a] ? b : a));
        const price = trainingPrice(state.training[role]);
        if (price > state.cash) break;
        state.cash -= price;
        state.training[role]++;
        bought++;
      }
      return bought > 0 ? OK : no('Not enough cash.');
    }

    case 'build': {
      const { facility } = command;
      if (!facilityUnlocked(state, facility)) return no('Climb the ladder to unlock this.');
      const level = facilityLevel(state, facility);
      const buy = buySteps((owned) => facilityPrice(facility, owned), level, command.levels, state.cash);
      if (buy.levels === 0) return no('Not enough cash.');
      state.cash -= buy.cost;
      state.facilities[facility] = level + buy.levels;
      return OK;
    }

    case 'sign': {
      const player = state.scouting.shortlist[command.role];
      if (!player) return no('Nobody on the shortlist for that role.');
      if (state.players.length >= BALANCE.scouting.rosterMax) return no('Roster is full. Release someone first.');
      const fee = signingFee(state, player);
      if (fee > state.cash) return no('Not enough cash.');
      state.cash -= fee;
      state.players.push(player);
      state.lineup[command.role] = player.id;
      delete state.scouting.shortlist[command.role];
      state.career.signings++;
      return OK;
    }

    case 'dismiss':
      delete state.scouting.shortlist[command.role];
      return OK;

    case 'assign': {
      const { role, playerId } = command;
      if (!state.players.some((p) => p.id === playerId)) return no('That player is not on the roster.');
      const from = ROLE_IDS.find((r) => state.lineup[r] === playerId);
      // Already starting elsewhere: the two swap roles.
      if (from) state.lineup[from] = state.lineup[role];
      state.lineup[role] = playerId;
      return OK;
    }

    case 'release': {
      if (!bench(state).some((p) => p.id === command.playerId)) return no('Only benched players can be released.');
      state.players = state.players.filter((p) => p.id !== command.playerId);
      return OK;
    }

    case 'rename': {
      const name = command.name.trim().slice(0, 24);
      const tag = command.tag.trim().toUpperCase().slice(0, 4);
      if (!name || !tag) return no('A team needs a name and a tag.');
      state.org = { name, tag };
      return OK;
    }

    case 'newEra': {
      if (!canStartEra(state)) return no('Set a new ladder record first.');
      state.legacy = state.era.bestRank;
      resetForEra(state);
      return OK;
    }
  }
}

/** Back to the bottom of the ladder. Players, their experience and legacy stay. */
function resetForEra(state: GameState): void {
  state.cash = BALANCE.start.cash;
  state.fans = 0;
  for (const role of ROLE_IDS) state.training[role] = 1;
  state.facilities = {};
  state.league = { rank: 0, season: 0, played: 0, table: emptyTable(0) };
  state.match = null;
  state.nextMatchAt = state.beat + BALANCE.time.breakBeats;
  state.era = { number: state.era.number + 1, startedAt: state.beat, bestRank: 0 };
  state.scouting = { nextFindAt: state.beat + beatsPerFind(state), shortlist: {} };
}
