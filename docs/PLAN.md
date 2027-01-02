# Plan

## The game

You run a five-player squad for a made-up shooter called Breachline. They play a league match about every 90 seconds, around the clock, whether you are watching or not. (Slower if you like: Settings has three speeds.) Winning takes the right five in the right positions, and a game plan for every kind of opponent. You scout players from Common to Legendary, climb 30 divisions from Back-Room LAN III to World League I, and start a new era each time a new version of Breachline ships.

It is the same kind of game as the shooter managers on the app stores, with its own names, teams, maps, portraits and numbers. The layout takes its cues from screenshots of the one that inspired it: the match on top and seen from above, five positions in a pentagon, the bench as cards below, a report full of scouted players.

## Nothing to pay for

These are design rules. A feature that breaks one gets changed.

1. Nothing can be bought with real money. The premium currency is called clout, and it only comes from missions, checkpoints and the daily login.
2. Clout buys choices and time: another report, a second position, a bigger roster, a faster build. It never buys strength or money.
3. No ads, no energy, no offers that run out. The only thing that takes time to finish is a scouting upgrade.
4. No packs. A report shows who the scouts found, every stat and the price before you sign anyone. The odds per rarity are on the screen.
5. A missed day costs nothing. The daily login picks up where it was, and nobody is ever relegated.
6. Time away counts. Matches, scouting and building run at full speed for two days, then at a quarter, for up to two weeks. Money comes in at half speed while the game is closed.
7. Living in the app is not a shortcut. Simulated players who open it 21, 6 and 3 times a day reach the top division in about 20, 28 and 36 days.

## What works now

| Part | What is there |
| --- | --- |
| Players | Five stats (Attack, Defense, Reaction, Tactics, Nerve), five rarities, five positions. Power is how well the stats fit the position. |
| Out of position | Costs what the wrong stats cost, plus a tenth. That is 25% on average, from 11% for a Sniper at Entry to 38% for a Captain at Entry. A player can learn a second position. |
| Matches | Every duel checks one stat of ours against theirs. Everyone has better and worse days, and you only see those afterwards. The commentary says which stat decided what. |
| The picture | Every round is acted out from above on the map it is played on: who goes where, who shoots whom, the charge and the clock. There are six maps. |
| Game plans | Four plans, one standing order per style of opponent. Each style is soft somewhere. |
| Player upgrades | From Continental League III on, for good: four habits (Touching grass, Focus, Endurance, Aim routine) with five levels each, bought for one player at a time. All twenty make them about a third better, a good tenth above a new player of the next rarity. They stay with the player, into a new era too, and are gone when the player is sold. |
| League | 30 named divisions, then an endless ladder. Going up takes a top-two finish and enough Power, and every new league has a gatekeeper to beat in a best of three. |
| Scouts | Reports of 10 to 20 players every ten minutes. Ten scouting levels, from all Commons to 5% Legendary, each with a price and a building time. |
| Goals | 23 missions, a checkpoint for every division, a daily login. |
| New eras | Start over for pages in the playbook. Thirteen pages that let you see more, do more and plan ahead, and a little more income. |
| Time away | Played out exactly as if the game had been open, except for the money, with a report when you return. |
| Tutorial | A new career opens up in ten short steps: watch, drill, upgrade the club, read a report, sign somebody, swap them in, better scouts. After each deed the game shows what it changed. Everything else stays locked until the end, and it can be skipped at any time. |
| Settings | Slower rounds to watch and read along, for the same money per minute. The team's name, a copy of the save, and starting over. |
| Saving | In the browser. On the private claude.ai page, with the owner's account. Copy and paste on the Settings page moves a career between them, and the welcome screen takes one in. |
| Website | https://poopyt.github.io/game-CS-sim/, updated by every change to `main`. It can go on a phone's Home Screen, with its own icon and no browser bar. |

## Why a new era makes the game easier to play, not just faster

Money and levels only get you back to where you were. What an era leaves behind is knowledge:

- **Analyst:** see opponents' stats, then your true chance with each plan, then who is in form.
- **Coach:** lose less out of position, make plans count for more, then let the coach pick the plan, then the five.
- **Scouts:** hold more players, ask for a position, find somebody overnight.
- **Club:** take more players along, start with better scouts.

With every page, match-ups are worth 20 to 30 points of Team Power. Without any plan they cost about 6. Each new version of Breachline also checks another stat more often, so the last winning five is not quite the next one.

## Next, in this order

Each one can be played as soon as it lands.

### 1. Traits and chemistry

Two Rares differ only in numbers today. Give every player a trait, and let players who start together build a bond over their matches.

- *Ice Cold* wins more Nerve checks when outnumbered. *Student* gains experience twice as fast. *Crowd Favourite* makes sponsors pay more.
- **The choice:** is the stronger signing worth breaking up a pair with 500 matches together?
- **Where it goes:** `content/traits.ts`; traits and bonds in the save; in-match effects in `match.ts` and `odds.ts`.

### 2. Cups

A knockout for eight teams, best of three, entered when you like. Up to three entries wait for you, so sleeping costs nothing. Trophies go in a cabinet and pay clout.

- **The choice:** which five for which opponent, with the bracket known in advance?
- **Where it goes:** `engine/cup.ts`, one more due time in `advance()`, a Cup section on the League page.

### 3. Map practice and veto

Every map leans towards one of the checks. Practise one of the six at a time, and ban one before each match.

- **The choice:** a deep pool, or two maps nobody wants to play you on?
- **Where it goes:** `engine/maps.ts`, and a map's favourite check next to the era's in `odds.ts`.

### 4. Sponsor offers

Three offers on the desk, one active at a time, none of them running out: win 12 of the next 20, start two Commons, win with a Rush.

- **The choice:** safe money, or the bigger target?
- **Where it goes:** `content/sponsors.ts`, `engine/sponsors.ts`, with progress counted in `finishMatch()`.

### 5. More voice

Rivals who remember your last meeting, headlines, player quotes, and many more lines of commentary. This only touches `content` and `narration`, so it can slip in between the others.

The first four make the squad stronger or richer, which would shorten the climb. [SCALING.md](SCALING.md#room-for-new-systems) says how to cancel that out.

## Later

- Something for the bench to do, such as mentoring or a second squad.
- Kits, banners and portraits to earn, for looks.
- Working offline, once it is on the Home Screen.
- Sound.

## Decisions for you

1. **How long should the climb take?** About a month now. One number moves it: `ladder.step`.
2. **Is a quarter off enough for playing out of position?** You suggested 30%. A flat number makes every swap equally bad, so most of the loss now comes from the player's own stats. `players.offPosition` is the flat part.
3. **Does half the money while away feel right?** The climb is tuned around it. With full pay it would take about two and a half weeks instead of four, and the ladder would have to be raised again.
4. **The name.** Eco Round is a working title.
