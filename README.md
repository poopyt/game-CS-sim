# Eco Round

A text-first idle esports manager. Put five players in the right positions, pick a game plan for every kind of opponent, send out scouts, and climb from a back-room LAN to the World League. Watch every round from above, on one of six maps. The squad keeps playing while you are away. Nothing is for sale: no shop, no ads, no energy, and a premium currency that can only be earned.

It is an original game in the style of the idle shooter managers on the app stores. The teams, players, maps, portraits and numbers are its own. *Eco Round* is a working title, and the shooter everyone plays in it is called Breachline.

## Play

**https://poopyt.github.io/game-CS-sim/** on a phone or a computer, free and without an account.

A new career starts with a short tutorial, which can be skipped.

On an iPhone, iPad or Mac, put it on the Home Screen or in the Dock before you start. Safari can delete what a website saved once you have not opened it for a week.

**From the code,** with Node 22.18 or newer:

```
npm install
npm run dev
```

Open the address it prints. The "Network" one works on a phone on the same Wi-Fi.

**From one file:** `npm run build` packs the whole game into `dist/index.html`, which opens straight from disk.

A career stays in the browser it was played in. To move it, press **Copy save** in Settings. In the other browser, open "I already have a career" on the first screen and paste it there.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game and reloads as the code changes |
| `npm run check` | Types and all tests, about half a minute |
| `npm run balance` | Six simulated players, 40 days each, about 20 seconds |
| `npm run build` | The one-file release |

- [docs/PLAN.md](docs/PLAN.md): what the game is, what works, and what to build next
- [docs/SCALING.md](docs/SCALING.md): how the numbers grow and how to tune them
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the code fits together and where new things go
