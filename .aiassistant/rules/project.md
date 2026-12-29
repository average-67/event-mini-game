# Project rules

Full guide: `AGENTS.md`. Requirements: `docs/requirements.md`.

- Use original game assets only; record each asset's source and license. Avoid Riot IP and close imitations of Riot games' style or function in this game; Riot's limited asset list is not blanket permission to use Riot IP here. See `docs/requirements.md` for the policy details.
- No third-party trademarks or copyrighted material/music without permission.
- A session stays under 3 minutes and resets cleanly for the next player; only the leaderboard, ratings and pick counts persist.
- Game rules and scoring live in `backend/src/offmeta/game.py` as pure, tested functions; the server holds the answers and the score.
- English only.
- Frontend rules: `frontend/AGENTS.md`.
