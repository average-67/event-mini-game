# Plan

How we build it, derived from `docs/requirements.md`. Junie drafts the approach and phases; we review them in a pull request.

## Key choices

- **Stack.** React + Phaser 4 + TypeScript + Vite: Phaser runs the gameplay, React the menus, HUD and leaderboard.
- **Leaderboard.** Stored in the browser (IndexedDB) and shown live in a second window, so the booth works without Wi-Fi.
- **Hosted demo.** The built game is published as a static site for judges; the booth runs the same build offline.

## Approach

Build a short, replayable, mouse-only aim and reaction challenge with original abstract visuals. Keep deterministic round rules and scoring in plain TypeScript modules that do not depend on React or Phaser; use Phaser for gameplay and React for the menu, HUD, results and leaderboard. Make the round easy to understand without a tutorial, finish in under three minutes, and discard all player/session state when it ends or restarts.

Keep the game and leaderboard in the browser: store only leaderboard entries in IndexedDB, and show them in a second same-origin window with live updates. Do not require accounts, external data or a network connection for booth play. Serve the same static build locally for offline events and host a judge-accessible copy. Record the source and license for every asset, and validate rules/scoring, repeat play, offline operation and submission materials against the requirements.

## Phases

### 1. MVP — Complete playable loop

Deliver a polished single-player aim/reaction round: start screen, mouse-only gameplay, timer and score HUD, clear results screen and immediate replay. Rules and scoring are plain TypeScript and independently testable; all player state resets between rounds.

**Requirements covered:** `requirements.md` — What to Build; Core Capabilities (Be Fast & Engaging, Be Intuitive & Accessible, Booth-Ready, Thematic Inspiration); What Judges Look For (complete playable loop and repeated booth use). `AGENTS.md` — under-three-minute mouse-only sessions, clean resets, testable TypeScript rules/scoring and original assets.

### 2. Next-level booth features — Offline local leaderboard

Persist scores in IndexedDB and display the daily leaderboard live in a second same-origin window. Keep the game and leaderboard usable without Wi-Fi, and verify stability during sustained back-to-back sessions.

**Requirements covered:** `requirements.md` — Taking it to the next level (showcase a useful gamer skill and local live leaderboard); Core Capabilities (Booth-Ready); What Judges Look For (reliable repeated use). `AGENTS.md` — only the leaderboard persists between players.

### 3. Release and submission readiness

Publish the static build for judges and document how to run it locally for an offline booth. Complete the public repository, license and English submission materials; produce a compliant demo video and keep the hosted game available through judging.

**Requirements covered:** `requirements.md` — What to Submit (public source repository, open-source license, working judge-accessible build, feature/tool description, methodology and demo video); Key dates (availability through judging); original-assets and video restrictions. The optional Best AI-Powered Workflow Story may be completed if time allows.
