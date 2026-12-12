<div align="center">

# HELIX

**A first-person life sim aboard a working orbital station.**

[![Status](https://img.shields.io/badge/status-playable%20vertical%20slice-62e6ff?style=flat-square)](#status)
[![Engine](https://img.shields.io/badge/engine-Three.js-000000?style=flat-square)](https://threejs.org)
[![Build](https://img.shields.io/badge/build-none%20required-2ea44f?style=flat-square)](#run-it)
[![Platform](https://img.shields.io/badge/platform-browser-9dffb0?style=flat-square)](#run-it)
[![Dependencies](https://img.shields.io/badge/dependencies-zero-d97a2b?style=flat-square)](#run-it)

![HELIX — the Job Centre](shots/readme-hero.png)

</div>

HELIX is a browser game set on **Helix Station**, an orbital habitat at L2. You are not a hero. You are crew.

Pick one of **91 roles** in the Job Centre. Work a **seven-minute day**: close your duties, answer a station fault, take a break, and stand the day review. Keep the decks running and you earn a promotion. Miss the work and the station issues a warning, a demotion, or worse.

Or clock out and race the deck circuit. The station will still be there tomorrow.

---

## Why it plays differently

Most station games make you the only person who can save the world. HELIX makes you one of the people who keep it running.

- **A job, not a power fantasy.** Your role sets your pay, your duty pool and your promotion ladder. Command, engineering, hydroponics, hospitality, security, research — 15 departments, 91 posts.
- **A day has a shape.** A 420-second clock, three duties, one optional shift order and a review that pays you for the work you actually closed.
- **The station is a system.** Power, food, water, morale, security and deck condition all move. A fault posts a real job on the board, and the repair costs a real part.
- **Life is part of the shift.** Meals, rack rest, the orchard bench, the range and the race hall feed fitness, wellbeing and energy. None of it is required. All of it helps.
- **Failure is recoverable.** A poor review brings a warning or an improvement plan. You can climb back.

---

## A day on Helix

1. **Sign on at the Job Centre.** Choose a department and a post. The briefing shows the pay, the grade and the duties.
2. **Work the board.** Day one is all core work. Every later day keeps **two core duties** from your role and adds **one station rotation** from your department, the next post or the same decks.
3. **Close the hold in the green band.** Release work at the right moment for a **clean close** and a better reward.
4. **Take the optional work.** A daily **shift order** and one named **crew call** add a goal and a face to the shift. Missing a call costs nothing.
5. **Keep the station alive.** Scan a fault, find the cause, buy or carry the part, repair the fixture. The job board pays, and the deck condition improves.
6. **Stand the review.** Pay, performance, station dividend and your next step: promotion, warning or improvement plan.

---

## Screenshots

<div align="center">

**The career board — duties, shift orders, crew calls and station condition**

![Career board](shots/readme-board.png)

**The day review — pay, performance, warnings and promotion**

![Day review](shots/readme-review.png)

**Deck 7 · Promenade — the guide arrow, waypoint and field slate**

![Deck 7 Promenade](shots/readme-deck7.png)

</div>

---

## Run it

You need **Node.js 18 or newer**. There is nothing to install and nothing to build.

```bash
git clone https://github.com/Hudmebac/helix.git
cd helix
npm start
```

Open **http://127.0.0.1:4321**.

`npm start` runs a small static file server (`serve.mjs`). Any static server works — the game is plain HTML, CSS and ES modules. Opening `index.html` from the file system will not work, because the browser blocks module imports from `file://`.

The mouse is captured when you click the deck. Press **Esc** to pause and change look sensitivity, movement mode or mouse inversion. Press **M** to mute.

---

## Controls

| Input | Action |
| --- | --- |
| `W` / `S` | Walk forward and back · climb ladders |
| `A` / `D` | Strafe or turn — set in the pause menu |
| Mouse | Orbit the view · drag to turn the body |
| Wheel | Zoom the camera |
| `LMB` | Use · talk · hold for panels |
| `RMB` | Drag to turn the body |
| `LMB` + `RMB` | Hold both to run forward |
| `E` | Use · talk · hold for panels |
| `Shift` | Sprint |
| `Space` | Jump · brake the rover |
| `J` | Duties and career board |
| `R` | Life, recreation and the race complex |
| `T` | Station status |
| `L` | Deck map and directory |
| `S` | Supplies and parts store |
| `C` | Crew locker and wardrobe |
| `Tab` | Field slate — every operations screen |
| `[` / `]` | Previous and next race track |
| `1`–`9`, `0`, `-`, `=` | Call the transit lift to a deck |
| `M` | Mute station audio |
| `Esc` | Pause |

---

## The station

Fourteen areas across thirteen decks, all linked by the transit lift.

| Deck | Area | What happens there |
| --- | --- | --- |
| 1 | Arrivals | Reception, welcome arch, the first face of the station |
| 2 | Environment | Air, water and life support machinery |
| 3 | Fabrication | Machine shop and service benches |
| 4 | Engineering | Generators, power distribution and workshops |
| 5 | Hangar Bay | Docking clamps, tugs and flight operations |
| 6 | Cargo Dock | Freight lifts, pods and hazmat storage |
| 7 | Promenade | Stores, crew, EVA prep and the main thoroughfare |
| 8 | Reactor Core | The reactor, coolant loops and relays |
| 9A / 9B | Habitat Ring · Arboretum | Galley, commons, quarters and the orchard |
| 10 | Command | Operations, comms and station authority |
| 11 | Race Complex | Circuit hall, pit lane and the paddock |
| 12 | Observation | Long-range watch, comms array and the planet below |
| 13 | Recreation | Pulse range and the training wing |

Beyond the hull, the **port EVA hatch** opens onto a spacewalk route: mine the asteroid face, hand off cargo, sweep the blind side or scan a hull breach.

---

## Beyond the shift

- **Racing.** Three machines — the M-3 Utility rover, the Vector S-9 sprint machine and the Mule H-2 hauler — on two circuits. **Sprint** is five laps; **endurance** keeps the full distance (15 laps on the Velocity Ring, 20 on the Gauntlet) and its own record. The training gauntlet is seven pads against the clock.
- **The range.** Four guns with different rhythms and generous aim assist. Accuracy is logged.
- **The wardrobe.** Six slots, three items each, previewed on the live suit and bought with contract credits.
- **The job board.** Ten part types, a stock that moves with demand, and faults that matter to the station's systems.
- **Department trust.** Completed work earns standing, and standing unlocks field tools.

---

## Under the hood

- **Three.js** for rendering, vendored in `vendor/three.module.js`. No package manager, no bundler, no transpiler.
- **Plain ES modules** for everything else: rendering, station construction, player, NPCs, jobs, career, racing, EVA, audio and UI.
- **Procedural station.** Decks, rooms, fixtures, signage and textures are generated from data in `src/world.js`, so a new area is a data entry plus its fittings.
- **Web Audio.** All station sound is synthesised at runtime.
- **localStorage saves.** The career day, duties, rotation, clock, performance, life stats, wardrobe, records and a waiting review survive a closed tab. The briefing offers the saved day back.
- **No dependencies.** `serve.mjs` is a 40-line static server with no packages.

```text
index.html          entry point and all HUD/overlay markup
styles.css          the station's visual language
serve.mjs           static dev server
src/
  main.js           boot, Job Centre, resume flow
  game.js           the main loop and game state
  world.js          deck data, rooms, colliders and nav
  station3d.js      geometry and fixtures
  player.js         movement, camera, suit and health
  career.js         roles, duties, pay, grades, the day
  jobs.js           contracts, faults, parts and repair
  operations.js     station systems and condition
  racing.js         vehicles, circuits, range and training
  life.js           meals, rest and recreation
  eva.js            suit, oxygen and the hull route
  ui.js             HUD, boards, map and reviews
  audio.js          synthesised station sound
  wardrobe.js       crew locker items
GAME_MASTER.md      the player-first design gate and pass record
shots/              development screenshots
legacy-2d, legacy-3d earlier prototypes, kept for reference
```

---

## Design notes

The game is built against a player-first rule set in [`GAME_MASTER.md`](GAME_MASTER.md). Every gameplay change must name:

1. the player level it serves,
2. the observable problem it solves,
3. the value it adds in the next ten minutes,
4. the smallest change that tests that value,
5. the success signal that justifies keeping it,
6. what it simplifies, replaces or removes.

> Do not add features for their own sake. Do not make the game harder merely to make it longer.

The pass record in that file documents what shipped and why: session shape, first-shift briefing, save and resume, the clean band, crew calls, the station dividend, fault repair and the daily duty rotation.

---

## Status

HELIX is a **playable vertical slice**. The full day loop works: choose a role, work a shift, repair the station, take a break, stand the review and start the next day. Racing, the range, EVA, the wardrobe and the life systems are playable side content.

Known next steps:

- a player-level profile that adapts guidance, not challenge;
- a stronger consequence and reward line on every duty;
- one memorable landmark per deck;
- stronger completion feedback at the end of each task.

The station is still growing. Save data is versioned, and old saves keep working.

---

## Credits

Made by [Hudmebac](https://github.com/Hudmebac). Built with [Three.js](https://threejs.org).

This repository has no license yet.
