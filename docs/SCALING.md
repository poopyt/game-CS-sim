# Scaling

How the numbers grow, why the climb takes about a month, and how to change that safely.

The global numbers live in [`src/balance/config.ts`](../src/balance/config.ts). Prices, odds and weights of single items sit with the item in `src/content`. Divisions are counted from rank 0 (Back-Room LAN III) to rank 29 (World League I).

## The idea

Strength is counted in points and grows by adding. Money grows by multiplying.

- A player has five stats, mostly between 20 and 110. Their **Power** is the average of those stats, weighted by what their position needs.
- **Team Power** is the five Powers added up, plus one point for every drill level. It starts around 200 and ends around 850.
- Each division asks for about 20 points more than the last. Income grows ×1.3 per division, and a drill costs ×1.4 more per level.

So every division costs more than it pays for, and the gap is closed by better players, experience, a better game plan, and what earlier eras left behind. That gap is what slows the climb down.

Small numbers are on purpose. A +9 on a card means the same on day one and on day thirty.

## Power

| Part | Worth at the top | How it grows |
| --- | --- | --- |
| The five | about 400 | Rarity sets the average: 40, 49, 59, 70, 82 |
| Experience | about 35 | Up to +8 on every stat, half of that after 300 matches |
| Player upgrades | about 100 | Up to 35% on a player's own stats, from rank 18 on |
| Drills | about 300 | One point of one stat per level |
| Match-ups | −6 to about +30 | Plans, and the pages that improve them |

The weights in [`roles.ts`](../src/content/roles.ts) add up to 1 both per position and per stat. That is why Team Power is at once the sum of five players and the sum of five team stats. A new position has to keep that property, and a test checks it.

**Out of position**, every stat drops by a tenth (until the Flex drills page), and the stats that now count are the wrong ones:

| Plays as | Entry | Sniper | Support | Lurker | Captain |
| --- | --- | --- | --- | --- | --- |
| **Entry** | | 17% | 35% | 24% | 36% |
| **Sniper** | 11% | | 22% | 23% | 28% |
| **Support** | 31% | 24% | | 25% | 11% |
| **Lurker** | 22% | 26% | 26% | | 25% |
| **Captain** | 38% | 35% | 17% | 29% | |

The average is 25%. A stronger player in the wrong place can still beat the right one: an Epic Support makes a slightly better Captain than a Rare Captain does.

## A match

Every duel is one check: a fight (Attack against Defense), Reaction, Tactics or Nerve. What decides how often each comes up:

| | Share of the checks |
| --- | --- |
| Attackers' plan | 35% go to its check (45% with Tempo) |
| Defenders' plan | 15% (25% with Tempo) |
| The era's patch | 12% |
| The rest | An opening duel leans on Reaction, a late one on Nerve, the middle on fights and Tactics |

On top of the stats comes form: every player is up to 6 points better or worse on the day, usually within 3. It shows after the match, or before it with the Form guide.

What is left is a chance to win. On paper, from Team Power alone:

| Our Power minus theirs | −60 | −40 | −20 | −10 | 0 | +10 | +20 | +40 | +60 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chance to win | 12% | 20% | 34% | 42% | 50% | 58% | 66% | 80% | 88% |

With equal Power, the best plan against a team's soft spot wins clearly more often than a plan that plays into their strength. `odds.ts` works out the true chance from the stats that will be checked. Over 200,000 simulated matches it was within about two points.

**Match-ups** put that in points: how much our plans are worth against the teams in this group. They count towards promotion, so a well-prepared squad goes up with less Power.

## Player upgrades

Four habits with five levels each, for one player at a time. They open once the club has reached Continental League III (rank 18) in any era, and stay open.

| A level of | Attack | Defense | Reaction | Tactics | Nerve | Suits |
| --- | --- | --- | --- | --- | --- | --- |
| Touching grass | 1% | 1% | 1% | 1% | 4% | Lurker |
| Focus | | | 3% | 6% | | Captain |
| Endurance | | 6% | | | 3% | Support |
| Aim routine | 6% | | 3% | | | Entry, Sniper |
| **All four** | **7%** | **7%** | **7%** | **7%** | **7%** | |

They raise the stats a player signed with, not experience or drills. All twenty levels add 35%, so a finished player is a little better than a new one of the next rarity:

| | Common | Uncommon | Rare | Epic | Legendary |
| --- | --- | --- | --- | --- | --- |
| New | 40 | 49 | 59 | 70 | 82 |
| Finished | 54 | 66 | 80 | 95 | 111 |
| Next to a new one of the next rarity | ×1.10 | ×1.12 | ×1.14 | ×1.15 | |

**Price:** $20M, $120M, $720M, $4.3B and $26B, the same for every habit, player and era. So a whole player costs $124B and a whole five $622B, between scouting levels 9 and 10. When upgrades open, the first level costs about twice as much per point as a drill. Selling a player brings nothing back for them.

**What cancels them out:** teams get 5.5 points stronger for every rank above 18 (`ladder.habits`), up to 140. A higher `ladder.step` would have made the first days harder as well, when there is nothing to upgrade yet. Careers that were already up there when upgrades arrived got as many levels as it takes to keep up.

## The ladder

`middle team = base + step × rank ^ bend + habits × ranks above 18`, which today is `184 + 29.1 × rank ^ 0.9 + 5.5 × ranks above 18`.

Times are medians of 35 simulated players who open the game six times a day for five minutes.

| Division | Middle team | To go up into it | Base income | Reached |
| --- | --- | --- | --- | --- |
| Back-Room LAN III | 184 | | $2/s | start |
| Open Ladder III | 262 | 252 | $4.4/s | 16 min |
| City Circuit III | 330 | 320 | $9.7/s | 42 min |
| Regional League III | 394 | 384 | $21/s | 3.5 h |
| National League III | 456 | 446 | $47/s | 13 h |
| Contender Series III | 517 | 507 | $102/s | 23 h |
| Continental League III | 576 | 566 | $225/s | day 2.7 |
| Premier Circuit III | 651 | 641 | $494/s | day 5.9 |
| Grand Tour III | 725 | 715 | $1,086/s | day 12 |
| World League III | 799 | 789 | $2,385/s | day 21 |
| World League I | 847 | 837 | $4,031/s | day 28 |

Teams in a group range from 16 points below the middle to 14 above. A gatekeeper has 8 points less than the middle of the league it guards, and plays a stronger version of its style.

## Cash per second

`cash per second = base income × club upgrades × eras × fans`

| Part | How it grows |
| --- | --- |
| Base income | ×1.3 per division |
| Club upgrades | +10% of the base for every level of the Partnerships Desk or the Stream Studio. Upgrades that pay for the same thing add up, so they compete for the same money. |
| Eras | ×1.2 for having reached National League III, and 5% more for every division above it |
| Fans | `(1 + fans / 100) ^ 0.1`: ten times as many fans bring a quarter more. They come from matches and start again from 0 in a new era. |

Every upgrade has to be felt the second it is bought, in the cash per second, the prizes or the price of a drill, and a test checks each of them. The Stream Studio once brought fans instead. A level of it added nothing anybody could see, and the simulated players never noticed, because they only assumed that it paid.

## Scouting

| Level | Common | Uncommon | Rare | Epic | Legendary | Price | Time |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 100% | | | | | | |
| 2 | 85% | 15% | | | | $800 | 2 min |
| 3 | 75% | 20% | 5% | | | $15K | 15 min |
| 4 | 64% | 27% | 9% | | | $400K | 1 h |
| 5 | 54% | 31% | 13.5% | 1.5% | | $12M | 3 h |
| 6 | 45% | 33% | 18% | 4% | | $250M | 6 h |
| 7 | 37% | 33% | 22% | 7.5% | 0.5% | $3.5B | 10 h |
| 8 | 30% | 32% | 25% | 11.5% | 1.5% | $30B | 16 h |
| 9 | 24% | 30% | 27% | 16% | 3% | $180B | 24 h |
| 10 | 20% | 27% | 28% | 20% | 5% | $900B | 36 h |

A level the club has had in an earlier era costs a tenth of both. A player's price depends on their Power and on our division, and is fixed when the report arrives.

## A month, measured

`tools/bot.ts` plays whole careers on a human schedule through the same commands the screen uses.

| Player | Opens the game | First new era | Grand Tour | World League I | Visits with nothing to do |
| --- | --- | --- | --- | --- | --- |
| Devoted | 21 × 6 min a day | day 1.5 | day 8 | day 20 | 34% |
| Regular | 6 × 5 min a day | day 1.5 | day 12 | day 28 | 4% |
| Never writes a plan | 6 × 5 min | day 1.5 | day 13 | day 30 | 5% |
| Tapper, buys whatever is cheapest | 6 × 5 min | day 1.5 | day 15 | day 33 | 0% |
| Casual | 3 × 3 min a day | day 1.5 | day 13 | day 36 | 0% |
| Never starts a new era | 6 × 5 min | | day 11 | after day 45 | 46% |

These are medians of eleven careers each, and of 35 for the regular one. Luck moves a single career by a few days. Win rates stay around 50% throughout, because every promotion finds equals again.

Clout comes to about 1,550 in a month, and there is always something to spend it on.

## Match speed

| | A round | A break | A match with its break | A season of seven | Prizes and fans |
| --- | --- | --- | --- | --- | --- |
| 2×, the normal speed | 4 s | 8 s | 92 s | 11 min | ×1 |
| 1× | 8 s | 16 s | 3 min 4 s | 21 min | ×2 |
| 0.5× | 16 s | 32 s | 6 min 8 s | 43 min | ×4 |

`prize = usual prize × how many times longer than normal the match before took`

A season is paid the same way, by how long the matches of the season before took on average. So money comes in as fast at every speed. While the game is closed, matches go at 2×.

**Why the match before?** By the time a match pays, everybody has seen how it went. If its own length counted, slowing down whenever we are ahead would bring in about 20% more prize money, and everybody would have to do it. Now the length is settled before anybody knows what it will be multiplied by. A little is left, because one-sided matches are short and the table shows who comes next: switching several times in every match, without a single mistake, makes 6 to 7% more prize money, which is about 4% of all income.

World League I, by how fast somebody watches whenever the game is open (medians of 11 to 35 careers, before player upgrades):

| | 2× | 1× | 0.5× |
| --- | --- | --- | --- |
| Regular, half an hour a day | day 28 | day 29 | day 30 |
| Devoted, two hours a day | day 20 | day 21 | day 20 |
| At it for eight hours a day, from ten to six | day 17 | day 18 | day 19 |

No speed is a shortcut: a day or two more or less is luck. Slow speeds are felt in the first hour, where a division is a few matches long: Open Ladder I comes after 26 minutes at 2×, 37 at 1× and 81 at 0.5×.

## The tutorial

It has three things to buy: an upgrade, a player and better scouts. Whatever cash is missing for them is a gift, about $380 for somebody who reads along and never more than $1,300. That does not move the climb. The first four promotions come after about 5, 9, 16 and 23 minutes, with the tutorial and without (medians of 200 careers).

## What each number does

A regular player, one change at a time, medians of eleven careers over 36 days. Measured before player upgrades, so read it for how much each number moves:

| Change | Best rank on day 14 | On day 28 | Grand Tour III | World League I |
| --- | --- | --- | --- | --- |
| **As it is** | **24** | **28** | **day 12** | **day 29** |
| `ladder.step` 28.3 | 26 | 31 | day 8 | day 20 |
| `ladder.step` 29.9 | 23 | 25 | day 17 | after day 36 |
| `drills.costGrowth` 1.35 | 27 | 32 | day 6 | day 16 |
| `drills.costGrowth` 1.45 | 22 | 24 | day 22 | after day 36 |
| `income.perRank` 1.27 | 23 | 26 | day 15 | after day 36 |
| `income.perRank` 1.33 | 25 | 30 | day 10 | day 21 |
| `income.base` ×2 | 27 | 31 | day 8 | day 18 |
| `time.awayPay` 1, full pay | 27 | 31 | day 8 | day 17 |
| `time.awayPay` 0.25 | 23 | 25 | day 16 | after day 36 |
| No income bonus from eras | 23 | 25 | day 18 | after day 36 |
| `era.perRank` 1.08 | 24 | 30 | day 11 | day 23 |
| No experience | 22 | 24 | day 22 | after day 36 |
| `clout.minutes` 6, half the worth | 24 | 28 | day 13 | day 29 |

The growth rates are the sensitive ones. Move `ladder.step` in steps of 0.2 and the cost and income rates in steps of 0.01.

## Room for new systems

Only the distance between us and the opponents matters, so a new bonus can be cancelled out:

1. Decide what it is worth at World League I, in points of Team Power.
2. Doubling all income counts as about 25 points, and ×1.5 as about 12.
3. Add `points / 20.7` to `ladder.step`. (20.7 is 29 ^ 0.9.)
4. Run `npm run balance` and compare with the month above.

A bonus that only opens further up gets a term of its own that starts there, like `ladder.habits`. Otherwise everybody pays for it from the first minute.

Tried with double income, five careers each:

| | World League I |
| --- | --- |
| As it is | day 25 / 28 / 29 / 29 / 30 |
| Income doubled | day 15 / 16 / 17 / 20 / 22 |
| Income doubled, `ladder.step` 30.3 | day 26 / 27 / 30 / 31 / 33 |

The Stream Studio went the same way when it began to pay by the second: `ladder.step` rose from 28.8 to 29.1, and the month stayed a month.

This assumes a bonus that grows steadily. One that arrives all at once will be felt when it arrives, which is often the point.

## What keeps it from running away

- **Eras pay for a record, not for repeating.** Pages and the income bonus come from the best rank ever banked, so short eras over and over earn nothing.
- **Pages are not strength.** They show more and do more. A month with eras ends about three divisions above a month without.
- **Rarity depends on the scouts, and the scouts take time.** A rich club still waits for level 6.
- **Promotion needs Power as well as a top-two finish.** Otherwise a long absence would hand a weak squad enough lucky seasons to strand it in a league where it only loses.
- **Fans have diminishing returns,** and nothing that is for sale multiplies them.

## Changing it

```
npm run balance                                          six players, 40 days
npm run balance -- --profile regular --days 60 --seed 2
npm run balance -- --set ladder.step=29.5                try a number without editing the file
npm run balance -- --set scout.4.cost=6e6                level 5 at half the price
npm run balance -- --speed 0.5                           everybody watches at 0.5×
```

- **Length of the climb:** `ladder.step`, or `drills.costGrowth`.
- **Length of a match:** `time.beatsPerRound` and `time.breakBeats`. Prizes, fans and experience come by the match. So `income.win`, `income.loss`, `income.places`, `fans.win` and `fans.loss` change by the same factor, and `players.experienceHalf` by the opposite one. Then the money per second stays what it was, and so does the month. Bump `SIM_VERSION` as well.
- **The first hour:** `start.cash`, `income.base`, `drills.baseCost`, `ladder.base`.
- **How much eras matter:** `era.perRank`, and what the pages in `content/pages.ts` do.

`tests/pacing` holds the shape of the month: a fast start, a first new era within three days, the top division in about four weeks, never ten days without a new record, and no shortcut from playing more. If one of those fails after a change, either the change or the target is wrong. Look at the month, then decide which.
