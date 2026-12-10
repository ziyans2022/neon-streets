# Neon Streets

A top-down street chase game for the phone and the desktop, built with
Phaser 4 and served as plain HTML, CSS and JavaScript — no build step.

Play it at https://ziyans2022.github.io/neon-streets/ — GitHub Pages serves
the root of `main`, so pushing to this repository updates the site on its own.

## How a night works

You owe Sal **$2,500**, and the night ends when the debt is clear ("Off the
hook — Sal lets you go"), when the police make the catch ("Busted"), or when
the car gives up ("Wrecked").

- **Sal's bag jobs are the main road.** A paper bag waits beside his door on a
  green ring: drive onto the ring to take it, follow the green arrow and the GPS
  metres to the violet ring of the drop-off. The first job pays $600, and every
  job after pays $300 more — three in a row clear the debt on their own.
- **Pickups, near misses and drifts are pocket money.** Cash bundles dot the
  streets ($100 a bundle, a ×5 combo within two seconds of the last one),
  passing a civilian car close without touching it pays $40, and a long slide
  at speed pays while it is held.
- **The bank vault is a fat slice, never the whole debt.** Stop at the vault
  door for six seconds and it pays $900 — and calls the entire police force
  while you sit there.
- **Taxi fares and food deliveries are the side work.** A fare pays $400 plus
  a tip that shrinks second by second, and a clean ride (no damage on the way)
  adds a bonus. Food is collected from a restaurant and delivered across the
  city: hot food pays full, late food half, cold food the box fee alone. A
  rival driver races you for both jobs.
- **The spray shop clears every star for $500**, then shuts for twenty
  seconds. Ordinary garages hide the car for a moment and mend part of the
  damage; your own garage at the bottom corner also swaps cars, repaints them
  and repairs fully.

## Perk cards: the night's roguelike

Every bag delivered freezes the street and offers a choice of three upgrade
cards — tap one, or press 1 / 2 / 3. The perk lasts exactly this night and is
gone when the run ends; the next bag offers the choice again.

- **NITRO TANK** — the tank burns 30% slower and refills 40% faster.
- **TYRE ARMOUR** — every bite of damage comes in half; picking it again
  stacks, down to a floor of a quarter.
- **WIDE DRIFT** — the drift meter fills much faster; two picks approach
  triple speed.

## The police

The first car comes out at thirty seconds, and one more joins every twenty
seconds after that. Stars fall off on their own while nothing can see the
car; the spray shop clears them at once. At three stars a helicopter shadows
you with a searchlight; at four and five the police park roadblocks, lay
spike strips and try the pit manoeuvre. Hide in a garage and the heat comes
down a notch.

## On foot

F (or the door button) steps out of the car. Walk with the stick or arrows,
aim with the pointer, fire with Space (Q reloads) — eight rounds to a
magazine. A police car that comes up on a figure sends an officer after it:
outwalk him round the corners, or get back in any car standing nearby (E, or
the swap button) and drive.

## Controls

- **Desktop:** WASD or arrows to drive · SPACE handbrake · SHIFT nitro ·
  E swap car · F get out / get in · Q reload · N radio station ·
  M mute · P pause · R restart
- **Touch:** a stick to drive, and a band of buttons — boost (fire on foot),
  horn, door, swap. The horn clears pedestrians off the nose of the car.

Everything is kept on the device: the all-time best, the last eight runs
(book button on the start screen), the chosen car and its paint, the radio
station, and the day's one challenge with its checkbox.
