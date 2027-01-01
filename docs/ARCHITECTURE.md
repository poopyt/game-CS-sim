# Architecture

## Layers

```
ui           Preact pages. Shows the state and sends commands.
  narration  Words and number formats. Turns a match log into commentary.
    engine   The rules. Same input, same output, every time.
      content, balance   Leagues, roles, maps, tiers, names; global numbers.

tools        The simulated players. They sit beside the UI and use the same engine.
```

A layer only knows about the ones below it. (One type goes the other way: the name generator in `content` is handed the engine's dice.)

Everything under the UI compiles without browser or Node types (`tsconfig.engine.json`), so reaching for `document` or `process` there is a compile error. A test also looks for clocks and unseeded dice. That is what makes it possible to swap text for graphics later, or run a month of play in a few seconds.

## Four promises

1. **Time only passes in `advance(state, seconds)`.** Calling it once for a day or 86,400 times for a second gives the same save. Being away is therefore the same as leaving the game open, and there are no separate offline rules to balance.
2. **The UI never changes the state.** It sends a `Command` through `run()` and gets back either `ok` or the reason it was refused.
3. **What can be worked out is not saved.** Prices, income, Power and opponents come from `selectors.ts` and `league.ts`. Rebalancing never touches a save, and a save stays around 5 KB for life.
4. **Luck comes from seeds.** Scouting and the league each have their own dice, so a new roll in one never changes the other.

## A match

`startMatch()` settles the whole match at kick-off and saves the score, the stat lines and the seed. The screen rebuilds the full round-by-round log from that seed and reveals a round every three seconds. So closing the game half-way through cannot change a result.

Strengths are compared as logarithms. Only the ratio between two teams matters, and a match behaves the same at 100 Power and at 30 million.

## Where new things go

| To add | Change |
| --- | --- |
| A facility | One row in `content/facilities.ts`. The price, the effect, the save and the HQ page follow. |
| A league, map or talent tier | One row in its file in `content`. A seventh tier also needs a colour in `ui/style.css`. |
| A bonus from any new source | `bonuses()` in `engine/selectors.ts`. Every price, income and Power figure picks it up. |
| Something the player can do | A case in `Command` and `run()` in `engine/commands.ts`, and a button that sends it. |
| A system that runs on its own clock | A file in `engine`, its state in `state.ts`, and its next due time in `advance()`. |
| A new kind of news | `GameEvent` in `engine/events.ts`, and its wording in `ui/client.ts`. Events are for feeds; the engine never reads them back. |
| A change to the match rules | `engine/match.ts`. Bump `SIM_VERSION`, so a match saved half-way is replayed instead of misreported. The tests say if `MATCH_SHARPNESS` or the role weights need fitting again. |
| A change to the save | Bump `SAVE_VERSION` in `engine/save.ts` and add the step to `MIGRATIONS`. |

After anything that touches strength, income, prices or time, run `npm run balance` and read [SCALING.md](SCALING.md).

## Saving

`ui/client.ts` owns real time and saving. It writes after every command and on a timer, through a `SaveSlot` (`ui/storage.ts`):

- **On claude.ai** (`ui/claude-slot.ts`): the page's own database, in a document only that account uses. Bursts become one write, failures are retried, and the header says "Not saving!" when two in a row are missed.
- **Anywhere else:** the browser's local storage.

Two open copies of one career would undo each other's work, so whoever opened it last is the one playing, and the older copy stands down. On claude.ai a device also looks before it writes, so a phone that slept cannot overwrite what the laptop did since.

A save that cannot be read is never replaced. The game stops and says so.

## Tests

| Folder | Protects |
| --- | --- |
| `tests/engine` | The promises above, fair matches, spending, the roster, eras, saves |
| `tests/pacing` | The shape of a month, one simulated player per file so they run side by side |
| `tests/ui` | Saving: two tabs, two devices, a store that fails or never answers |
| `tests/content.test.ts` | Content tables, invented names, number formats, no clocks or loose dice |

## The build

Vite packs everything, font included, into one HTML file. It runs from any web host, from disk, and as the private claude.ai page. `CLAUDE.md` says how to update that page.
