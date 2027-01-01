# Eco Round

A text-first idle esports manager. Put five players in the right positions, pick a game plan for every kind of opponent, send out scouts, and climb from a back-room LAN to the World League. The squad keeps playing while you are away. Nothing is for sale: no shop, no ads, no energy, and a premium currency that can only be earned.

It is an original game in the style of the idle shooter managers on the app stores. The teams, players, maps, portraits and numbers are its own. *Eco Round* is a working title, and the shooter everyone plays in it is called Breachline.

## Play

**On claude.ai:** https://claude.ai/artifact/1YoHqBLjgXvPTNStXoHkfz (private until its owner shares it; their career follows their account from phone to laptop, and a friend's stays in the friend's browser)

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
| `npm run check` | Types and all tests, about half a minute |
| `npm run balance` | Six simulated players, 40 days each, about 20 seconds |
| `npm run build` | The one-file release |

- [docs/PLAN.md](docs/PLAN.md): what the game is, what works, and what to build next
- [docs/SCALING.md](docs/SCALING.md): how the numbers grow and how to tune them
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the code fits together and where new things go
