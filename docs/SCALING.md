# Scaling

How the numbers grow, why the climb takes about a month, and how to change that safely.

The numbers live in [`src/balance/config.ts`](../src/balance/config.ts). Prices and odds of single items sit with the item in `src/content`. Divisions are counted from rank 0 (Back-Room LAN III) to rank 29 (World League I).

## The idea

- Each division, opponents are ×1.55 stronger.
- A training level makes a role 3% stronger, with a 20% jump every 25 levels. That averages 3.75% a level. Each level costs 15% more than the last.
- So a division takes about 12 more levels in every role, and costs ×5.3 as much as the one before.
- Income grows ×1.6 per division, or about ×1.8 with fans.

Left alone, each division would take three times as long as the last. That gap is what slows an idle game down as you climb. Everything else exists to close part of it: better players, experience, the Practice Room, and the bonus from earlier eras. With all of them, the calendar stretches by 20 to 30% per division in the upper half.

## The formulas

| What | Formula | Today |
| --- | --- | --- |
| Price of a training level | `baseCost × costGrowth^(level − 1)` | $10, then 15% more each time |
| Strength from training | `perLevel^(level − 1) × milestoneMult^⌊level / 25⌋` | level 50 is ×6.1, level 100 is ×39 |
| Experience | `1 + max × matches / (matches + half)` | +12.5% after 300 matches, never above +25% |
| A player's strength | `tier × experience × training × club bonuses` | |
| Middle team of a division | `basePower × powerGrowth^rank` | 88, then ×1.55 each |
| Base income per second | `base × perRank^rank` | $2, then ×1.6 each |
| Sponsor bonus from fans | `(1 + fans / scale)^power` | about ×1.1 per division |
| Legacy, on income | `first × perRank^(banked rank − 12)` | ×1.5 banked at rank 12, ×7.6 at rank 29 |
| Legacy, on strength | the income bonus to the power `strengthPower` | ×1.15 and ×2.0 |
| Chance to win a match | `1 / (1 + (theirs / ours)^6.3)` | table below |

| Our Power compared with theirs | ×0.8 | ×0.9 | ×1 | ×1.1 | ×1.25 | ×1.5 | ×2 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Chance to win | 20% | 34% | 50% | 65% | 80% | 93% | 99% |

Within a group, teams range from ×0.78 to ×1.2 of the middle one.

## The ladder

Times are for a simulated player who opens the game six times a day for five minutes, as the median of three careers.

| Division | Middle team | Base income | Reached |
| --- | --- | --- | --- |
| Back-Room LAN III | 88 | $2/s | start |
| Open Ladder III | 328 | $8/s | 19 min |
| City Circuit III | 1,220 | $33/s | 3.6 h |
| Regional League III | 4,544 | $137/s | 13 h |
| National League III | 16.9K | $562/s | 19 h |
| Contender Series III | 63.0K | $2,305/s | day 1.2 |
| Continental League III | 234K | $9,444/s | day 2.7 |
| Premier Circuit III | 873K | $38.6K/s | day 4.9 |
| Grand Tour III | 3.25M | $158K/s | day 10.5 |
| World League III | 12.1M | $649K/s | day 18.2 |
| World League I | 29.1M | $1.66M/s | day 30 |

## A month, measured

`tools/bot.ts` plays whole careers on a human schedule through the same commands the screen uses. Medians of three careers:

| Player | Opens the game | First new era | Grand Tour | Top division | Visits with nothing to buy |
| --- | --- | --- | --- | --- | --- |
| Devoted | 21 × 6 min a day | day 1.5 | day 8.6 | day 26 | 23% |
| Regular | 6 × 5 min a day | day 1.5 | day 10.5 | day 30 | 0% |
| Tapper | 6 × 5 min, always buys the cheapest | day 1.5 | day 10.9 | day 34 | 0% |
| Casual | 3 × 3 min a day | day 1.5 | day 12.5 | day 35 | 0% |

Luck moves the top division by a few days either way, so compare medians, not single runs.

## What each number does

A regular player over 60 days, one change at a time, medians of three careers:

| Change | Continental | Grand Tour | Top division |
| --- | --- | --- | --- |
| **As it is** | **day 2.7** | **day 10.5** | **day 30** |
| `ladder.powerGrowth` 1.50 | 2.1 | 4.7 | 10.5 |
| `ladder.powerGrowth` 1.60 | 6.7 | 29.6 | not reached |
| `training.costGrowth` 1.14 | 2.5 | 5.8 | 14.5 |
| `training.costGrowth` 1.145 | 2.6 | 7.6 | 22.5 |
| `training.costGrowth` 1.155 | 3.0 | 12.2 | 50.7 |
| `training.costGrowth` 1.16 | 4.5 | 16.5 | not reached |
| `income.perRank` 1.55 | 3.1 | 14.1 | 53.5 |
| `income.perRank` 1.65 | 2.5 | 7.6 | 20.5 |
| All strength +10% | 2.6 | 9.9 | 26.0 |
| All strength +25% | 2.5 | 7.5 | 23.0 |
| All strength +50% | 2.2 | 6.0 | 17.7 |
| All income ×2 | 2.5 | 8.5 | 19.8 |
| All income ×4 | 2.0 | 5.5 | 15.9 |
| `era.perRank` 1.08 | 2.7 | 11.9 | 38.5 |
| `era.perRank` 1.12 | 2.6 | 9.5 | 22.8 |
| No eras at all | 2.5 | 18.0 | not reached |

The growth rates are by far the most sensitive. Move them in steps of 0.005.

## Room for new systems

Only the ratio between us and the opponents matters, so a new bonus can be cancelled out exactly:

1. Decide what the bonus is worth at the top division. Call it ×B strength.
2. Income counts for less: ×C income is worth about ×C^0.26 strength, so doubling income is like +20% strength.
3. Multiply `ladder.powerGrowth` by `(B × C^0.26)^(1/29)`.
4. Run `npm run balance` and compare with the month above.

For ×1.5 strength and ×1.5 income, the budget in [PLAN.md](PLAN.md), that turns 1.55 into 1.578. Tried over three careers each:

| | Top division |
| --- | --- |
| As it is | day 29.9 / 32.5 / 30.0 |
| Both bonuses, nothing adjusted | day 15.5 / 17.0 / 15.1 |
| Both bonuses, ladder raised to match | day 30.2 / 32.7 / 29.8 |

This assumes the bonus grows steadily with rank. One that arrives all at once will still be felt when it arrives, which is often the point.

## What keeps it from running away

- **Legacy is a record, not a sum.** It counts the best rank ever banked, so repeating short eras pays nothing.
- **Each era helps less than the one before.** A banked division is worth about a fifth of a division next time. That share, `ln(era.perRank) × (1 + strengthPower × 3.8) / ln(5.3 / 1.8)`, has to stay well under 1, or eras would feed themselves for ever.
- **Buildings jump for money only.** The ×1.5 milestones apply to income facilities. A sudden leap in strength would skip whole leagues.
- **Talent opens up by league,** so a lucky find on day one cannot flatten the first week.
- **Promotion needs Power as well as a top-two finish.** Otherwise a long absence would hand a weak squad enough lucky seasons to strand it in a league where it only loses.
- **Fans have diminishing returns,** so they never become the only thing worth building.

## Changing it

```
npm run balance                                          four players, 40 days
npm run balance -- --profile regular --days 60 --seed 2
npm run balance -- --set training.costGrowth=1.145       try a number without editing the file
npm run balance -- --set facility.practice.costGrowth=1.3
```

- **Length of the climb:** `ladder.powerGrowth` or `training.costGrowth`.
- **The first hour:** `start.cash`, `income.base`, `training.baseCost`, `ladder.basePower`.
- **How much eras matter:** `era.perRank`.

`tests/pacing` holds the shape of the month: a fast start, a first new era around day two, the top division in about four weeks, never ten days without a new record, and no shortcut from playing more. If one of those fails after a change, either the change or the target is wrong. Look at the month, then decide which.
