# Offmeta

A two-minute party game about video games, for esports booths: a question comes up, and you give **the answer nobody else would give**.

Name something you buy in an in-game shop. Most people say a sword. The rare answers pay up to ten times more, if they are right.

![A call in the tactical shooter bundle](docs/img/2026-12-29-game-play.png)

![After ten skills: the strongest one and the one to train](docs/img/2026-12-29-game-skills.png)

![The eye test by day](docs/img/2026-12-29-game-eye.png)

## How it plays

You are the black sheep. After every call 24 white sheep run to the answers the crowd picks: the fewer sheep on yours, the more points. Answers that do not fit the question are **wolves** and pay nothing.

Or play **Ten skills**: ten short drills of what decides real matches, and a profile of what to train next.

Outside the drills there are six kinds of call. A mix has the first five:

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
| Ten skills | Ten drills of up to 13 seconds, a different set for each kind of game. The result names your strongest skill and the one to train. |
| Mix | Seven calls of five kinds, each harder than the last. The final one counts double. |
| Type it | Six questions, twelve answers to type. |
| Shoot | Seven calls on moving targets, from easy to hard. |
| Secret | Three hidden answers to find from clues. Fewer guesses pay more. |
| Eye test | Seven pictures: what colour is it really, and what does this close-up show? |

Two bundles, one for each kind of game: MOBA and tactical shooter. Each has its own picture, music, way the targets move, rank ladder and about 1,000 questions. The questions are about video games: the genre of each world, drafts and bans, rounds and maps, casters and coaches, and what players say when they lose.

**The gamer skills.** The MOBA drills are dodging, skillshots, last hits, map awareness, cooldowns, target choice, kiting, teamfight clicks, securing the objective and reading pictures. The shooter drills are holding an angle, flicks, small corrections, tracking, holding fire, crosshair placement, minimap memory, the bomb clock, economy and reading pictures. [docs/game.md](docs/game.md#ten-skills) says why each one matters and how it is measured.

The other modes train reading the meta: guessing what everybody else will do and going the other way, under a clock. Hiding trains the other half: knowing what the crowd will do. The result shows the share of the points on offer, the calls that paid, time per call and aim. Secret trains deduction. Every run ends with a rank, from Flock to Offmeta, for how well that run was played; the start screen keeps the best one.

## Run it

You need [uv](https://docs.astral.sh/uv/) and Node 24.

```sh
npm run setup && npm run build   # the web app
uv run offmeta serve             # http://localhost:8300
```

`OFFMETA_PACKS` names a folder with other question packs (`lanes.toml` and `site.toml`), each with its own questions and rank ladder. Pictures are optional: `art/<pack>/card.jpg`, one per mode (`skills.jpg`, `mix.jpg`, `climb.jpg`, `type.jpg`, `secret.jpg`, `eye.jpg`), and `art/<pack>/icons/<ANSWER>.webp` for single answers. `[[look]]` tables bring the pictures of the eye test, kept in `art/<pack>/looks/`; `ask` is the question for a picture that is not a skin, such as an ability or a map. A line `teams = [...]` in a pack lets players pick a team, with its picture from the same folder. Packs about real games need the permission of their owners before they are shown in public or in the video.

## At a booth

One computer and no internet: the server, the questions, the fonts and the scores are all on it.

- **Game screen:** open `http://localhost:8300/?booth=1` once. The start screen then walks through the worlds, every visitor is a new player, and the result goes back to the start by itself. `?booth=0` turns it off.
- **Second screen:** `http://localhost:8300/board` shows the best runs of the day, follows the mode that was played last and refreshes every three seconds.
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

Everything you see and hear is made in code in this repository: the pixel sprites (`frontend/src/art/sprites.ts`), the two pictures (`frontend/src/art/scenes.ts`), and the sounds and music (`frontend/src/lib/sound.ts`). The questions are our own lists of gaming words. The fonts are [Inter](https://github.com/rsms/inter) and [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono), both under the SIL Open Font License 1.1; the icons are [Lucide](https://lucide.dev) (ISC).

No assets, names or characters of any other game are used. The project is not made or endorsed by Cloud9, JetBrains or any game studio.

## License

[MIT](LICENSE)
