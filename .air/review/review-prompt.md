# Review guidelines

Check every change against the `AGENTS.md` files and `docs/requirements.md`. Flag:

- Game assets without a recorded source and license; Riot IP or close imitations of Riot games' style or function in this game. Do not treat Riot's limited asset list as blanket permission; see `docs/requirements.md`.
- Third-party trademarks or copyrighted material/music in the game or demo video without permission.
- A session longer than 3 minutes, or state kept between sessions other than the leaderboard.
- Game rules or scoring inside Phaser scenes or React components instead of plain, tested TypeScript modules.
- Text that is not in English.

List real problems first, each with the file, the line and a suggested fix. Keep the review short.
