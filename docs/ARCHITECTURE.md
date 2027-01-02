# Architecture

## Layers

```
ui           Preact pages. Shows the state and sends commands.
  narration  Words and number formats. Turns a match log into commentary, and into a scene on a map.
    engine   The rules. Same input, same output, every time.
      content, balance   Stats, positions, rarities, styles, maps, missions, names; global numbers.

tools        The simulated players. They sit beside the UI and use the same engine.
```

A layer only knows about the ones below it. (One type goes the other way: the name generator in `content` is handed the engine's dice.)

Everything under the UI compiles without browser or Node types (`tsconfig.engine.json`), so reaching for `document` or `process` there is a compile error. A test also looks for clocks and unseeded dice. That is what makes it possible to draw the match that is being told, or run a month of play in a few seconds.

## Five promises

1. **Time only passes in `advance(state, seconds)`.** Calling it once for a day or 86,400 times for a second gives the same save.
2. **Away is the same game with half the money.** `catchUp()` runs the same `advance()` and passes it one number, the pay. There are no separate offline rules to balance. Matches go at the normal speed meanwhile.
3. **The UI never changes the state.** It sends a `Command` through `run()` and gets back either `ok` or the reason it was refused.
4. **What can be worked out is not saved.** Prices, income, Power, odds and opponents come from `selectors.ts`, `staff.ts` and `league.ts`. Rebalancing never touches a save, and a save stays under 14 KB for life.
5. **Luck comes from seeds.** Scouting, the league and a player's form each have their own dice, so a new roll in one never changes the others.

## The engine, file by file

| File | What it decides |
| --- | --- |
| `advance.ts` | The clock. Jumps to whatever is due next: match, season, report, scouts |
| `match.ts` | One match, duel by duel, from two team sheets and a seed |
| `odds.ts` | The chance to win, from the stats that will be checked. The same weights as the match, without playing it |
| `staff.ts` | Judgement: the best five, the best plan, form, match-ups |
| `league.ts`, `season.ts` | Opponents and gatekeepers; fixtures, prizes, promotion, play-offs |
| `speed.ts` | How long rounds and breaks take, and moving a match that is on to another speed |
| `scouting.ts`, `players.ts` | Reports, scouting levels, and rolling a player |
| `goals.ts` | Missions, checkpoints, daily login |
| `tutorial.ts` | What each step allows, what it needs to be possible, and what its deed has changed |
| `selectors.ts` | Everything the screen asks about the state |
| `commands.ts` | Everything a player can do, new eras included |
| `save.ts`, `migrate.ts` | Reading and writing careers, old ones too |

## A match

`startMatch()` settles the whole match at kick-off and saves the score, the stat lines and the seed. The screen rebuilds the full round-by-round log from that seed and reveals a round every 4, 8 or 16 seconds, whichever speed is set. So closing the game half-way through cannot change a result.

Every duel in the log says which stat it checked and who won it. The commentary, the tally under it and the missions all read that.

Only differences between two teams matter, so a match behaves the same at 200 Team Power and at 800.

## The picture of a match

The log says who shot whom, in which order, and how a round ended. It knows nothing about places. Those are made up afterwards, so that it could have happened like that:

1. `content/floors.ts` has a floor plan for every map: walls, low things, decoration, where both sides start, and where the callouts are.
2. `narration/ground.ts` works out from it where somebody can stand, what they can see, and the shortest way around things.
3. `narration/staging.ts` acts a round out on it. `stage()` gives back a scene: ten people with their walks, every shot, the charge and the clock. Nobody walks through a wall or faster than people can, and whoever shoots somebody has a clear line. Every time in it is a share of the round, so it fits every speed.
4. `ui/arena.tsx` draws the moment that is on, over and over. `ui/scenery.ts` paints the map, once per match. `ui/action.ts` draws the people and what they do to each other.

The commentary takes its places and times from the same scene, so the words come when the picture shows it.

The staging has its own dice, seeded by the match, and only ever reads the log. So a round looks the same every time, and nothing in there can change a result or has to be saved. Working a round out takes a few milliseconds, and it is only done for rounds that somebody watches.

## Where new things go

| To add | Change |
| --- | --- |
| A club upgrade | One row in `content/facilities.ts`, and an icon with the same id in `ui/icons.tsx`. It has to be felt the second it is bought, and a test checks that it is. |
| A player upgrade | One row in `content/habits.ts`, and an icon with the same id in `ui/icons.tsx`. Together they have to add the same to every stat, and a test checks that and what a finished player is worth. |
| A mission | One row in `content/missions.ts`. If it counts something new: an entry in `METRICS`, its case in `goals.ts`, and a number in `career`, which changes the save. |
| A page in the playbook | One row in `content/pages.ts`, and `knows(state, 'id')` where it makes a difference. |
| A style of opponent | One row in `content/styles.ts`. Its points have to add up to 0. Careers that exist need a standing order for it, which changes the save. |
| A league | One row in `content/leagues.ts`, and a gatekeeper in front of it. |
| A map | One row in `content/maps.ts`, and its floor plan in `content/floors.ts`. `tests/staging.test.ts` says whether everybody gets around on it. |
| Something to build maps from | One row in `PIECES` in `content/floors.ts`, and how it is painted in `ui/scenery.ts`. |
| A rarity | One row in `content/rarities.ts`, a column in `content/scouts.ts`, and a colour in `ui/style.css`. |
| Something the player can do | A case in `Command` and `run()` in `engine/commands.ts`, and a button that sends it. |
| A step of the tutorial | One row in `content/tutorial.ts`: its text, what it opens and what it waits for. If it waits for something new or shows numbers, a case in `engine/tutorial.ts`. The part of the page it is about gets `part()` or `turn()` from `ui/guide.tsx`. |
| A system that runs on its own clock | A file in `engine`, its state in `state.ts`, and its next due time in `advance()`. |
| A new kind of news | `GameEvent` in `engine/events.ts`, and its wording in `ui/client.ts`. Events are for feeds; the engine never reads them back. |
| A change to the match rules | `engine/match.ts`, and the same in `odds.ts`. A test compares the two. Bump `SIM_VERSION`, so a match saved half-way is replayed instead of misreported. The same goes for how strong opponents are, such as `ladder.step`, and for how long a round takes. |
| A change to the save | Bump `SAVE_VERSION` in `engine/save.ts` and add the step to `MIGRATIONS` in `migrate.ts`, with an old save in `tests/fixtures`. |

After anything that touches strength, income, prices or time, run `npm run balance` and read [SCALING.md](SCALING.md).

## The screen

One page at a time under a match bar and a header, with the tabs at the bottom. From 1,000 pixels wide, the match moves to a column of its own.

- `app.tsx` is the frame, `cover.tsx` the screens that replace it: welcome, the end of the tutorial, back from away, playing elsewhere, a save that will not open.
- `pages/` has one file per tab. Each also says when its tab gets a dot.
- `live.tsx` and `plans.tsx` are the match and the game plans, used by several pages. `on-air.ts` says which match is on and how far it has got, for the words and for the picture.
- `guide.tsx` is the tutorial on screen: the card that says what to do next, and what the pages ask to find out whether a part is lit, dark or not there yet. In a career without a tutorial it leaves no trace.
- `client.ts` owns real time, saving, and the news. It also remembers whatever takes some thinking, until a command or an event changes something.
- Portraits are drawn from a hash of the player's name, so nothing about them is saved.
- The picture of the match is a canvas, and everything else is HTML and SVG. It rests when it is out of sight and when nothing moves in it. For people who asked their device for less motion, it does without flashes and shaking.
- Every drawing has a width in `style.css`. Safari makes one without as wide as the whole page, and Chrome does not show it.
- In `style.css`, yellow is for what is ours and what can be pressed. Colours other than that belong to rarity. Striped tape only goes around building sites.

## Saving

`ui/client.ts` writes after every command and on a timer, through a `SaveSlot` (`ui/storage.ts`):

- **On claude.ai** (`ui/claude-slot.ts`): the page's own database, in a document only that account can read. Bursts become one write, failures are retried, and the header says "Not saving" when two in a row are missed.
- **For everybody else:** the browser's local storage. That includes friends the page is shared with, because its database turns their saves down. `findSave()` finds out with a small write next to the career. If their account may save later on, the career moves in with it.

How long a browser holds on to a career differs, and `keeps()` in `ui/storage.ts` knows: Apple's can delete one that nobody has opened for a week, unless the game sits on the Home Screen or in the Dock. The welcome screen and the Settings page say so where it matters. The website shares its storage with every other site on `poopyt.github.io`, so use only keys that start with `eco-round/`, and never clear the rest.

Two open copies of one career would undo each other's work, so whoever opened it last is the one playing, and the older copy stands down. On claude.ai a device also looks before it writes, so a phone that slept cannot overwrite what the laptop did since.

A save that cannot be read is never replaced. The game stops and says so.

## Tests

| Folder | Protects |
| --- | --- |
| `tests/engine` | The promises above, fair matches, odds that hold, squads, scouting, play-offs, goals, eras, saves from every version, the same money at every speed, and tutorials that nobody can get stuck in |
| `tests/pacing` | The shape of a month, one simulated player per file so they run side by side |
| `tests/ui` | Every page drawn for eight different careers; every map and any moment of a round drawn without a wrong number; commentary that keeps pace with the picture; saving with two tabs, two devices, a store that fails or never answers; what the website tells each browser, and that its files are there; the Settings page and the whole tutorial, pressed like a player would (`paper.ts` is just enough of a page for that) |
| `tests/content.test.ts` | Content tables, invented names, number formats, no clocks or loose dice |
| `tests/staging.test.ts` | Floor plans with no dead corners; rounds that follow the log, in which nobody walks through a wall, runs too fast or shoots through one; the same scene every time |

## The build

Vite packs everything, fonts included, into one HTML file. It runs from any web host, from disk, and as the private claude.ai page.

`public/` holds what only the website has: icons and a manifest for the Home Screen, and the picture a chat shows next to the link. The game runs without them.

`.github/workflows/website.yml` tests every pull request, and puts whatever reaches `main` on the website. `CLAUDE.md` says how to update the claude.ai page.
