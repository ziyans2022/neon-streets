# AGENTS.md

Before any game-related task in this project (design, gameplay, combat, levels, economy, UI/HUD,
assets, saves, performance, release, long-running handoff, repeated bugs), load the `gamestudio`
skill at `.codex/skills/gamestudio/SKILL.md` first and follow it. Do not wait to be asked for
`$gamestudio`.

Load only the `references/` files the current task triggers. Engine rules of the Phaser 4 game
template (zero-build, no vendor/ edits, haptics via set_haptic) still take priority.

Then load the router at `.codex/skills/router/SKILL.md` (`awesome-gamedev-agent-skills`, installed
here): it detects the engine, classifies the task and names the minimal skills to read before
writing code. This game is Phaser 4, so that is `phaser-core`, plus `phaser-arcade-physics` for
bodies, velocity, gravity, colliders, groups and bullet pools, and the discipline/genre skill the
task triggers (e.g. `game-ui-ux` for HUD layout, `game-feel` for juice, `save-systems` for best
scores). Do not wait to be asked for `$router`.


The run is a finite state machine (`Loading → Ready → Playing → Paused →
Settlement`). The table lives in `src/fsm.js` and `GameScene` reaches it only
through its `state` accessor: never assign or compare the state anywhere else
without `STATE`. An ad, a death or a restart is a transition in that table.
