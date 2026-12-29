# AGENTS.md

Offmeta: a fast, mouse-only mini-game (shoot the answer nobody else would pick) for Cloud9 and JetBrains event booths (Cloud9 x JetBrains Hackathon 2026, Category 3). Read [docs/requirements.md](docs/requirements.md) first: what to build, how it is judged, deadlines and links.

## Rules

- Use original game assets only; record each asset's source and license. Avoid Riot IP and close imitations of Riot games' style or function in this game; Riot's limited asset list is not blanket permission to use Riot IP here. See [Riot IP and assets](docs/requirements.md#riot-ip-and-assets).
- No third-party trademarks or copyrighted material/music in the game or demo video without permission.
- A session stays under 3 minutes and resets cleanly for the next player; only the leaderboard, ratings and pick counts persist.
- Game rules and scoring live in `backend/src/offmeta/game.py` as pure functions, so they can be unit-tested. The server holds the answers and the score; the browser never learns which targets are wolves before the shot.
- English only. Turn off training and data retention in AI tools used here.
- Never commit to `main`: branch, pull request, green CI. Commit messages: `type(scope): summary`.
- Credit JetBrains AI tools: Junie adds `Co-authored-by: Junie <junie@jetbrains.com>` itself; for the others add a trailer such as `Assisted-by: AI Assistant`. Tick the tools used in the pull request template.

## Layout

- `backend/` (bury7): Python game server (FastAPI, SQLite), the rules and the questions (`worlds/*.toml`).
- `frontend/` (zdtexus): React web app. Read `frontend/AGENTS.md` before working there.

## Commands

`uv sync` · `npm run setup` · `uv run prek install` (once) · `uv run prek run --all-files` · `uv run offmeta serve` · `uv run pytest` · `npm test` · `npm run build && npm run e2e`

## Docs

- `docs/requirements.md`: what to build and how it is judged.
- `docs/plan.md`: how we build it: key choices with their reasons, approach and phases.
- `docs/game.md`: rules, scoring, questions and look.
- `docs/deploy.md`: settings and Railway (deployed by hand, never from CI).
- `docs/tasks.md`: checklist by phase. Tick `[x]` when a task is done and tested; pull requests name their tasks.
- `docs/jetbrains.md`: what each JetBrains tool did, with evidence, and a log of notable AI sessions. Update it whenever a tool does real work.
- `docs/img/`: screenshots, named `YYYY-MM-DD-tool-topic.png`.
- `CHANGELOG.md`: generated from the commits with `uvx git-cliff -o CHANGELOG.md`; never edited by hand.
