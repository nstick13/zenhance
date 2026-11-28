/**
 * **The chart driver — a plain org chart, pointing away from the centre.**
 *
 * Greg, 2026-11-27: *"take the selected branch, orient it away from
 * master-centre, and lay it out so that the highest-ranking nodes sit closest
 * to master-centre, and the lowest ranking sit furthest, with a sensible, clear
 * org-chart-like structure. In effect, just build a boring org chart."*
 *
 * This is Law 3 of [MAP-LAWS.md](../../../../docs/MAP-LAWS.md) as written that
 * day, and Law 4's table read from `partingRule` in `spacing.ts`. It replaces the
 * radial driver's rings, arcs and floors; nothing here knows how far anything
 * is from the master centre, except to say which way is *away*.
 *
 * ## How a chart is built
 *
 * From the leaves up, one **block** per unit: the unit's own cell, its people,
 * and the blocks of the places under it. A block is a rigid set of real cells,
 * so moving one is a lattice translation and every distance inside it is kept
 * exactly. That is what makes the spacing checkable: two blocks are put side by
 * side by sliding one until every cell of it is far enough from every cell of
 * the other, measured on the honeycomb itself.
 *
 *  - **People** stand as a crowd touching their own node. A team's crowd is on
 *    its outward side; anything bigger keeps its people beside it, level with
 *    it, so the line down to its children stays clear.
 *  - **Teams are stacked in a column** under their parent rather than set side
 *    by side. That is Law 3's answer to the width problem.
 *  - **Bigger places are set side by side in a row**, one row further out than
 *    their parent, centred under it, the most people first.
 *
 * ## Twelve directions
 *
 * A honeycomb has six edge directions and six corner directions, and those
 * twelve are the only ones a chart can point along with its rows truly at right
 * angles. Through a corner, rows are straight lines of touching cells; through
 * an edge they zig-zag. Both are built by the same code, from a **frame** that
 * says which lattice step is *straight on* and which is *straight across*.
 *
 * ## The whole business
 *
 * The master centre has no *away*, so each of its direct reports gets a chart
 * of its own, in directions shared evenly round it, the biggest first. A chart
 * that would land on another slides outward along its own axis until it is
 * clear (Law 3, *When a chart would land on someone else*).
 */
import type { OrbitalTree } from "@/lib/map/layout/model";
import {
  type Cell,
  DIRECTIONS,
  add,
  cellKey,
  cellToWorld,
  hexDistance,
  scale,
  spiral,
} from "@/lib/map/layout/hex/coords";
import { MOST_CLEAR, partingRule } from "@/lib/map/layout/hex/spacing";
import type { Region, TerritoryLayout } from "@/lib/map/layout/hex/territory";

type P = { x: number; y: number };

const ORIGIN: Cell = { q: 0, r: 0 };
const world = (v: Cell): P => cellToWorld(v, 1);
const dot = (a: P, b: P) => a.x * b.x + a.y * b.y;
const len = (a: P) => Math.hypot(a.x, a.y);
/** Centre to centre between two touching cells, with a cell size of one. */
const CELL = Math.sqrt(3);

/**
 * **The twelve directions a chart may point**, in turning order. Even entries
 * go out through an edge (a neighbour); odd entries through a corner (two
 * neighbours added). `AXES[k]` points at 30° + 30k on screen.
 */
export const AXES: readonly Cell[] = (() => {
  const out: Cell[] = [];
  for (let i = 0; i < 6; i++) {
    out.push(DIRECTIONS[i]);
    out.push(add(DIRECTIONS[i], DIRECTIONS[(i + 1) % 6]));
  }
  return out;
})();

/** Bearing of an axis, on screen (y grows downward). */
export const axisAngle = (k: number): number => {
  const w = world(AXES[k]);
  return Math.atan2(w.y, w.x);
};

const wrap = (a: number) => {
  let x = a;
  while (x <= -Math.PI) x += 2 * Math.PI;
  while (x > Math.PI) x -= 2 * Math.PI;
  return x;
};

/** The axis nearest a bearing. Never more than 15° off. */
export function nearestAxis(angle: number): number {
  let best = 0;
  let bestOff = Infinity;
  for (let k = 0; k < 12; k++) {
    const off = Math.abs(wrap(angle - axisAngle(k)));
    if (off < bestOff - 1e-9) { best = k; bestOff = off; }
  }
  return best;
}

/** Straight down the screen: the direction an org chart reads in. */
export const DOWN_AXIS = nearestAxis(Math.PI / 2);

/**
 * Which lattice steps mean *straight on* and *straight across* for one axis.
 */
type Frame = {
  axis: number;
  f: P;
  a: P;
  /** The shortest lattice step straight forward. */
  ahead: Cell;
  /** Corner frames only: the two half-steps forward, either side of straight. */
  half: Cell | null;
  /** The shortest lattice step straight across. */
  across: Cell;
  /** How far forward one row is, in world units. */
  rowLength: number;
};

const frames = new Map<number, Frame>();
function frameFor(axis: number): Frame {
  const had = frames.get(axis);
  if (had) return had;
  const ahead = AXES[axis];
  const wf = world(ahead);
  const f = { x: wf.x / len(wf), y: wf.y / len(wf) };
  const a = { x: -f.y, y: f.x };
  let across: Cell = ahead;
  let acrossLen = Infinity;
  for (const v of AXES) {
    for (const s of [1, -1]) {
      const c = scale(v, s);
      const w = world(c);
      if (Math.abs(dot(w, f)) > 1e-9 || dot(w, a) <= 0) continue;
      if (len(w) < acrossLen) { across = c; acrossLen = len(w); }
    }
  }
  const corner = axis % 2 === 1;
  const half = corner ? DIRECTIONS[(axis - 1) / 2] : null;
  const frame: Frame = {
    axis, f, a, ahead, half, across,
    rowLength: corner ? dot(world(half!), f) : len(wf),
  };
  frames.set(axis, frame);
  return frame;
}

/**
 * The lattice step `n` rows forward. Through a corner a row is half a step, so
 * an odd count takes one half-step and the column stays within half a cell of
 * straight.
 */
function rowStep(frame: Frame, n: number): Cell {
  if (!frame.half) return scale(frame.ahead, n);
  return add(scale(frame.ahead, n >> 1), n & 1 ? frame.half : ORIGIN);
}

/** A rigid set of cells, the first of which is its own top node. */
type Block = { ids: string[]; cells: Cell[]; weight: number; height: number; name: string };

const shift = (cells: readonly Cell[], by: Cell): Cell[] => cells.map((c) => add(c, by));

/** Every offset that could be too close, nearest first, with its distance. */
const NEAR: ReadonlyArray<{ off: Cell; d: number }> = spiral(ORIGIN, MOST_CLEAR)
  .map((off) => ({ off, d: hexDistance(off, ORIGIN) }));

/**
 * **Does a set of cells fit** against what is already down, given how many
 * clear hexagons each placed group is owed by the one arriving?
 */
function fits(
  cells: readonly Cell[],
  occupied: ReadonlyMap<string, number>,
  clearFrom: (group: number) => number,
): boolean {
  for (const c of cells) {
    for (const { off, d } of NEAR) {
      const g = occupied.get(cellKey({ q: c.q + off.q, r: c.r + off.r }));
      if (g === undefined) continue;
      if (d === 0 || d <= clearFrom(g)) return false;
    }
  }
  return true;
}

export type ChartOptions = {
  /** Units that are people rather than places. */
  people?: ReadonlySet<string>;
  /** People who lead the unit they hang from: they stand nearest it. */
  leads?: ReadonlySet<string>;
  /** Where a merge left two leads, which arrived first. Lower is earlier. */
  leadOrder?: ReadonlyMap<string, number>;
  /** Units a hand placed, owed no clear ground of their own (Law 4). */
  exempt?: ReadonlySet<string>;
};

/**
 * Everything the chart needs to know about the company, worked out once.
 */
function charter(tree: OrbitalTree, options: ChartOptions) {
  const people = options.people ?? new Set<string>();
  const leads = options.leads ?? new Set<string>();
  const leadOrder = options.leadOrder ?? new Map<string, number>();
  const rule = partingRule(tree, people, { exempt: options.exempt });
  const nameOf = (id: string) => tree.units.get(id)?.name ?? id;

  const weights = new Map<string, number>();
  const weightOf = (id: string): number => {
    const had = weights.get(id);
    if (had !== undefined) return had;
    weights.set(id, 1);
    let w = 1;
    for (const kid of tree.units.get(id)?.childIds ?? []) w += weightOf(kid);
    weights.set(id, w);
    return w;
  };

  /** Lead first, then the most people, then by name. */
  const order = (a: string, b: string) => {
    const la = leads.has(a) ? 0 : 1;
    const lb = leads.has(b) ? 0 : 1;
    if (la !== lb) return la - lb;
    if (la === 0) {
      const oa = leadOrder.get(a) ?? 0;
      const ob = leadOrder.get(b) ?? 0;
      if (oa !== ob) return oa - ob;
    }
    const w = weightOf(b) - weightOf(a);
    if (w !== 0) return w;
    return nameOf(a).localeCompare(nameOf(b)) || (a < b ? -1 : a > b ? 1 : 0);
  };

  /**
   * A place's own people, reporting line first, and the places under it. A
   * place that hangs under a person belongs to the place above that person.
   */
  const own = (id: string): { crowd: string[]; places: string[] } => {
    const crowd: string[] = [];
    const places: string[] = [];
    const seen = new Set<string>([id]);
    let frontier = [id];
    while (frontier.length) {
      const next: string[] = [];
      for (const at of frontier) {
        const kids = [...(tree.units.get(at)?.childIds ?? [])].sort(order);
        for (const kid of kids) {
          if (seen.has(kid)) continue;
          seen.add(kid);
          if (people.has(kid)) { crowd.push(kid); next.push(kid); }
          else places.push(kid);
        }
      }
      frontier = next;
    }
    places.sort(order);
    return { crowd, places };
  };

  return { people, leads, rule, nameOf, weightOf, order, own };
}

type Charter = ReturnType<typeof charter>;

/**
 * **Seat a crowd round its node.** Cells are taken nearest first, so the crowd
 * is one compact patch touching the node, and the lead takes the first. A
 * second lead from a merge stands straight behind the first, on the same line
 * (Greg, 2026-10-19).
 */
function seatCrowd(
  crowd: readonly string[],
  where: "ahead" | "beside" | "around",
  frame: Frame,
  leads: ReadonlySet<string>,
  avoid?: (c: Cell) => number,
): Cell[] {
  if (!crowd.length) return [];
  const want = (c: Cell) => {
    const p = world(c);
    const fwd = dot(p, frame.f);
    if (where === "ahead") return fwd > 1e-6;
    if (where === "beside") return fwd < 1e-6;
    return true;
  };
  let radius = 1;
  let free: Cell[] = [];
  while (free.length < crowd.length * 2 + 2) {
    radius += 1;
    free = spiral(ORIGIN, radius).filter((c) => !(c.q === 0 && c.r === 0) && want(c));
  }
  const key = (c: Cell) => {
    const p = world(c);
    return {
      d: hexDistance(c, ORIGIN),
      fwd: dot(p, frame.f),
      acr: dot(p, frame.a),
      avoid: avoid ? avoid(c) : 0,
    };
  };
  const keyed = free.map((c) => ({ c, k: key(c) }));
  keyed.sort((x, y) =>
    x.k.d - y.k.d
    || x.k.avoid - y.k.avoid
    || (where === "beside" ? y.k.fwd - x.k.fwd : 0)
    || Math.abs(x.k.acr) - Math.abs(y.k.acr)
    || x.k.acr - y.k.acr
    || x.k.fwd - y.k.fwd);
  const order = keyed.map((x) => x.c);

  const taken = new Set<string>();
  const out: Cell[] = [];
  let firstLead: Cell | null = null;
  let leadsSeated = 0;
  for (const id of crowd) {
    let seat: Cell | undefined;
    if (leads.has(id) && firstLead) {
      leadsSeated += 1;
      const behind = add(firstLead, scale(firstLead, leadsSeated - 1));
      if (!taken.has(cellKey(behind))) seat = behind;
    }
    if (!seat) seat = order.find((c) => !taken.has(cellKey(c)));
    if (!seat) {
      // Out of candidates: widen and keep going. Never happens at the sizes
      // above, but Law 1 has no exception clause.
      seat = spiral(ORIGIN, radius + crowd.length).find((c) =>
        !(c.q === 0 && c.r === 0) && !taken.has(cellKey(c)))!;
    }
    if (leads.has(id) && !firstLead) { firstLead = seat; leadsSeated = 1; }
    taken.add(cellKey(seat));
    out.push(seat);
  }
  return out;
}

/**
 * **How much wider than deep a block may grow** before its row wraps onto a
 * second shelf. Screens are wider than they are tall, so a little over one.
 */
export const SHELF_ASPECT = 1.6;

/**
 * **Blocks side by side, left to right**, each slid across until every one of
 * its cells is clear of the ones already down. Top nodes start level; the
 * result is relative to the first block's top node.
 */
function packRow(
  items: readonly Block[],
  frame: Frame,
  gapBetween: (i: number, j: number) => number,
): Cell[][] {
  const out: Cell[][] = [];
  const occ = new Map<string, number>();
  const acrossLen = len(world(frame.across));
  const acr = (c: Cell) => dot(world(c), frame.a);
  const rowKey = (c: Cell) => Math.round(dot(world(c), frame.f) / frame.rowLength);
  /** Row of the chart → the furthest across anything placed reaches in it. */
  const right = new Map<number, number>();
  let lastStep = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let step = 0;
    if (i > 0) {
      // A lower bound from the rows both share, then the honeycomb decides.
      let need = -Infinity;
      for (const c of item.cells) {
        const edge = right.get(rowKey(c));
        if (edge !== undefined) need = Math.max(need, edge - acr(c) + CELL - 1e-6);
      }
      step = Math.max(lastStep + 1, Number.isFinite(need) ? Math.ceil(need / acrossLen) : lastStep + 1);
      while (!fits(shift(item.cells, scale(frame.across, step)), occ, (g) => gapBetween(g, i))) step++;
    }
    const placed = shift(item.cells, scale(frame.across, step));
    for (const c of placed) {
      occ.set(cellKey(c), i);
      const k = rowKey(c);
      right.set(k, Math.max(right.get(k) ?? -Infinity, acr(c)));
    }
    out.push(placed);
    lastStep = step;
  }
  return out;
}

/**
 * **One unit's chart, as a rigid block**, its own node at the origin, laid in
 * the given frame.
 */
function buildBlock(id: string, frame: Frame, ch: Charter, seen: Set<string>): Block {
  seen.add(id);
  const { crowd, places } = ch.own(id);
  const kids = places.filter((p) => !seen.has(p));
  const ids = [id];
  const cells: Cell[] = [ORIGIN];

  const seats = seatCrowd(crowd, kids.length === 0 ? "ahead" : "beside", frame, ch.leads);
  for (let i = 0; i < crowd.length; i++) { ids.push(crowd[i]); cells.push(seats[i]); }

  const block: Block = {
    ids, cells, weight: ch.weightOf(id), height: ch.rule.heightOf(id), name: ch.nameOf(id),
  };
  if (!kids.length) return block;

  const built = kids.map((k) => buildBlock(k, frame, ch, seen));
  const teams = built.filter((b) => b.height === 0);
  const items = built.filter((b) => b.height > 0);
  if (teams.length) items.push(stack(teams, frame));
  items.sort((x, y) => y.weight - x.weight || x.name.localeCompare(y.name));

  const gapBetween = (i: number, j: number) =>
    Math.min(MOST_CLEAR, 1 + Math.max(items[i].height, items[j].height));
  const acr = (c: Cell) => dot(world(c), frame.a);
  const fwd = (c: Cell) => dot(world(c), frame.f);

  // --- which items share a shelf -------------------------------------------
  //
  // One row is a plain chart, and a plain chart runs away sideways: measured
  // on 2026-11-28, the 1,000-person company came out 350 hexagons across and
  // 38 deep. So a row that would be much wider than it is deep wraps onto a
  // second shelf further out, the way a printed org chart wraps a long row.
  const extent = (b: Block) => {
    let a0 = Infinity, a1 = -Infinity, f0 = Infinity, f1 = -Infinity;
    for (const c of b.cells) {
      const x = acr(c), y = fwd(c);
      if (x < a0) a0 = x; if (x > a1) a1 = x;
      if (y < f0) f0 = y; if (y > f1) f1 = y;
    }
    return { wide: a1 - a0 + CELL, deep: f1 - f0 + frame.rowLength };
  };
  const sizes = items.map(extent);
  const pad = 2 * CELL;
  let area = 0;
  let widest = 0;
  for (const z of sizes) {
    area += (z.wide + pad) * (z.deep + pad);
    widest = Math.max(widest, z.wide);
  }
  const target = Math.max(widest, Math.sqrt(area * SHELF_ASPECT));
  const shelves: number[][] = [[]];
  let running = 0;
  for (let i = 0; i < items.length; i++) {
    const w = sizes[i].wide + pad;
    const shelf = shelves[shelves.length - 1];
    if (shelf.length && running + w > target) { shelves.push([i]); running = w; }
    else { shelf.push(i); running += w; }
  }

  // --- each shelf, left to right, then centred under this node -------------
  const placedAt: Cell[][] = new Array(items.length);
  const occ = new Map<string, number>();
  // This node and its people: one clear hexagon from anything below them.
  for (const c of cells) occ.set(cellKey(c), -1);
  const clearFor = (i: number) => (g: number) => (g < 0 ? 1 : gapBetween(g, i));
  let lowest = 2;
  for (const shelf of shelves) {
    const row = packRow(shelf.map((i) => items[i]), frame, (x, y) => gapBetween(shelf[x], shelf[y]));
    const tops = row.map((r) => acr(r[0]));
    const middle = (Math.min(...tops) + Math.max(...tops)) / 2;
    const centring = scale(frame.across, -Math.round(middle / len(world(frame.across))));
    const centred = row.map((r) => shift(r, centring));
    let n = lowest;
    const ok = (m: number) => centred.every((r, x) => fits(shift(r, rowStep(frame, m)), occ, clearFor(shelf[x])));
    while (!ok(n)) n++;
    for (let x = 0; x < shelf.length; x++) {
      const at = shift(centred[x], rowStep(frame, n));
      placedAt[shelf[x]] = at;
      for (const c of at) occ.set(cellKey(c), shelf[x]);
    }
    lowest = n + 1;
  }
  for (let i = 0; i < items.length; i++) {
    for (let j = 0; j < items[i].ids.length; j++) {
      ids.push(items[i].ids[j]);
      cells.push(placedAt[i][j]);
    }
  }
  return block;
}

/**
 * **Teams stacked outward in a column**, the biggest nearest the parent, one
 * clear hexagon between each.
 */
function stack(teams: Block[], frame: Frame): Block {
  const sorted = [...teams].sort((x, y) => y.weight - x.weight || x.name.localeCompare(y.name));
  const ids: string[] = [];
  const cells: Cell[] = [];
  const occ = new Map<string, number>();
  const fwd = (c: Cell) => dot(world(c), frame.f);
  let reach = -Infinity;
  for (let i = 0; i < sorted.length; i++) {
    const team = sorted[i];
    let n = 0;
    if (i > 0) {
      const top = Math.min(...team.cells.map(fwd));
      n = Math.max(1, Math.ceil((reach - top) / frame.rowLength) + 1);
      while (!fits(shift(team.cells, rowStep(frame, n)), occ, () => 1)) n++;
    }
    const placed = shift(team.cells, rowStep(frame, n));
    for (let j = 0; j < placed.length; j++) {
      ids.push(team.ids[j]);
      cells.push(placed[j]);
      occ.set(cellKey(placed[j]), i);
      reach = Math.max(reach, fwd(placed[j]));
    }
  }
  return {
    ids, cells,
    weight: sorted.reduce((s, t) => s + t.weight, 0),
    height: 0,
    name: sorted[0].name,
  };
}

/** Bearing of a cell from another, on screen. */
const bearing = (from: Cell, to: Cell) => {
  const a = world(from);
  const b = world(to);
  return Math.atan2(b.y - a.y, b.x - a.x);
};

/**
 * **Lay the whole business out** — a whole-business tidy, and the first load.
 *
 * Produces an ordinary `TerritoryLayout`, so `allocateByTerritory` wraps it and
 * everything downstream reads it without knowing which driver ran.
 */
export function layoutChart(
  tree: OrbitalTree,
  options: ChartOptions & { centre?: Cell } = {},
): TerritoryLayout {
  const centre = options.centre ?? ORIGIN;
  const ch = charter(tree, options);
  const rootId = tree.rootId;
  const placedIds: string[] = [];
  const placedCells: Cell[] = [];
  const branchOf = new Map<string, string>();

  if (tree.units.has(rootId)) {
    const seen = new Set<string>([rootId]);
    const { crowd, places } = ch.own(rootId);

    // Directions shared evenly round the centre, the biggest pointing down the
    // screen, each snapped to the nearest of the twelve not yet taken.
    const axes: number[] = [];
    const taken = new Set<number>();
    for (let j = 0; j < places.length; j++) {
      const target = Math.PI / 2 + (2 * Math.PI * j) / places.length;
      let best = -1;
      let bestOff = Infinity;
      for (let k = 0; k < 12; k++) {
        if (taken.has(k) && taken.size < 12) continue;
        const off = Math.abs(wrap(target - axisAngle(k)));
        if (off < bestOff - 1e-9) { best = k; bestOff = off; }
      }
      axes.push(best);
      taken.add(best);
    }

    placedIds.push(rootId);
    placedCells.push(centre);
    branchOf.set(rootId, rootId);
    // 0 = the master centre; 1 = its people; 2+ = one per chart.
    const occ = new Map<string, number>([[cellKey(centre), 0]]);

    // The centre's own people stand round it, in the gaps between the charts.
    const farFromCharts = (c: Cell) => {
      if (!axes.length) return 0;
      const b = bearing(ORIGIN, c);
      return -Math.min(...axes.map((k) => Math.abs(wrap(b - axisAngle(k)))));
    };
    const seats = seatCrowd(crowd, "around", frameFor(DOWN_AXIS), ch.leads, farFromCharts);
    for (let i = 0; i < crowd.length; i++) {
      const at = add(seats[i], centre);
      placedIds.push(crowd[i]);
      placedCells.push(at);
      branchOf.set(crowd[i], rootId);
      occ.set(cellKey(at), 1);
      seen.add(crowd[i]);
    }

    const heights: number[] = [];
    for (let j = 0; j < places.length; j++) {
      const id = places[j];
      if (seen.has(id)) continue;
      const frame = frameFor(axes[j]);
      const block = buildBlock(id, frame, ch, seen);
      const group = 2 + j;
      heights[group] = block.height;
      const clearFrom = (g: number) =>
        g < 2 ? 1 : Math.min(MOST_CLEAR, 1 + Math.max(heights[g] ?? 0, block.height));
      let n = 2;
      let at = shift(block.cells, add(centre, rowStep(frame, n)));
      while (!fits(at, occ, clearFrom)) {
        n++;
        at = shift(block.cells, add(centre, rowStep(frame, n)));
      }
      for (let i = 0; i < block.ids.length; i++) {
        placedIds.push(block.ids[i]);
        placedCells.push(at[i]);
        branchOf.set(block.ids[i], id);
        occ.set(cellKey(at[i]), group);
      }
    }
  }

  return finish(tree, ch, placedIds, placedCells, branchOf, centre);
}

/** Everything a `TerritoryLayout` carries, from the cells the chart chose. */
function finish(
  tree: OrbitalTree,
  ch: Charter,
  ids: readonly string[],
  at: readonly Cell[],
  branchOf: Map<string, string>,
  centre: Cell,
): TerritoryLayout {
  const cells = new Map<string, Cell>();
  const occupants = new Map<string, string>();
  for (let i = 0; i < ids.length; i++) {
    cells.set(ids[i], at[i]);
    occupants.set(cellKey(at[i]), ids[i]);
  }
  const steps = new Map<string, number>();
  const spacedBy = new Map<string, number>();
  const facing = new Map<string, number>();
  const tier = new Map<string, number>();
  const regions = new Map<string, Region>();
  let touchingParent = 0;
  let depth = 0;
  let radius = 0;
  for (const [id, cell] of cells) {
    const unit = tree.units.get(id);
    if (!unit) continue;
    depth = Math.max(depth, unit.depth);
    radius = Math.max(radius, hexDistance(cell, centre));
    tier.set(id, ch.rule.heightOf(id));
    regions.set(id, { centre: cell, radius: 0 });
    const parent = unit.parentId ? cells.get(unit.parentId) : undefined;
    if (parent) {
      const d = hexDistance(cell, parent);
      steps.set(id, d);
      // Held apart on purpose is not stranded: the chart put it there.
      spacedBy.set(id, Math.max(0, d - 1));
      if (d === 1) touchingParent++;
      const b = bearing(parent, cell);
      facing.set(id, ((Math.round((b - Math.PI / 6) / (Math.PI / 3)) % 6) + 6) % 6);
    } else {
      steps.set(id, 0);
      spacedBy.set(id, 0);
      facing.set(id, 0);
    }
  }
  let unplaced = 0;
  for (const id of tree.units.keys()) if (!cells.has(id)) unplaced++;
  return {
    cells, occupants, regions, steps,
    branchOf: new Map([...branchOf].filter(([id]) => cells.has(id))),
    spacedBy, facing, tier, radius,
    // No floors: nothing about distance from the centre is a rule any more.
    floors: [],
    stats: { placed: cells.size, touchingParent, depth, tooClose: 0, unplaced, strayed: 0 },
  };
}

/** Everything at or below a unit. */
export function subtreeOf(tree: OrbitalTree, id: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (at: string) => {
    if (seen.has(at)) return;
    seen.add(at);
    out.push(at);
    for (const kid of tree.units.get(at)?.childIds ?? []) walk(kid);
  };
  walk(id);
  return out;
}

/**
 * **Tidy one branch** — Law 0's *this branch* scope.
 *
 * The selected node keeps its cell. Everything under it is laid out as a chart
 * pointing away from the master centre, along the nearest of the twelve
 * directions to the line from the centre through the node. If the chart would
 * land on anything outside the branch, the chart slides outward along its axis
 * until it is clear; only the node's first connection gets longer, and
 * nothing outside the branch moves.
 *
 * Returns the new cells for every unit in the branch, or null when even a long
 * slide finds no room (it never has; Law 1 says to refuse rather than squeeze).
 */
export function chartBranch(options: ChartOptions & {
  tree: OrbitalTree;
  anchorId: string;
  /** Where the selected node stands, and keeps standing. */
  at: Cell;
  /** Everything's cells as they are now, the branch included. */
  cells: ReadonlyMap<string, Cell>;
  centre?: Cell;
  /** How far the chart may slide before giving up. */
  maxSlide?: number;
}): Map<string, Cell> | null {
  const { tree, anchorId, at } = options;
  const centre = options.centre ?? ORIGIN;
  if (!tree.units.has(anchorId)) return null;
  const ch = charter(tree, options);
  const members = new Set(subtreeOf(tree, anchorId));

  const outside = new Map<string, string>();
  for (const [id, cell] of options.cells) {
    if (!members.has(id) && tree.units.has(id)) outside.set(cellKey(cell), id);
  }
  if (outside.has(cellKey(at))) return null;

  const axis = at.q === centre.q && at.r === centre.r ? DOWN_AXIS : nearestAxis(bearing(centre, at));
  const frame = frameFor(axis);
  const block = buildBlock(anchorId, frame, ch, new Set());

  const clearOf = (cells: readonly Cell[], ids: readonly string[]) => {
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      for (const { off, d } of NEAR) {
        const who = outside.get(cellKey({ q: c.q + off.q, r: c.r + off.r }));
        if (who === undefined) continue;
        if (d === 0 || d <= ch.rule.clearBetween(ids[i], who)) return false;
      }
    }
    return true;
  };

  const out = new Map<string, Cell>([[anchorId, at]]);
  const bodyIds = block.ids.slice(1);
  const bodyCells = block.cells.slice(1).map((c) => add(c, at));
  const maxSlide = options.maxSlide ?? 400;
  for (let n = 0; n <= maxSlide; n++) {
    const moved = shift(bodyCells, rowStep(frame, n));
    if (!clearOf(moved, bodyIds)) continue;
    for (let i = 0; i < bodyIds.length; i++) out.set(bodyIds[i], moved[i]);
    return out;
  }
  return null;
}
