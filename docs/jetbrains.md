# JetBrains tools

How we used JetBrains tools, with evidence. The Tools table becomes the Tooling Explanation on Devpost; the Log becomes `AI_SHOWCASE.md` for the Best AI-Powered Workflow Story bonus prize.

## Tools

| Tool | Used for | Highlights |
| -- | -- | -- |
| Junie | code review and fixes; server parts of teams and the eye test | its review found that the wolves could be worked out from the run id |
| PyCharm | inspections of the Python, TypeScript and CSS code | nothing to fix |
| WebStorm | inspections of the React and CSS code | a colour that was used but defined nowhere |
| JetBrains Air | not used yet; the review checklist is ready |  |
| AI Assistant | not used yet; the project rules are ready |  |

Highlights link to the best Log rows, pull requests or screenshots.

## Evidence in this repository

| Where | What it shows |
| -- | -- |
| `.idea/` | shared run configurations and inspection profiles |
| `.air/review/review-prompt.md` | the checklist for Air code review |
| `.junie/rules/project.md` | Junie rules: commit and pull request attribution, tasks, this Log |
| `.aiassistant/rules/` | AI Assistant project rules |
| `AGENTS.md`, `frontend/AGENTS.md` | guidelines that Junie and Air agents follow |
| `docs/plan.md`, `docs/tasks.md` | the spec-driven workflow JetBrains recommends for Junie |
| Commits | `git log --grep "Co-authored-by: Junie"` and `git log --grep "Assisted-by:"` |
| Pull requests | the JetBrains tools ticked in each description |
| `CHANGELOG.md` | the assisting tool next to each change |
| `docs/img/` | screenshots, named `YYYY-MM-DD-tool-topic.png` |

## Log

One row per notable session, newest at the bottom. Keep cells short; details belong in the pull request.

| Date | Who | Tool | Task | What it did | Kept or changed | Evidence |
| -- | -- | -- | -- | -- | -- | -- |
| 2026-11-29 | Junie | Junie | Draft plan and task checklist | Read project guidance and requirements; drafted the phased approach and checkable tasks | Pending developer review | `docs/plan.md`, `docs/tasks.md` |
| 2026-11-29 | Junie | Junie | Review Riot asset rules | Compared Riot General Policies with hackathon asset and video requirements; clarified restrictions for this game | Pending developer review | `docs/requirements.md`, `AGENTS.md`, `.air/review/review-prompt.md` |
| 2026-12-29 | Claude Code | Junie | Review of the whole game | Four findings: the wolves could be worked out from the run id, the browser reports its own aim, the time left was hidden from screen readers, typed words and finished runs stay in the database | First and third fixed; the aim is a known limit (`docs/game.md`); words are kept without a player, to learn missing names | the two fixes below |
| 2026-12-29 | Claude Code | Junie | Fix: a secret seed for every run | Drew the calls from a secret kept on the server, with a test | Kept as written | `git log --grep "per-run call seeds"` |
| 2026-12-29 | Claude Code | Junie | Server part of "play for a team" | Teams from a pack, a check at the start, a new column that old files get when opened, three tests | Kept as written | `git log --grep "support team runs"` |
| 2026-12-29 | Claude Code | Junie | Fix: time left for screen readers | Made the clock a progress bar with a name and steps of ten | Kept, but the bar keeps its height after a call | `git log --grep "screen reader"` |
| 2026-12-29 | Claude Code | Junie | Review of the new animations | One finding: with reduced motion the cards still waited up to 0.3 s before they showed | Fixed by hand | `frontend/src/index.css` |
| 2026-12-29 | Claude Code | PyCharm 2026.3 | Inspections over its tool server | Type hints and style notes in the backend, five font notes in the CSS, none in the TypeScript | Read one by one, no bug among them, nothing changed | this row |
| 2026-12-29 | Claude Code | Junie | Server part of the eye test | Draws seven different pictures, makes the shades and names, scores them, keeps the real picture back until the shot; five tests | Kept, but the picture folder was wrong and is fixed | `git log --grep "eye test with colours"` |
| 2026-12-29 | Claude Code | WebStorm 2026.3 | Inspections of the browser code over its tool server | One error: the red of a missed target used a colour that was defined nowhere. Five font notes | Fixed, together with a clash seen in our own screenshots: a hit and a miss were both red in the shooter, so a hit is green there now. The font notes are wrong, the fonts have a fallback | `frontend/src/index.css` |
| 2026-12-29 | Claude Code | Junie | Server part of ten skills | A mode that takes ten marks at once, refuses runs that are too fast, brings three picture questions and lets a pack ask its own; five tests | Kept as written | `git log --grep "ten skill drills"` |
