# Offmeta

A two-minute party game about video games, for esports booths: a question comes up, and you give **the answer nobody else would give**.

Name something you buy in an in-game shop. Most people say a sword. The rare answers pay up to ten times more, if they are right.

![A call in the hero shooter bundle](docs/img/2026-12-29-game-play.png)

## How it plays

You are the black sheep. After every call 24 white sheep run to the answers the crowd picks: the fewer sheep on yours, the more points. Answers that do not fit the question are **wolves** and pay nothing.

There are six kinds of call. A mix has the first five:

- **Type** an answer of your own, then two, then three. A wrong word costs only time.
- **Shoot** the rarest of the moving answers.
- **Hunt** the wolves: shoot every answer that does not fit.
- **Hide:** a wolf is near, so do the opposite and pick what the whole flock would.
- **Take** one of two sides. The smaller side pays.
- **Secret:** one answer is hidden. Each guess shows what it has in common with it, and six guesses have to do.

Once a run a sheepdog can point out a wolf.

**The meta moves.** Every pick in every game makes that answer a little more common, so it pays the next player less. The board shows it as patch notes: what the players nerfed and what they buffed.

| Mode | What it is |
| -- | -- |
| Mix | Seven calls of all kinds, each harder than the last. The final one counts double. Ranked. |
| Type it | Six questions, twelve answers to type. Ranked. |
| Shoot | Seven calls on moving targets, from easy to hard. Ranked. |
| Secret | Three hidden answers to find from clues. Fewer guesses pay more. Ranked. |
| Daily | The same mix for everybody, once a day. Ranked. |
| Chase | A wolf runs behind you. Each call has to pay more points than the last one had to, or it gets closer. Three misses and it has you. |
| Wolf hunt | Six calls, from two wolves to five. |
| Hide | Six calls of guessing what everybody else would say. |
| Two players | Sheep against wolf on one keyboard. The sheep picks a rare answer, the wolf guesses which one, and they swap after every call. |

Five bundles, one for each kind of game: MOBA, tactical shooter, hero shooter, battle royale and breach shooter. Each has its own picture, music, way the targets move and about 1,000 questions (more than 5,000 in all). The questions are about video games: the genre of each world, drafts and bans, rounds and maps, casters and coaches, and what players say when they lose.

**The gamer skill** is reading the meta: guessing what everybody else will do and going the other way, under a clock. Hide trains the other half: knowing what the crowd will do. The result shows the share of the points on offer, the calls that paid, time per call and aim. Secret trains deduction. Each world has a rating and a rank of its own, from Flock to Offmeta, and every question shows the rank it is made for.

## Run it

You need [uv](https://docs.astral.sh/uv/) and Node 24.

```sh
npm run setup && npm run build   # the web app
uv run offmeta serve             # http://localhost:8300
```

`OFFMETA_PACKS` names a folder with five other question packs (`lanes.toml`, `site.toml`, `avenue.toml`, `drop.toml`, `house.toml`), each with its own questions and rank ladder. Packs about real games need the permission of their owners before they are shown in public or in the video.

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

Everything you see and hear is made in code in this repository: the pixel sprites (`frontend/src/art/sprites.ts`), the five pictures (`frontend/src/art/scenes.ts`), and the sounds and music (`frontend/src/lib/sound.ts`). The questions are our own lists of gaming words. The fonts are [Inter](https://github.com/rsms/inter) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), both under the SIL Open Font License 1.1; the icons are [Lucide](https://lucide.dev) (ISC).

No assets, names or characters of any other game are used. The project is not made or endorsed by Cloud9, JetBrains or any game studio.

## License

[MIT](LICENSE)
