# Handoff

## Goal

Turn the GTA-style driving run on these streets into Rainy Corner's loop: **you owe Sal $2,500, so you work the night** — take the jobs he hands over, carry the bag across a rain-wet city, keep the heat down, and clear the debt before the police or the car ends the run. The bank vault pays a fat slice ($900) but never the whole debt on its own; the bag jobs (from $600, each one after pays more) are the way the debt is meant to fall.

## Deployment (standing rule)

- The public site is **https://ziyans2022.github.io/neon-streets/** — GitHub Pages serving the root of `main` of the public repository `ziyans2022/neon-streets` (remote `origin`), enabled once by the user in the repository's Settings → Pages ("Deploy from a branch", main / root).
- **Every feature update ends with a commit and a push to `main`.** Pages picks the new commit up in a minute or two and the site updates by itself; there is no second publish step and nothing else to configure.
- The FreeMilk preview (`publish_preview`) is separate and stays for testing in the app; pushing to GitHub is what the public link serves.
- Check the site with a fresh private tab — the game URL is heavily cached by browsers.
- Do **not** re-add `.github/workflows/deploy.yml`: its runner token cannot enable Pages ("Resource not accessible by integration") and it only fails the build. Branch-based deploys need no workflow.

## Phase

Vertical slice complete and public. The debt/job loop, on-foot play (walk, aim, fire, officers), fares, deliveries, bank, spray shop, weather, day/night and the second district are all in. The open work is balance and polish — the roadmap at the bottom of the chat holds what is next.

## Latest work

- Rain-wet street art pass: crosswalks, two amber streetlamps and puddle streaks at the starting junction, tinted roof textures baked for both renderers, lit stone entrances on both banks, and soft twin headlamps drawn below the job markers. Existing city geometry and bank interaction points are reused.
- Sal's corner store drawn on the block at `SAL_COL`/`SAL_ROW`, with its awning, lit window and name plate, and a paper bag waiting on the pavement beside the door.
- Job loop: drive to the bag (`PICK UP · PAPER BAG, ON THE CORNER`) → the drop-off is marked across the city (`DELIVER · $N OFF WHAT YOU OWE`) → handing it over pays the debt and pays a little more each time.
- `pay(amount)` routes every earning (cash bundles, fares, food, the bank vault, jobs) into the takings **and off the debt**; the debt reaching zero ends the run as a win ("Off the hook · Sal lets you go") with the cash sound instead of the bust.
- HUD reworked to Rainy Corner's read: big amber takings, `OWED TO SAL $1,500` under them, labelled `HEALTH` and `HEAT` rows (heat as six segments, blue→orange→red), `GPS ### M` under the map and a gold chevron with metres floating on the street ahead of the car.
- Start screen names the goal in words.
- Depth pass (3D look): the city is drawn as a street seen from a little above and to the south-east rather than straight down. Every block is now a box in `blockBox()`: the roof sits inset from the south and east kerbs (`STREET_LIFT`), its two walls fall away to the pavement in the paint with the light off it (`wallTone`), a lit sliver runs along the north and west sides, and the block throws a soft shadow across the pavement and road (`SHADOW_DROP`), all on one static layer at depth -14. The neon traces the inset roof, and the window lights sit on it.
- Every vehicle casts its own shadow (`drawCarShadows`, layer at depth -13): the player, the parked car, the traffic fleet, the police, the rival and the courier, drawn each frame, rotated with the car and only inside the view, so a car reads as standing off the road rather than painted on it.
- Physics is untouched: the body the car stops at is still the footprint, and nothing but the shadow is drawn outside it, so no block can hide a car beside it.
- The run is a finite state machine (`src/fsm.js`): Loading (the world is built) → Ready (start screen) → Playing ⇄ Paused → Settlement (the end card). Every state write goes through `GameScene`'s `state` accessor, and `RunFlow.enter()` drops and logs a move the table does not allow. A restart from the pause screen or the end card goes back through Loading, and `restartRun` (Paused → Loading) and `tryRestart` (Settlement → Loading) are the only ways back.

## State machine notes

- The five states are named in one table only. Sheets drawn over a screen (the past-runs sheet, the home garage, the pause overlay) are screens inside Ready, Playing or Settlement, not run states: no sixth state is added for them.
- An ad, a fatality animation or a tutorial is added as a state in that table with its own edges (e.g. Paused → Ad → Playing), never as a flag beside the state.

## Important files

- `src/scenes/GameScene.js` — the whole game: world, driving, police/heat, jobs, HUD, input, end card.
- `src/fsm.js` — the run's states and its table of transitions; the only place either is written.
- `src/textures.js`, `src/icons.js`, `src/audio.js`, `src/haptics.js`, `src/best.js`.
- `.codex/skills/` — `gamestudio` (workflow, handoff, FSM rules) plus the installed `awesome-gamedev-agent-skills` set: `router` first, then `phaser-core` / `phaser-arcade-physics`, and the discipline/genre skill the task triggers. Read the router before writing code on any game task; it names the minimal set.

## Exact verification

No terminal here. Publish the preview and check: the bag and ring beside Sal's door; the prompt at the bottom left; `GPS` counting under the map; the chevron turning toward the job; the debt dropping as cash/income arrives; the win card at $0 owed.
Then walk the machine: tap to start (Ready → Playing), P or Esc to pause and again to resume (Playing ⇄ Paused), R on the pause screen restarts (Paused → Loading → Playing), bust or wreck ends the run (Playing → Settlement), and Space/R on the end card restarts (Settlement → Loading). A dropped tap on a screen that is not playing must never pause or reset the run.

## Risks

- HUD is dense on a narrow phone: takings, debt, nitro, health, heat share the top-left column; the prompt box is capped to stay clear of the minimap.
- On-scene graphics are painted in code, so Sal's store sits over a randomly subdivided block.
- Pay is centralised in `pay()`: any new earning must call it, not `this.cash += …`.

## Next safest task

On-foot play in the Rainy Corner manner: exit the car (key + touch button), walk, aim and shoot with the pointer, take rags/ragdolls and want-level consequences, then get back in.
