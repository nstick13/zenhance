# The laws of placement

**First agreed with Greg on 2026-10-07. Rewritten on 2026-11-27**, when Greg
replaced the radial layout with a plain org chart. These are the rules for where
things sit on the hex map. This file is kept short on purpose. The full working
record, with every measurement, is in [HEX-LAYOUT.md](HEX-LAYOUT.md).

It exists so that an agent arguing about placement argues with a document in the
repo, not with somebody's memory of a conversation. **If the code and this file
disagree, the code is wrong.**

> **The lab follows this file since 2026-11-28**, through the chart driver
> (`lib/map/layout/hex/chart.ts`), and its tests check Laws 1, 3 and 4 on every
> company the lab shows plus Northwind. Tapping a node selects it, and *tidy*
> is aimed at the selection. The old radial engine is still in the code, unused
> by the lab, until it is deleted — see [TASKS.md](TASKS.md) § *Rebuild the hex
> layout as an org chart* for what is left.
>
> The version these laws replaced is `git show dde34d4:docs/MAP-LAWS.md`.

**This is the only law set the hex map answers to.** The orbital map at `/org`
has four laws of its own (`lib/map/layout/__tests__/laws.test.ts`). They do not
apply here and must never be cited here. The two sets share the word *law* and
their numbers collide: the orbital Law 4 is this set's Law 1.

---

## What Greg decided on 2026-11-27

> *"Revoke the existing rules about orbits, rotations, and how far things should
> be from master centre. This is causing too much back-tracking with the
> connection lines."*

Three decisions, all now written into the laws below:

1. **Spacing grows with rank, up to three hexagons.** *"Anything of team level
   and above must be spaced with one clear hexagon-width from its next
   neighbour. The further up the tree in the business, the more spacer
   hexagons, up to a maximum of three."* That is Law 4.
2. **Tidy builds a plain org chart, pointing away from the centre.** *"Take the
   selected branch, orient it away from master-centre, and lay it out so that
   the highest-ranking nodes sit closest to master-centre, and the lowest
   ranking sit furthest … just build a boring org chart."* That is Law 3, and
   Law 0 says what you can aim it at.
3. **No more rings, compass bearings or distances from the centre.** That
   removes the old Law 3 (ring floors, shared-out arcs, *sideways is
   forbidden*), the dial that let a dragged branch lean partly towards the
   centre, and the tidy that turned branches to cross fewer lines.

Greg took these knowing the main cost: **a plain chart gets wide.** On
2026-10-18 a chart of Granite Division (2,811 people) came out 1,933 hexagons
wide, against 217 on the map. Law 3's stacking rule is the answer to that. Even
so, a big company will cover more ground than it did under the rings. See
[HEX-LAYOUT.md](HEX-LAYOUT.md) § *Why the chart had to go, in one number*.

---

## The one sentence

**Laws gate. Preferences choose.**

A law says where a unit may *not* go. A preference picks among the places the
laws allow. A preference may never win an argument with a law.

The map's oldest fault, which Greg called confetti, was one preference
(*fewer crossing lines*) quietly overruling one law (*a family stays whole*).

## Why they are ranked

The laws are **strictly ordered**. A lower law gives way to a higher one, always,
and says so in its own clause. Without the order they are a wish list: any two
of them can be made to conflict, and the code then settles it by accident.

---

## Law 0 — The hand outranks the engine

> **The engine may never move a pinned unit, except inside a selection a person
> has asked it to tidy.**
>
> **The engine may not move a placed unit, except inside a selection a person
> has asked it to tidy.**
>
> **A person's placement is never improved on the engine's own initiative.**

**Why it is above the rest.** On 2026-10-06 Greg arranged the 2,562-person
company by hand. It beat the engine on every cohesion measure. The engine's
taste is not better than his, so it has no standing to correct him.

**The interlock.** A hand placement only becomes a placement if it obeyed Law 1
when it was made. So Law 0 can never shelter two units on one cell.

### The three tiers

| tier | what it means | may tidy move it? |
| --- | --- | --- |
| **pinned** | "I mean this one." Marked on the tile, and can be undone one at a time. | **Only inside a selection you tidy.** |
| **placed** | "This is where I put it." Survives a reload, and travels with its parent. | **Only inside a selection you tidy.** |
| **calculated** | The engine's own choice. | Yes. |

**Changed 2026-11-27: tidying a selection releases the pins inside it.** A pin
in the middle of a chart would break the chart. Asking for a tidy is the
consent, and undo is one step back.

### Tidy is aimed at a selection

Asking the engine to tidy something **is** the consent. There are two scopes:

| scope | what moves | what stays |
| --- | --- | --- |
| **this branch** | the selected node's whole branch below it | the selected node keeps its cell; nothing outside the branch moves |
| **whole business** | everything | the master centre |

**Whole business throws away every hand placement**, so it asks first. It is
also one undo step.

**The first load is a whole-business tidy.** There is one way to lay the map
out, whether it is loading or tidying.

**Retired 2026-11-27:** aiming tidy by picking the same node up again within
five seconds, and *deference* — the rule that a dragged branch leant back
towards the centre depending on how far out you dropped it. Selection replaces
the first. Law 3 replaces the second: a tidied branch is always a chart pointing
away from the centre, however far out it is.

**Selecting is a tap** (2026-11-28). A tap on a node selects it and draws a
ring round it; a tap on open paper clears it. With a node selected the bar
offers *tidy branch*; with nothing selected it offers *tidy everything*, which
asks first.

---

## Law 1 — One cell, one unit

> **The engine may not place two units on one cell, nor leave any unit without
> one.**

No exception clause. Nothing overrides this, including Law 0. A drop that cannot
satisfy it is **refused** — not approximated, not nudged into something that
nearly works.

---

## Law 2 — A body stays whole

> **The engine may not break a unit's ground into pieces — not a team, not a
> division, not anything in between — except where that would conflict with
> Law 1.**

Every branch's ground is one connected piece at every rung. **Pieces exist only
where a person made them.** Greg, 2026-10-04: *"we allow exclaves, but only when
they are manually created."*

One permitted exception, and it must be visible: when the ground genuinely runs
out, a body may be placed outside its own division **flagged as outside it**,
rather than quietly scattered.

This law also answers *what travels as one body when I drag*: a branch, at
whatever rung you grabbed.

A chart keeps bodies whole by construction: in a chart, every branch is one
connected block of ground.

---

## Law 3 — A tidied branch is an org chart, pointing away from the centre

> **When the engine lays out a branch, it lays it out as an org chart. The
> selected node is at the top, and the chart points straight away from the
> master centre. Each rung down the reporting line sits one row further out.**
>
> **Nothing about rank, distance from the centre or direction applies to
> something a person placed by hand.**

**Replaced 2026-11-27.** The old Law 3 held every rung outside a ring floor,
shared the centre's circle out as arcs, and forbade a place from stepping
sideways. Greg revoked all of it because the connection lines kept
back-tracking. It is in the version linked at the top of this file.

### What the chart is

- **The top.** The selected node, on its own cell (Law 0).
- **The axis.** The line from the master centre through the selected node,
  continued outward. A honeycomb only allows a clean right-angled chart in
  **twelve directions**, so the axis snaps to the nearest one. It can be up to
  15° off true, and that is accepted.
- **Rows.** Each rung of the reporting line is a row across the axis, further
  out than the row before. Rank means *position in the reporting line* until
  real grade data exists (see *What this file does not settle*).
- **Order along a row.** The lead first, then the most people, then by name.
  This is the order the map has always used.
- **Stacking: the answer to the width problem.** Teams whose members are all
  people are **stacked outward in a column** under their parent, not set side by
  side. A plain chart's width grows with every team it has. Stacked, it grows
  only with the number of managers who have teams under them.
- **Wrapping: stacking was not enough on its own** (added 2026-11-28 while
  building it; Greg to confirm). Measured with teams stacked and nothing else,
  the 1,000-person company came out 350 hexagons across and 38 deep, and
  Northwind 817 × 44. So a row of places that would be much wider than it is
  deep wraps onto a second shelf further out, the way a printed org chart wraps
  a long row. With it: 130 × 111 and 229 × 202, against 111 × 101 and 197 × 179
  under the rings. The ratio is `SHELF_ASPECT` in `chart.ts`.
- **People.** A team's people stand as one compact crowd on the team's outward
  side, touching each other and the team node. The lead stands nearest the team
  node. If a merge leaves two leads, the second stands behind the first, on the
  same line (Greg, 2026-10-19).
- **The people of anything bigger than a team stand beside it**, level with it,
  rather than in front (added 2026-11-28; Greg to confirm). In front, a
  division's lead would sit on the line down to its children.
- **The whole business.** The master centre has no "away". So each of its
  direct reports gets its own chart, pointing outward in its own direction,
  with the directions shared evenly round the centre.

### When a chart would land on someone else

A chart is laid out, then checked against everything outside the selection. If
it would land on anyone, **it slides outward along its own axis until it is
clear.** The selected node keeps its cell, and only the first connection line
gets longer. Nothing outside the selection moves. That keeps the 2026-10-30 rule
that the map must not move under you.

---

## Law 4 — One measure of distance

> **The engine may not hold more than one rule for how far apart things sit, nor
> apply a different one because a hand is involved — except where that would
> conflict with Laws 1 to 3.**

### The rule, since 2026-11-27: where two things part company

The gap between two things is set by **the rung where their branches split**.
The higher up the company they part, the wider the gap, and it never exceeds
three clear hexagons.

| how the two are related | clear hexagons between them |
| --- | ---: |
| people in the same team | **none** (they touch) |
| a person and their own team node, or the node they report to directly | **none** (they touch) |
| a structural node and its own child | **1** |
| teams under the same parent | **1** |
| branches that split one rung higher | **2** |
| branches that split higher still | **3** (the most there will ever be) |

"Clear hexagons" means empty cells between the two at their closest. In code
that is centre-to-centre distance minus one.

**Why parting rung rather than each unit's own rank.** Under the old rule each
unit's own rank set its gap. So two small teams in different divisions could sit
as close as two teams in the same one, and the gap said nothing about how far
apart they were in the company. Measured from where they split, a gap always
tells you that.

**This replaces three older rules with one:** the spacer (*structural nodes
never touch*), the widening ring (*one more hexagon every two rungs above team
level, uncapped*) and the extra hexagon for groups of teams (2026-10-18). All
three are what the table says, except that the table stops at three.

**A place's own people count as the place** (added 2026-11-28; Greg to
confirm). A division's lead and the teams under that division are *a node and
what is below it* — one clear hexagon — not two branches parting at the
division. Read the other way, the division's own children would have to keep
two or three hexagons from their own lead.

**Who may touch is unchanged** (Greg, 2026-10-16). Two structural nodes never
touch. Two people touch only if they share a team. A person touches a
structural node only if it is theirs.

**If the room runs out, the map grows.** Greg, 2026-10-16: *"if the mapping
produces a clash, grow the space so that the clash can be resolved."* A gap is
never squeezed to make something fit.

**A hand-placed unit is exempt, and only that unit** (Greg, 2026-10-19). It may
stand inside somebody's clear ground, and it is owed none of its own. Everything
the engine places is held to the rule in full, including that unit's own
children. The exemption is one node deep.

**Retired 2026-11-27:** the *share of size* rule (`GAP_SHARE`), the cap on the
clear ground round the master centre (`MAX_HALO`), and the planned
*none · tight · normal · loose* spacing dial, which was written for the share
rule. If a spacing setting comes back, it scales the counts in the table above,
and the laws must still hold at every setting.

---

## Law 5 — Lines follow, they never lead

> **The engine may not move a unit to improve a line.**

No exception clause. Every unit gets its cell. *Then* chains are drawn. No
placement may be chosen by what it does to a chain, ever, in any path.

**It is broken today, in one place, and the rebuild removes that place.** The
current tidy turns whole branches by counting the line crossings each turn would
cause. A chart decides placement from the reporting line alone, so it obeys this
law by construction. Its lines come out straight as a side effect, not as an aim.

**Why it earns a law.** Four separate problems that looked like line-drawing
problems turned out to be placement problems. Fixing the placement fixed the
lines; tuning the lines never fixed the placement.

---

## These are preferences, not laws

Each may choose between placements the laws allow. None may choose a placement a
law forbids.

- fewer crossing lines
- shorter chains, tighter packing
- a map that looks neat
- how fast the layout runs
- **likeness: the closer two things are on the tree, the closer they should
  sit** (Greg, 2026-10-16). Law 4's table now delivers most of this by itself.

---

## One owner per question

| question | owner | what everything else does |
| --- | --- | --- |
| where a tidied unit goes | the chart layout | nothing else places anything |
| how far apart | `spacing.ts` | the chart reads it; drops hold no spacing rule |
| what a drop does on a clash | the drop engine (`arrange.ts`) | obeys Laws 1 and 2, holds no spacing rule |
| where a line goes | the router (`route.ts`) | reads placement, never writes it |

### What a clash does on a drop

Not a law — this is what Laws 1 and 2 leave you with when two things want one
cell. **Whoever is already there stays.** The arriving unit gives way, in order:

1. The nearest free cell **that still touches its own team** (Law 2 before
   convenience).
2. If there is none, **the whole team moves as one**, staying inside its own
   division if there is room (Law 2 again).
3. If the division is full, the team takes the nearest free ground outside it,
   **visibly flagged** as outside its division. Law 1 wins, and Law 2's breach
   is declared rather than hidden.

One drop is one undo step, so an experiment in front of a client can be undone.

---

## How you know a law holds

Neither Greg nor Nate reads code, so a law that can only be checked by reading
code is not checkable. **Every law owes a number, counted from what is drawn** —
never from the calculated layout, and never from the database. On 2026-10-06 a
panel figure counted from the calculated layout read 91% while what was drawn
was 86%. Both were correct; they were about different maps.

| law | the number that proves it | state |
| --- | --- | --- |
| 0 — the hand | placements honoured, *n* of *n*, outside the selection a tidy was aimed at | to build |
| 1 — one cell, one unit | two-on-a-cell count; unplaced count | on the panel |
| 2 — a body stays whole | branches in one piece; people next to a stranger | on the panel |
| 3 — an org chart | in tidied ground, the share of places further along the axis than their parent (must be all of them) | tested: `chart.test.ts` |
| 4 — one measure | pairs closer than the table allows (must be none) | tested: `chart.test.ts`; `scripts/hexChart.ts` prints it |
| 5 — lines follow | tidy gives the same cells with the router switched off | to build |

### Standing requirements

Not laws, but not negotiable either:

- **The geometry is the lattice's.** This map is a honeycomb, not a dial. Every
  size, gap and clearance is counted in cells, never worked out from a
  circumference or a true radius. Directions are allowed, because a honeycomb
  has real directions — and Law 3's twelve are exactly those. What is forbidden
  is getting a *distance* or a *capacity* from a circle. (Greg, 2026-10-15.)
- **The picture is a pure function of the company and the hand.** The same
  company, with the same hand placements and the same selection, gets the same
  cells every time — no randomness, no dependence on the window size.
- **Measure what is drawn.** Every figure on screen comes from the live
  arrangement.

---

## What this file does not settle

- **Tidying a single node or a single team.** Greg named *groups, nodes,
  branches or the entire business*. The first build has two scopes, branch and
  whole business. Whether "a node" means the node and its direct reports only,
  and whether a team can be tidied on its own, is open.
- **Real rank and real geography.** Greg's rule applies *"in the absence of
  ring/rung or geographical data"*. When grade or location data exists, it may
  disagree with the reporting line — a senior specialist who reports to a
  manager, for instance. What the chart does then is undecided.
- **More than twelve direct reports at the top.** The whole-business layout
  gives each direct report of the master centre its own direction, and a
  honeycomb has twelve clean ones. Past twelve, two have to share.
- **Theme as the order of siblings.** Greg wants similar things side by side.
  Nothing on a unit says what it is like, so a row is ordered by lead, size and
  name.
- **How a last-resort exclave is drawn** when Law 2's exception fires.

---

## Where the evidence is

- [HEX-LAYOUT.md](HEX-LAYOUT.md) — the working record: every measurement and
  every dead end, including the rings these laws retired and the October chart.
- [TASKS.md](TASKS.md) — what is still open, starting with the rebuild.
- `lib/map/layout/hex/` — the engine, one concern per file.
