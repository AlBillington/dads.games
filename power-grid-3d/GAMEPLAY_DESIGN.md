# Power Grid 3D — Gameplay Design Plan

Planning document only — nothing here is implemented. Written to reconcile
every mechanic the user asked for (money/rates, customer sentiment,
blackout/reliability, maintenance crews, redundancy, a bridge-builder-style
build→test→retry loop, competing power technologies, a pollution cap,
plant aging, and a net-zero deadline) into **one** coherent loop, not a pile
of disconnected minigames bolted onto the existing sandbox.

## The core tension the whole design hangs on

Bridge-builder games and tycoon games want different things from the
player. A bridge builder is a **puzzle**: build once, run the test, it
either holds or it doesn't, retry with a fix. A tycoon is a **management
loop**: continuous small decisions (rates, staffing) accumulating consequence
over time. The user correctly flagged that these pull against each other —
continuous rate-tweaking doesn't fit a discrete pass/fail test.

The resolution: **make "the test" a whole era of years, not one instant**,
and make rate-setting a decision you make *before* that test, not during it.
That turns "build it, run it through the tests of days, retry if it fails"
into the natural shape of a management sim, without either side losing what
makes it work:

- Bridge-builder side keeps: a discrete build phase, a discrete test phase
  you watch play out, clear pass/fail, retry-the-attempt-not-the-campaign
  when you fail.
- Tycoon side keeps: money, rates, sentiment, and aging all carrying real
  weight — they just get decided at checkpoints instead of fiddled with
  every tick.

## Campaign structure: eras, not levels

The campaign spans a fixed run of years (e.g. 25) toward a net-zero
deadline, broken into **eras** (e.g. 5 eras of 5 years each). Each era is
one bridge-builder "level":

1. **Briefing.** Show the inherited grid (aging legacy plants included —
   see below), this era's emissions cap (tighter than the last — the
   ratchet toward net zero), the demand forecast (town keeps growing —
   ties directly into the existing block/zoning system: a new residential
   or industrial block can literally unlock on the map), the budget
   available, and this era's scripted stress (a heat wave, a storm that's
   going to take out a specific line, etc. — telegraphed in advance, like
   a bridge builder tells you the truck weight before you build).
2. **Build phase.** Spend the budget: new plants (pick a technology — see
   below), lines/transformers (redundancy is a *design* decision here, not
   a passive stat), retire or patch aging plants, hire maintenance crews,
   and set this era's rate. This is the only point rates change — one
   deliberate decision with consequences you'll watch unfold, not a slider
   you nudge every in-game hour.
3. **Test phase.** Time compresses and plays out — day/night demand curves
   (already built), seasonal swings, the scripted stress event(s), and the
   existing load-flow solver running continuously. The player *watches*
   congestion colors climb during the heat wave and finds out whether their
   redundancy holds. This is the "trucks roll across the bridge" moment.
4. **Report card.** Emissions vs. cap, profit/loss, blackout incidents (if
   any) and their severity, and the sentiment swing. Hard failures
   (bankruptcy, blackout severe enough to cascade, sentiment below the
   "voted out" line) mean **retry this era** with the same budget you
   started it with — bridge-builder-style, no punishment beyond redoing
   the level. A pass carries the grid, its age, the town's growth, and
   your finances into the next era.
5. **Campaign win**: reach the final era's deadline with emissions at/near
   zero, having passed every era along the way (or held a "career health"
   score high enough — see Failure vs. difficulty, below).

This is where the "cost of power is a factor, without it being a
continuous tycoon slider" concern resolves itself: rates are exactly one of
the load conditions you're designing for, evaluated once per era, exactly
like a bridge builder's truck weight.

## Money & rates

- **Revenue** = rate × demand actually served (not demand *requested* —
  brownouts/blackouts directly cost you revenue, not just sentiment,
  which is an honest way to make reliability matter financially without a
  separate bolted-on penalty number).
- **Costs**: capital cost (building/upgrading), fixed O&M (scales with
  maintenance crew count — see below), fuel cost (technology-dependent,
  scales with actual generation, not capacity), and emissions fines if you
  blow the cap (see Pollution cap).
- Running a deficit through an era is itself a failure condition
  (bankruptcy), which is the natural budget constraint the bridge-builder
  framing needs.

## Customer sentiment ("voted out")

A single approval meter, moved by three inputs evaluated at era's end:

- **Price fairness**: your rate vs. a rising regional benchmark (people
  expect prices to track inflation/fuel costs somewhat — punish being an
  outlier, not just being non-zero).
- **Reliability**: blackout frequency × duration × how many customers were
  affected, weighted (a factory going dark for an hour matters less than a
  hospital-weighted critical load doing the same — see below).
- **Environmental performance**: a "green premium" — a segment of
  customers that tolerates higher rates if your generation mix is clean,
  which is what makes going clean *politically* survivable even though
  it's more expensive, mirroring the real trade-off.

Approval below a threshold at era's end = voted out = game over for the
run (not just era retry — this is the campaign-level "you failed as
management" condition, distinct from a single bad era).

## Reliability, blackouts, redundancy, and maintenance crews

This is the part that needs the *least* new machinery — it's mostly a
consequence layer on top of the load-flow solver that already exists.

- **Overload already exists** (capacity/congestion coloring). Extend it so
  sustained overload past 100% has a chance per tick to trip the line/
  transformer offline, not just render red.
- **Outage propagation is exactly what the solver already does.** Take an
  edge out of the graph and re-solve — if the remaining network can't
  reach a consumer, that's a blackout for it. **N-1 contingency** (the
  real industry standard: the grid must survive any single element
  failing) becomes a concrete, teachable design goal: build a second path
  before the storm hits, or watch a whole zone go dark when the one line
  serving it trips.
- **Maintenance crews** are an ongoing cost that reduces two things: the
  *chance* an aging/stressed element fails at all, and the *repair time*
  once something does fail (which directly controls blackout duration,
  which directly controls the sentiment/revenue hit). More crews = a real,
  legible insurance policy, not a flat tax.
- **Critical loads**: designate some consumers (a hospital-equivalent
  building) as high blackout-penalty — gives redundancy planning a clear
  "protect this first" priority instead of uniform risk everywhere.

## Power technology roster

Each plant type gets a real, distinct stat block so "which technology"
is a genuine strategic choice, not a reskin:

| Type | Capital | Fuel cost | Emissions | Character |
|---|---|---|---|---|
| Coal | low | low | very high | cheap baseload, dirtiest, what you inherit |
| Gas | medium | medium | high | fast-ramping — good for covering demand *spikes* the existing time-of-day curves already produce |
| Nuclear | very high | very low | ~zero | best clean baseload, slow to build, a sentiment wildcard (public anxiety — realistic and adds flavor risk) |
| Wind / Solar | low–medium | ~zero | zero | cheap and clean but **intermittent** — this plugs directly into the existing time-of-day demand-curve system: give generation its own curve (solar = zero at night) so renewables *mechanically* require overbuilding or storage, not just a lore reason to add batteries |
| Hydro | medium | ~zero | zero | clean baseload, but scarce — only a couple of valid sites on the map, so it can't be the whole answer |
| Battery storage | medium | n/a | zero | not generation — charges on surplus, discharges on gaps, the tool that actually makes a wind/solar-heavy grid work, exactly like the real grid |

Intermittency being a direct extension of the demand-curve machinery that
already exists is the single best piece of a system reuse in this whole
plan — it means "renewables are unreliable without backup" is something
the player *discovers by watching the sim*, not something a tooltip tells
them.

## Pollution cap & the net-zero arc

- Each era has an emissions ceiling, tightening on a schedule toward the
  final era's near-zero target — this is what actually dramatizes "what a
  clean grid transition looks like": early eras are coal-forgiving, later
  eras structurally force retirement/replacement.
- Exceeding the cap is a fine (budget hit) at minimum; blowing it badly
  could be a hard era failure at higher difficulty — worth keeping fines
  as the default and reserving hard failure for a "strict" difficulty so
  the climate message doesn't feel punitive on a first playthrough.

## Aging infrastructure

- The campaign starts with **inherited legacy plants** (coal/gas), not a
  blank map — you're managing a transition, not greenfield building,
  which is both more realistic and a better teaching tool.
- Every era a plant ages: maintenance cost creeps up, failure chance
  creeps up, and (optionally) fuel efficiency creeps down. Each era this
  forces an explicit decision per aging plant: patch it (cheap now, rising
  risk/cost later — the "cheaper but needs more maintenance" the user
  described) or retire and replace (upfront capital hit, resets the clock,
  and is your main lever for actually cutting emissions on schedule).

## Why this stays fun, not a spreadsheet

- The test phase is watchable, not a report screen — congestion colors
  climbing in real time during a heat wave, watching whether the second
  line you built actually catches the load when the first one trips, is
  the same "will the bridge hold" tension the user is drawing on.
- A clear report card at the end of every era gives the satisfying
  pass/fail beat bridge-builder players expect.
- The late-game grid, if you're doing well, *organically* ends up looking
  like a real modern clean grid (wind/solar + storage + a nuclear or hydro
  baseload sliver) — the "what does a realistic clean grid look like"
  goal is something the player builds and sees, not something the game
  tells them.

## What this reuses vs. what's new

**Reuses directly:** the load-flow solver and capacity/congestion
visualization (→ reliability engine), time-of-day demand curves (→ stress
tests and renewable intermittency), tiered line/transformer resistivity
(→ redundancy/N-1 already has a backbone), the zoned block/town layout
(→ town growth between eras).

**Net-new systems this plan implies** (not built, not scoped here beyond
naming them): an economy layer (money, per-tech costs, revenue), a
sentiment meter with its three inputs, emissions tracking + cap
enforcement, a plant-aging/degradation model, an event/scenario system for
scripted stress, and an era/campaign progression + retry structure.
