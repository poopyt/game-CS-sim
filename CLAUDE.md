# Eco Round

A text-first idle esports manager, made for its owner and their friends. `docs/PLAN.md` says what comes next, `docs/ARCHITECTURE.md` where things go, `docs/SCALING.md` how the numbers work.

## Commands

- `npm run check`: types and all tests, about half a minute. Run it before every commit.
- `npm run balance`: a month of simulated play, about 20 seconds. Run it after any change to strength, income, prices or time.
- `npm run dev`, `npm run build`

## Rules

- This is an original game. Names, teams, maps and text are invented here, never copied from another game or from real players and teams.
- Nothing is for sale, and clout can only be earned. The design rules are in `docs/PLAN.md` under "Nothing to pay for".
- The look is black, grey and yellow. Other colours belong to rarity. `docs/ARCHITECTURE.md`, "The screen", has the rest.
- `src/engine`, `src/content`, `src/balance` and `src/narration` stay pure: no DOM, no clock, no `Math.random`.
- Time passes only in `advance()`, and any way of slicing it gives the same save.
- The UI reads `selectors.ts` and changes things only by sending a `Command`.
- Global numbers live in `src/balance/config.ts`. An item's own numbers sit with the item in `src/content`.
- Real careers exist. If the shape of the save changes, bump `SAVE_VERSION` and add a migration. If the match rules or the strength of opponents change, bump `SIM_VERSION`.
- The climb is tuned to about a month. A new bonus is cancelled out as described in `docs/SCALING.md`, "Room for new systems".
- Node runs the TypeScript directly: imports end in `.ts`, and no enums or parameter properties.

## The website

https://poopyt.github.io/game-CS-sim/

`.github/workflows/website.yml` tests, builds and deploys whatever reaches `main`. Nothing is uploaded by hand.

- The repository is public. Personal details, real careers and keys stay out of it, commit messages included.
- Careers live in each player's browser, in storage shared with the owner's other sites on `poopyt.github.io`. Keep to the `eco-round/` keys, never rename them, and never call `localStorage.clear()`.

## The private claude.ai page

https://claude.ai/artifact/1YoHqBLjgXvPTNStXoHkfz (slug `0470958e-be7d-486e-96d0-57fa2e55c041`; its owner decides who else can open it)

To update it: `npm run build`, then publish `dist/index.html` as `index.html` to that same slug, never to a new one, because careers are stored with the page. Its declared capabilities are `db`, `user` and `ui` (`claims: all`); without `db` the owner's career is not found. Friends it is shared with cannot write to `db`, so their careers go to their browser (`findSave()` in `src/ui/claude-slot.ts`). The website's other files do not belong there.
