# Offmeta

A one-minute shooting game for esports booths: a question comes up, the answers start to move, and you shoot **the one nobody else would pick**.

Everybody knows a string instrument. Most people shoot the violin. The theorbo pays ten times more, if you know that it is one.

![A call in Night Avenue](docs/img/2026-12-29-game-play.png)

## How it plays

1. **Read** the question. It stands alone for a moment.
1. **Shoot** one of the moving answers. Mouse or finger, one click, nothing else to learn.
1. **Watch the flock.** 24 sheep run to the answers the crowd picks. The fewer sheep on yours, the more points.

Some answers are **wolves**: they do not fit the question and pay nothing. Once a run a sheepdog can point one out.

**The meta moves.** Every pick in every game makes that answer a little more common, so it pays the next player less. The board shows it as patch notes: what the players nerfed and what they buffed.

| Mode | What it is |
| -- | -- |
| Climb | Seven calls from easy to hard, the last one counts double. Moves your rating. |
| Daily | The same seven calls for everybody, once a day. |
| Survival | Three lives, up to twenty calls, a faster clock. A wolf, the flock's favourite or the clock takes a life. |
| Duel | Two players on one keyboard. The same pick pays nobody. |

Five worlds, each with its own picture, music, way the targets move and about 1,000 questions (more than 5,100 in all): Three Lanes, Site Zero, Night Avenue, Hot Drop and Breach House.

**The gamer skill** is reading the meta: guessing what everybody else will do and going the other way, under a clock, with a flick shot at the end. The result shows each part by itself: reading the crowd, aim, time to shoot and wolves avoided. A rating moves you through seven ranks, from Flock to Offmeta.

## Run it

You need [uv](https://docs.astral.sh/uv/) and Node 24.

```sh
npm run setup && npm run build   # the web app
uv run offmeta serve             # http://localhost:8300
```

## At a booth

One computer and no internet: the server, the questions, the fonts and the scores are all on it.

- **Game screen:** open `http://localhost:8300/?booth=1` once. The start screen then walks through the worlds, every visitor is a new player, and the result goes back to the start by itself. `?booth=0` turns it off.
- **Second screen:** `http://localhost:8300/board` shows the best runs of the day and refreshes every three seconds.
- **Phones in the queue:** `uv run offmeta serve --host 0.0.0.0`, then open the computer's address on the same network.

Scores live in `data/offmeta.sqlite`. Copy the file to keep them, delete it to start fresh.

## Work on it

```sh
uv sync && uv run prek install   # once
uv run offmeta serve             # the game server on 8300
npm run dev                      # the web app with live reload, on 5173
uv run pytest && npm test        # rules, server and movement
npm run build && npm run e2e     # whole games in Chrome, desktop and phone
```

[docs/game.md](docs/game.md) explains the rules, the scoring and the design. [docs/deploy.md](docs/deploy.md) covers hosting on Railway. [docs/jetbrains.md](docs/jetbrains.md) records what the JetBrains tools did.

## Assets

Everything you see and hear is made in code in this repository: the pixel sprites (`frontend/src/art/sprites.ts`), the five pictures (`frontend/src/art/scenes.ts`), and the sounds and music (`frontend/src/lib/sound.ts`). The questions are our own lists of general knowledge and gaming words. The fonts are [Inter](https://github.com/rsms/inter) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), both under the SIL Open Font License 1.1; the icons are [Lucide](https://lucide.dev) (ISC).

No assets, names or characters of any other game are used. The project is not made or endorsed by Cloud9, JetBrains or any game studio.

## License

[MIT](LICENSE)
