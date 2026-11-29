# JetBrains tools

How we used JetBrains tools, with evidence. The Tools table becomes the Tooling Explanation on Devpost; the Log becomes `AI_SHOWCASE.md` for the Best AI-Powered Workflow Story bonus prize.

## Tools

| Tool | Used for | Highlights |
| -- | -- | -- |
| Rider or WebStorm | the game; the organizers recommend Rider |  |
| JetBrains Air | agent tasks and agentic code review |  |
| Junie | coding agent |  |
| AI Assistant | chat, inline help and commit messages |  |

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
