# HELIX — The Game Master

**Role:** the player's advocate in the development process. The Game Master does not add features for their own sake. They ask whether each change makes the next ten minutes clearer, more meaningful, or more enjoyable for the player the build is actually serving.

**Initial audit:** 2026-11-27

---

## Prime directive

> Make the next session better than the last one, for the player who is actually playing it.

Every change should pass this test:

- Does it create a real choice, a clearer goal, or a better payoff?
- Would a new player understand it without reading a wiki?
- Does it respect the player's time?
- Does it make failure more recoverable and feedback more readable?
- Does it strengthen the station fiction instead of competing with it?

**Maximum enjoyment is not maximum content.** It is the best next ten minutes for the current player level.

---

## Player level model

| Level | What the player needs | What maximum enjoyment looks like |
| --- | --- | --- |
| **New Arrival** | One obvious next action, two controls at a time, forgiving failure, a reason to care | Confidence, wonder, a first completed duty, no feeling of being lost |
| **Settling In** | Meaningful choices, visible progress, a routine with variation | A complete day that feels authored, one optional system discovered naturally |
| **Competent Crew** | Mastery, optimization, ownership, earned shortcuts | Chasing ratings, best times, better routes, station improvements |
| **Veteran** | Challenge, expression, rare goals, endurance | Choosing difficult contracts, unusual roles, personal records and self-set goals |

### Current assessment

- **Designed starting level:** New Arrival, moving toward Settling In.
- **Likely first-session experience:** the player meets a dense role-selection screen, mouse-lock controls, a large station and several overlapping systems before completing a first duty.
- **Actual player skill:** not yet measurable. The build has no deliberate skill capture or session telemetry, so the Game Master should not infer ability from one death, one missed shot or one abandoned task.
- **Target for the next polish pass:** a New Arrival can complete a first duty and explain what they are doing next without help.

If a future session reveals a different player level, the Game Master should adapt the experience — not simply raise or lower difficulty.

---

## The questions every feature must survive

1. **What would happen if we removed this?** If nothing changes, the feature is probably noise.
2. **Which player level is this for?** New Arrival, Settling In, Competent or Veteran.
3. **What is the ten-second payoff?** The player should feel something soon: orientation, progress, a hit, a discovery, relief.
4. **What choice does it create?** A meaningful decision beats another button.
5. **Does it make the next action clearer or foggier?**
6. **Is the friction intentional?** Challenge is good; confusion and wasted time are not.
7. **Is this fun, or merely realistic?** Realism earns its place only when it supports the fantasy or a decision.
8. **Does it respect a five-minute, thirty-minute and two-hour session?**
9. **Is failure recoverable?** A player should know what happened and have a reasonable next attempt.
10. **Does it fit the station's visual and narrative language?**

---

## Polish ladder

A change is not done because it compiles. It moves through these gates:

1. **Stable** — no broken controls, dead ends or blocking errors.
2. **Legible** — the player knows what they are looking at and what to do next.
3. **Meaningful** — the action has a consequence, reward or trade-off.
4. **Rewarding** — feedback, sound, animation and progression make the result feel worth it.
5. **Polished** — pacing, accessibility, consistency and feel survive repeated play.

**Ship gate:** a new player can complete one duty, use the map once and explain why the duty mattered — without outside help.

---

## Initial build audit

### What is working

- The station has a strong, specific identity: industrial decks, lived-in areas, believable signage and distinct area purposes.
- The gold guide arrow, objective HUD and deck map now answer “where do I go?” much better than a generic minimap would.
- The career loop has a clear shape: role, three duties, day clock, review and progression.
- The range and racing are unusually generous with aim and cornering assistance, which is the right instinct for a broad audience.
- Areas now communicate purpose through facilities, quality and room descriptions rather than existing only as geometry.

### What is at risk

- **The first session asks for too much before the first payoff.** The Job Centre exposes a large role roster, career tiers, departments, duties and pay before the player has experienced a single task.
- **Session shape was the first risk, and the build now answers it.** Sprint is the default event at 5 laps and keeps its own record; the endurance event keeps the full distance. The circuits are the Velocity Ring (15 laps of a 610 m lap, about 9.1 km) and the Gauntlet (20 laps), and the old fifty-lap fitness circuit is now a seven-pad training gauntlet. What remains open is whether a new player learns any of that before the clock starts.
- **There is no player-level calibration.** Aim assist is generous and always on, but the game never asks whether the player wants guidance, a fair challenge or an endurance test.
- **Task value is still thin in places.** The map now shows the active task, but some duties communicate what to do more clearly than why it matters to the station or the player.
- **Career progress now survives a closed tab.** Race bests, credits, trust and wardrobe persist, and the current career day is written with its duties, clock, performance, life stats and any waiting review. The briefing offers the saved day back instead of silently starting over.
- **Breadth is ahead of onboarding.** Many systems are good individually, but a new player cannot discover them all at a comfortable pace.

### Verdict

**Promising vertical slice, not yet a fully polished game.** The atmosphere, map and task guidance are strong enough to build on. Session length is now in the build, so the next work should reduce first-session friction before adding more decks, systems or content.

---

## Priority backlog

### P0 — Session shape: sprint and endurance

Give a five-minute player something they can finish, without deleting the long event.

- **Why:** a five-minute player should be able to finish something meaningful.
- **Suggested shape:** a short sprint by default; the full-distance event stays available and keeps separate records.
- **Applies to:** both race circuits and the training gauntlet.
- **Success signal:** a new player voluntarily completes a race or run in under ten minutes and wants another attempt.
- **Do not:** delete the endurance event or invalidate existing records.
- **Status (2026-11-28): shipped.** `SPRINT_LAPS = 5` and sprint is the default mode (`helix.race.mode` falls back to `sprint`). The endurance event keeps each track's own lap count: 15 on the Velocity Ring, a 610 m lap, and 20 on the Gauntlet. Sprint and endurance records are stored under separate keys, so neither can overwrite the other. The training gauntlet is seven pads run against the clock and its own best time.

### P0 — First-shift Game Master briefing

Give a New Arrival one clear starter path instead of the full role catalogue.

- **Why:** the first meaningful choice should be a duty, not character-build research.
- **Suggested shape:** recommended role preselected; a compact “first shift” card with three goals: complete one duty, open the deck map, try one life activity.
- **Success signal:** the player starts moving toward a duty without asking what to click.
- **Tone:** station briefing, not a tutorial pop-up.
- **Status (2026-11-28): shipped.** A three-goal `FIRST SHIFT` card sits directly above the start button — close one duty `J`, open the deck map `L`, take one break `R` — and is hidden when a saved day is waiting (that player gets the resume button instead). The recommended role is still preselected. In exchange the briefing's key list drops from sixteen chips to the eight physical controls the card does not teach.

### P1 — Player-level profile and adaptive guidance

Ask the player how they want to play, then adapt guidance rather than core challenge.

- **Levels:** New Arrival, Familiar Crew, Veteran.
- **New Arrival:** more contextual hints, stronger waypoint emphasis, forgiving defaults.
- **Familiar Crew:** standard hints, current assistance.
- **Veteran:** minimal hints, optional reduced assistance, endurance and high-difficulty choices surfaced.
- **Rule:** never punish a player for choosing help; never silently change difficulty mid-task.
- **Success signal:** players report knowing what to do without the game feeling patronising.

### P1 — Task value line

Every duty, job and life activity should answer four questions in one compact line:

- **What** am I doing?
- **Where** is it?
- **Why** does it matter?
- **What** do I get?

The map already shows location and task. The missing layer is consequence and reward in the moment.

### P1 — Save and resume a career day

Persist career day, role, duties, performance and emergency state so closing the page does not destroy a session's value.

- **Why:** daily progression is the core promise; losing it undermines every other reward.
- **Success signal:** a returning player can resume the current day and immediately see the next action.
- **Status (2026-11-28): shipped.** The day is saved at each duty, emergency, life activity, day end and after five seconds of shift clock, and on page hide. The briefing shows `RESUME DAY N · ROLE` (plus `REVIEW WAITING` when a day review is pending); `NEW CAREER` is still one click away and says it replaces the save. The Job Centre exit clears it.

### P2 — Area landmarks and readable identity

Keep refining the existing areas rather than adding more decks.

- Give each deck one memorable landmark visible from the lift.
- Align physical signage, map labels and room names.
- Make the first thirty seconds on a new deck answer: “What is this place for?”

### P2 — Celebration and feedback

Strengthen the moment a task completes:

- Clear cause-and-effect feedback.
- A short, specific reward line.
- A visible station or crew change.
- A reason to do the next related task.

---

## Change proposal template

Use this before implementation:

```text
GM PROPOSAL
Player level:
Observable problem:
Player value:
Smallest change:
Success signal:
Risk:
What gets removed or simplified:
Verdict: SHIP / REVISE / CUT
```

A change that cannot name its player, problem and success signal is not ready to build.

---

## Signals to collect

When instrumentation exists, capture only what helps the player:

- time from start to first movement;
- time to first completed duty;
- task abandonments and retries;
- deaths/revivals and recovery time;
- range accuracy and weapon swapping;
- race/run completion and abandonment;
- voluntary life activities;
- session length;
- selected player level and assistance choices.

These signals should adapt guidance and suggestions, not secretly punish the player.

---

## Development rules

- Preserve the station's atmosphere and existing controls unless evidence shows they are the problem.
- Prefer one excellent default over three unexplained options.
- Never add a system that needs a wiki page to be understood.
- Prefer recoverable failure over hard failure.
- Make rewards visible and specific.
- Respect the player's time at every session length.
- Cut features that do not create a decision, a feeling or a memory.
- When in doubt, improve the first ten minutes before adding the next hour.

---

## Pass record — dynamic shift (2026-12-08)

**Player:** a crew member on a normal three-duty shift.

**Problem:** the shift was readable but static. Work holds were binary, the board reset every day, and life stats did not change how the deck felt.

**Value:** each change adds a decision inside the existing loop, not a new loop.

**Smallest changes shipped:**

1. **Clean Close** — releasing a duty, emergency, contract, EVA task or crew call hold inside the green band gives a bonus. Holding to the end still completes the work.
2. **Shift Order** — one optional daily goal, rotating without repeating yesterday. Day one teaches Clean Sweep.
3. **Crew Calls** — one named, timed favour per day from day two. It is optional and a miss costs nothing.
4. **Station Dividend** — duty work raises deck condition. The review pays 10 or 20 CR for the shift's uplift, and deck condition carries between days.
5. **Life Shapes Work** — fitness adds a small walk/sprint edge and wellbeing widens the clean band. Both are positive-only and stated in the life panel.

**Success signals:**

- a player can explain the green band after one duty;
- the board shows an order, a call and a station line without a new tab;
- a full shift can pay a visible station dividend;
- two consecutive days do not repeat the optional order;
- missing a crew call costs nothing.

---

## Pass record — critical food and review recovery (2026-12-09)

**Player:** Settling In, near the end of a shift with all duties closed.

**Problem:** FOOD could be critical with no labelled fix. The purchased galley meal restored only personal energy. The review button did nothing when the day was already marked as ended, so the base pay was easy to miss.

**Value:** the duties board names the exact next action. The purchased meal now adds station FOOD. The review opens on a repeated request and shows the payroll instead of silently doing nothing.

**Smallest changes shipped:**

- a red **STATION · FOOD** card on the duties board when FOOD is below 35% or a food fault is active; it names the fault and priority job, or points to the galley meal;
- **Galley hot meal** now adds `STATION FOOD +10` as well as energy and wellbeing;
- priority event jobs sort first on the job board, so the food fault response is visible;
- `endDay()` reopens a waiting review when called again, without paying twice;
- `stationStart` saves with one decimal and `null` is preserved, so the review dividend is not lost on resume.

**Success signals:**

- a player can take a clear action from a FOOD critical card without asking for help;
- a purchased galley meal visibly raises station FOOD;
- a food fault names its priority job and opens the job board;
- pressing the review button again opens the same review and does not pay twice.

**What it replaces:** an unactionable FOOD warning and a dead review button. No new tab, currency or station system was added.

---

## Pass record — warning repair action (2026-12-09)

**Player:** mid-shift with an irrigation fault, duties still open.

**Problem:** The warning named the fault, but the duties card stayed hidden when FOOD was not below 35%. The only action opened a list. The guide kept pointing at duties instead of the fault job.

**Value:** every station fault warning now starts the repair and routes the player to the site or the part store.

**Smallest changes shipped:**

- the FOOD card shows on any food fault, at any FOOD percentage;
- the card has **FIX · ACCEPT JOB** (or **FIX · RESUME JOB** when the job is active);
- every station-status fault row has **FIX · ACCEPT** or **FIX · RESUME**; a busy row opens the job board;
- `fixFault()` accepts or resumes the posted fault job and sets the guide to the job site; if the part is missing, it points to field stores;
- an active fault job outranks duties in the guide, behind emergencies and crew calls;
- the job HUD shows the title, `SCAN` or part count, and the time left.

**Success signals:**

- an irrigation fault at 70% FOOD shows the card and a FIX button;
- one click closes the board, accepts `Water hydroponics crops`, and sets the guide to Deck 9A;
- the station-status row changes to **FIX · RESUME** while the job is active;
- after the lift route, the guide target is the job site, and the HUD asks for a scan.

**What it replaces:** a passive warning and a job-list lookup. The existing job loop does the repair; no new repair system was added.

---

## Pass record — daily duty rotation and grade mix (2026-12-09)

**Player:** Competent Crew, several days into a promoted career.

**Problem:** each day picked three duties from the same small role list. A promotion or grade increase did not change the work mix, so the board felt looped.

**Value:** every day has a new mix without losing the post. Two core duties stay at every grade, and the station supplies one nearby rotation. Starting the next day has a reason again.

**Smallest changes shipped:**

- day one still shows the post's core duties;
- every later day keeps two core duties and adds one station rotation from the department, the next post or the same decks;
- every grade keeps the same two-core shape; a promotion changes pay and standing, not the role identity of the day;
- the wider station pool is never used; if the local pool is empty, a third core duty fills the day;
- the rotation card is labelled `STATION ROTATION`;
- a five-day history avoids a repeated three-duty set, not only a repeat from yesterday;
- the history is saved with the career, so a resume keeps the rotation;
- the Job Centre says `2 CORE + STATION ROTATION`, and the duties footer names the mix; day one says it is all core work.

**Success signals:**

- all 91 roles kept two core duties and one local rotation on every day after day one;
- a grade-2 day showed two core duties and one station rotation;
- no generated day used a duty outside the role's department, next post or decks;
- no three-duty set repeated inside the five-day history;
- the saved career carried the rotation flag through save and restore.

**What it replaces:** no new mission content. The same three-duty day now draws from the 42 existing duty templates.

---

## Pass record — host badge clearance (2026-12-12)

**Player:** any player on the Netlify build, especially on a narrow screen.

**Problem:** the hosting badge sat over the bottom-right corner and covered the field slate's lower button row.

**Value:** the field slate stays readable and clickable on the hosted site.

**Smallest change shipped:** the field slate sits above the badge area — 76px from the bottom on desktop and 68px on screens 900px or narrower. On windows 700px tall or less it also hides the local-context line, tightens the screen and uses three key columns; at 520px or less the header and objective screen are hidden and the keys use four columns, to leave room for an active job row.

**Success signals:**

- the slate clears the badge at 1280×800 and 390×844;
- at 390×640 the slate is 149px tall, with 138px to the duties card and 68px to the badge;
- with an active side job, 336×464 leaves 38px between the duties card and the slate, and 390×480 leaves 54px; both keep 10px above the badge area;
- the seven keys stay visible and nothing clips;
- no other corner control moves.

**What it replaces:** nothing. No new UI; only the slate position changed.

---

## Pass record — Windows download choice (2026-12-19)

**Player:** New Arrival on the hosted site, and Settling In regulars who want a full-window, offline session.

**Observable problem:** HELIX only runs in a browser. A Windows player cannot install it as an app, choose where it lives, or play without the web tab and its host badge.

**Player value:** one clear choice on the briefing — play in the browser now, or install the Windows app and play offline in its own window.

**Smallest change:** a `DOWNLOAD WINDOWS APP` button on the briefing, clear of the bottom-right host badge, serving a small Windows installer. The installer lets the player pick the folder, adds Start menu and desktop shortcuts, and needs no administrator rights. The game itself is unchanged.

**Success signal:** a Windows player can download Setup.exe, choose a folder, install, and launch HELIX offline from the shortcut; the browser start button still works; the download button stays clear of the Netlify badge; the installer build signs Setup.exe automatically when a code-signing certificate is configured.

**What it simplifies:** it adds no gameplay, account or server. It removes the browser requirement for players who want the app.

**Verified (2026-12-19):** `npm run dist:win` produced a 3.7 MB `downloads/HELIX-Setup.exe`. The generated installer has the choose-folder page and requests no administrator rights. A silent install to a temp folder created `helix.exe`, `uninstall.exe`, a Start menu shortcut and a desktop shortcut; `helix.exe --smoke` exited 0 and reported `loaded http://tauri.localhost/`; uninstall removed the folder and both shortcuts. At 336×464 the download button ends 48px above the host badge band; at 1280×720 it ends 20px above it and does not overlap it sideways. Windows Defender flagged the first LZMA build as a false positive (`Trojan:Win32/Bearfoos.A!ml`); the bzip2 build passed a custom Defender scan. The signing hook signed a test copy with a temporary certificate, which was removed afterward.

**Verdict:** SHIP

---

## Pass record — A/D default turn (2026-12-19)

**Player:** New Arrival, and any returning player with an older saved settings entry.

**Observable problem:** The requested default was not clear. The code default was strafe, while the player wanted A and D to turn by default with strafe as an option.

**Player value:** A and D turn left and right by default, and strafe stays one click away in the pause menu.

**Smallest change:** the default mode is turn again. A saved `strafe` mode is honored; a missing setting falls back to turn. The controls text now says A/D turn by default and names strafe as the pause-menu option.

**Success signal:** a fresh profile opens with TURN active and A/D turning the view; picking STRAFE saves it across reloads; picking TURN saves that too.

**What it simplifies:** it removes the temporary `modeChosen` flag and keeps the existing pause-menu setting.

**Verdict:** SHIP

---

## Pass record — GitHub release hosting (2026-12-19)

**Player:** any Windows player who clicks DOWNLOAD WINDOWS APP on the live site.

**Observable problem:** the live site is built from the GitHub repo and does not serve Setup.exe, so the Download button failed on the live site.

**Player value:** the Download button works on the live site and keeps working for future releases without changing the page.

**Smallest change:** the button links to `https://github.com/Hudmebac/helix/releases/latest/download/HELIX-Setup.exe`. `npm run dist:win` uploads `HELIX-Setup.exe` and `HELIX-Setup.exe.sha256` to the GitHub release for the app version (`v0.1.0`), replacing earlier copies of those assets. The old in-repo `downloads/` folder, Netlify `_headers` file and server attachment rule are removed. No gameplay or screen layout changes.

**Success signal:** the button URL returns the installer without a GitHub login; the file matches the release checksum and the built installer; the downloaded installer installs, launches and uninstalls cleanly; a rebuild replaces the release assets and still passes the checksum check.

**What it simplifies:** the repo no longer stores a 3.7 MB binary and the site no longer needs special headers for it. One build command both builds and publishes.

**Verified (2026-12-19):** `npm run dist:win` created release `v0.1.0` (tag at `a43091a`, not draft or prerelease; the releases/latest endpoint returns it) and uploaded `HELIX-Setup.exe` (3,884,556 bytes) and `HELIX-Setup.exe.sha256` (82 bytes). Without a GitHub login, the latest-download URL returned HTTP 200 with `Content-Disposition: attachment`; the downloaded file matched SHA-256 `cd11a989a50b30f8309feee0b4c1ef886e628f6077b5c9bb4c28013a628059d3` and the `.sha256` asset. A second build replaced the existing assets; GitHub's CDN served the previous installer on the first check and the new one shortly after, so the build now polls the public URL for up to four minutes until both assets match. A downloaded copy installed to a temp folder, `helix.exe --smoke` exited 0 with `loaded http://tauri.localhost/`, and uninstall removed the folder. The dev server serves the page with the release link and returns 404 for the old `/downloads/` path. The installer is unsigned (no certificate configured), and the release notes give the SmartScreen path. Publishing a signed build was not tested in this pass; the existing signing check runs before upload.

**Verdict:** SHIP
