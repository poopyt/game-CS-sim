# Eco Round

A text-first idle esports manager. Sign five nobodies, train them up, and climb from a back-room LAN to the World League. The squad keeps playing while you are away. Nothing is for sale: no shop, no ads, no energy, no timers to skip.

It is an original game in the style of the idle shooter managers on the app stores. The teams, players, maps and numbers are its own. *Eco Round* is a working title, and the shooter everyone plays in it is called Breachline.

## Play

**On claude.ai:** https://claude.ai/artifact/1YoHqBLjgXvPTNStXoHkfz (private to its owner; the career follows their account from phone to laptop)

**On a computer,** with Node 22.18 or newer:

```
npm install
npm run dev
```

Open the address it prints. The "Network" one works on a phone on the same Wi-Fi.

**From one file:** `npm run build` packs the whole game into `dist/index.html`, which opens straight from disk.

Each of these keeps its own career. To move one, use **Copy save** on the Club page and paste it into the other.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game and reloads as the code changes |
| `npm run check` | Types and all tests, about 10 seconds |
| `npm run balance` | Four simulated players, 40 days each, in a few seconds |
| `npm run build` | The one-file release |

- [docs/PLAN.md](docs/PLAN.md): what the game is, what works, and what to build next
- [docs/SCALING.md](docs/SCALING.md): how the numbers grow and how to tune them
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the code fits together and where new things go
