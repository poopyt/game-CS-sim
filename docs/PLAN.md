# Plan

## The game

You run a five-player squad for a made-up shooter called Breachline. They play a league match about every 70 seconds, around the clock, whether you are watching or not. You spend the winnings on training, staff and better players, climb 30 divisions from Back-Room LAN III to World League I, and start over stronger each time a sequel ships.

It is told in text, like an old teletext page: the score, the round strip, the kill feed.

It is the same kind of game as the shooter managers on the app stores, with its own names, teams, maps and numbers. The store page of the one that inspired it could not be opened while planning, so nothing here has been compared with it. Anything you miss from it belongs under [Next](#next-in-this-order).

## Nothing to pay for

These are design rules. A feature that breaks one gets changed.

1. One currency, and no way to buy it.
2. No ads, no energy, no timers to skip.
3. No packs. Scouts keep the best player they find for each role, and show you who it is and what they cost.
4. Time away counts: in full for a day, then at a quarter speed, for up to two weeks. No daily streaks, no offers that run out, no relegation.
5. Effort is never thrown away. Training belongs to the role, so a better player steps straight into it.
6. Living in the app is not a shortcut. Simulated players who open it 21, 6 and 3 times a day reach the top in about 26, 30 and 35 days.

## What works now

| Part | What is there |
| --- | --- |
| Matches | Every round simulated: money, sides, plants, trades, clutches, overtime. Live text commentary. |
| League | 30 named divisions, then an endless ladder. New opponents each season, toughest match last. |
| Squad | Five roles, training, experience, a bench, players out of position. |
| Scouts | Six tiers of talent that open up as you climb. |
| HQ | Six facilities. |
| Eras | From the National League up, start over for a permanent bonus. |
| Time away | Played out exactly as if the game had been open, with a report when you return. |
| Saving | With your claude.ai account on the hosted page, in the browser elsewhere. Copy and paste moves a career between them. |

The climb works from the first minute to the top division. What is thin is choice: nearly every decision so far is "what do I buy first?". The next features add choices that are not about price.

## Next, in this order

Each one can be played as soon as it lands.

### 1. Traits and chemistry

Two Semi-Pros differ only in numbers today. Give every player a trait, and let players who start together build a bond over their matches.

- *Ice Cold* is better when outnumbered. *Student* gains experience twice as fast. *Crowd Favourite* brings in fans.
- **The choice:** is the stronger signing worth breaking up a pair with 500 matches together?
- **Where it goes:** `content/traits.ts`; traits and bonds in the save; club-wide effects through `bonuses()`, in-match effects in `match.ts`.

### 2. Cups

A knockout for eight teams, best of three, entered when you like. Up to three entries wait for you, so sleeping costs nothing. Trophies go in a cabinet.

- **The choice:** enter now, or train first?
- **Where it goes:** `engine/cup.ts`, one more due time in `advance()`, a Cup section on the League page.

### 3. Sponsor offers

Three offers on the desk, one active at a time, none of them running out: win 12 of the next 20, start two Ladder Kids, win on Dry Dock.

- **The choice:** safe money, or the bigger target?
- **Where it goes:** `content/sponsors.ts`, `engine/sponsors.ts`, with progress counted in `finishMatch()`.

### 4. Era perks

Pick one of three each time a new era starts: begin in the Open Ladder, keep ten levels of training, 36 hours away at full speed.

- **The choice:** what kind of club is this one?
- **Where it goes:** `content/perks.ts`, `bonuses()`, `resetForEra()`.

### 5. Map practice and veto

Practise one of the six maps at a time, and ban one before each match.

- **The choice:** a deep pool, or two maps nobody wants to play you on?
- **Where it goes:** `engine/maps.ts`, and a map edge in `match.ts`.

### 6. More voice

Rivals who remember your last meeting, headlines, player quotes, records, achievements, and many more lines of commentary. This only touches `content` and `narration`, so it can slip in between the others.

## Keeping the climb at a month

Everything above makes the squad stronger or richer, which would shorten the climb. This is the budget for all of it, measured at the top division:

| System | Strength | Income |
| --- | --- | --- |
| Traits and chemistry | ×1.2 | ×1.05 |
| Cups | | ×1.15 |
| Sponsor offers | | ×1.2 |
| Era perks | ×1.1 | ×1.05 |
| Map practice and veto | ×1.15 | |
| **Together** | **×1.5** | **×1.5** |

As they land, opponents get tougher to match: `ladder.powerGrowth` goes from 1.55 to 1.578. This has been tried with simulated players. With the bonuses alone the climb drops from 30 days to 16, and with the tougher ladder it is back at 30. [SCALING.md](SCALING.md) has the method.

## Later

- Installed on a phone's home screen, working offline.
- Something for the bench to do, such as mentoring or a second squad.
- Gear and skins, for looks.
- Sound.
- A top-down 2D replay. It would read the same match log the commentary reads.
- Moving between phone and laptop without reloading the page.

## Decisions for you

1. **How long should the climb take?** It is about a month now. One number moves it: `ladder.powerGrowth` at 1.50 gives about 10 days, and at 1.60 more than 60.
2. **What did you like most in the original?** That goes to the top of the list.
3. **Do you want resets at all?** Eras are this genre's usual "prestige". Without them the climb slows to a crawl in the Grand Tour, so dropping them means tuning the top half again.
4. **The name.** Eco Round is a working title.
