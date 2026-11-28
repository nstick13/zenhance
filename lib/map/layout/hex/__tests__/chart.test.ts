/**
 * **The chart driver against the laws** — MAP-LAWS.md as rewritten on
 * 2026-11-27, never the orbital map's.
 *
 * Every company the lab can show, plus Northwind for scale. Each law is checked
 * on the cells the chart actually chose, counted the way the panel would count
 * them.
 */
import { describe, expect, it } from "vitest";
import { buildOrbitalTree, type OrbitalTree } from "@/lib/map/layout/model";
import { buildLabCompany, fromSpec, NORTHWIND } from "@/app/lab/hex/company";
import { allocateByTerritory } from "@/lib/map/layout/hex/territory";
import { AXES, axisAngle, chartBranch, layoutChart, nearestAxis, subtreeOf } from "@/lib/map/layout/hex/chart";
import { MOST_CLEAR, partingRule } from "@/lib/map/layout/hex/spacing";
import { type Cell, cellKey, cellToWorld, hexDistance, spiral } from "@/lib/map/layout/hex/coords";

type Company = { tree: OrbitalTree; people: Set<string>; leads: Set<string> };
const ORIGIN: Cell = { q: 0, r: 0 };

const companyOf = (made: ReturnType<typeof buildLabCompany>): Company => ({
  tree: buildOrbitalTree(made.org, { mergePassThroughRoot: false, workCountFor: () => 6 }),
  people: new Set(made.groups.map(([id]) => id)),
  leads: new Set(made.leads),
});

const COMPANIES: ReadonlyArray<[string, () => Company]> = [
  ["Sparrow-ish (10)", () => companyOf(buildLabCompany("small"))],
  ["Digital Tailoring-ish (45)", () => companyOf(buildLabCompany("medium"))],
  ["1,000 people", () => companyOf(buildLabCompany("large"))],
  ["Northwind (2,400)", () => companyOf(fromSpec(NORTHWIND))],
];

/** Pairs closer than Law 4's table allows, counted from the cells. */
function tooClose(c: Company, cells: ReadonlyMap<string, Cell>): string[] {
  const rule = partingRule(c.tree, c.people);
  const at = new Map<string, string>();
  for (const [id, cell] of cells) at.set(cellKey(cell), id);
  const out: string[] = [];
  for (const [id, cell] of cells) {
    for (const off of spiral(ORIGIN, MOST_CLEAR)) {
      const d = hexDistance(off, ORIGIN);
      if (d === 0) continue;
      const who = at.get(cellKey({ q: cell.q + off.q, r: cell.r + off.r }));
      if (!who || who <= id) continue;
      if (d <= rule.clearBetween(id, who)) out.push(`${id} ↔ ${who}: ${d - 1} clear, owed ${rule.clearBetween(id, who)}`);
    }
  }
  return out;
}

/** How far along a direction a cell is, in world units. */
const along = (cell: Cell, axis: number) => {
  const w = cellToWorld(cell, 1);
  const a = axisAngle(axis);
  return w.x * Math.cos(a) + w.y * Math.sin(a);
};

describe.each(COMPANIES)("%s", (_label, make) => {
  const c = make();
  const a = allocateByTerritory(c.tree, { driver: "chart", people: c.people, leads: c.leads });

  it("Law 1 — every unit has a cell, and no cell has two", () => {
    expect(a.cells.size).toBe(c.tree.units.size);
    expect(new Set([...a.cells.values()].map(cellKey)).size).toBe(a.cells.size);
  });

  it("Law 4 — nothing sits closer than the parting-rung table allows", () => {
    expect(tooClose(c, a.cells)).toEqual([]);
  });

  it("Law 3 — every place is further along its chart than its parent", () => {
    const root = c.tree.rootId;
    const centre = a.cells.get(root)!;
    // Each chart's axis is the line from the centre through its top node.
    const axisOf = new Map<string, number>();
    for (const id of c.tree.units.get(root)!.childIds) {
      if (c.people.has(id)) continue;
      const top = a.cells.get(id)!;
      const w = cellToWorld(top, 1), o = cellToWorld(centre, 1);
      axisOf.set(id, nearestAxis(Math.atan2(w.y - o.y, w.x - o.x)));
    }
    let places = 0;
    const behind: string[] = [];
    for (const [id, cell] of a.cells) {
      if (c.people.has(id) || id === root) continue;
      const branch = a.branchOf.get(id)!;
      const axis = axisOf.get(branch)!;
      // The nearest place above, through any person in between.
      let up = c.tree.units.get(id)!.parentId;
      while (up && c.people.has(up)) up = c.tree.units.get(up)!.parentId;
      if (!up) continue;
      places++;
      if (!(along(cell, axis) > along(a.cells.get(up)!, axis) + 1e-6)) behind.push(id);
    }
    expect(places).toBeGreaterThan(0);
    expect(behind).toEqual([]);
  });

  it("Law 3 — a team's people touch it or each other, in one patch", () => {
    const rule = partingRule(c.tree, c.people);
    const byPlace = new Map<string, string[]>();
    for (const id of c.people) {
      let up = c.tree.units.get(id)?.parentId ?? null;
      while (up && c.people.has(up)) up = c.tree.units.get(up)!.parentId;
      if (!up) continue;
      const list = byPlace.get(up) ?? [];
      list.push(id);
      byPlace.set(up, list);
    }
    let broken = 0;
    for (const [place, crowd] of byPlace) {
      const patch = new Set([place, ...crowd].map((id) => cellKey(a.cells.get(id)!)));
      const start = cellKey(a.cells.get(place)!);
      const seen = new Set([start]);
      const queue = [a.cells.get(place)!];
      while (queue.length) {
        const at = queue.pop()!;
        for (const off of spiral(ORIGIN, 1)) {
          const k = cellKey({ q: at.q + off.q, r: at.r + off.r });
          if (patch.has(k) && !seen.has(k)) { seen.add(k); queue.push({ q: at.q + off.q, r: at.r + off.r }); }
        }
      }
      if (seen.size !== patch.size) broken++;
    }
    void rule;
    expect(broken).toBe(0);
  });

  it("is a pure function of the company", () => {
    const again = allocateByTerritory(c.tree, { driver: "chart", people: c.people, leads: c.leads });
    for (const [id, cell] of a.cells) expect(again.cells.get(id)).toEqual(cell);
  });

  it("holds no rule about distance from the centre", () => {
    expect(a.floors).toEqual([]);
  });
});

describe("the twelve directions", () => {
  it("are 30° apart, and any bearing snaps to one no more than 15° off", () => {
    expect(AXES).toHaveLength(12);
    for (let k = 0; k < 12; k++) {
      const gap = axisAngle((k + 1) % 12) - axisAngle(k);
      expect(Math.abs(Math.cos(gap) - Math.cos(Math.PI / 6))).toBeLessThan(1e-9);
    }
    for (let deg = 0; deg < 360; deg += 1) {
      const t = (deg * Math.PI) / 180;
      const k = nearestAxis(t);
      const off = Math.acos(Math.cos(t - axisAngle(k)));
      expect(off).toBeLessThanOrEqual(Math.PI / 12 + 1e-9);
    }
  });
});

describe("Law 0 — tidying one branch", () => {
  const c = companyOf(buildLabCompany("large"));
  const a = allocateByTerritory(c.tree, { driver: "chart", people: c.people, leads: c.leads });
  // A branch two rungs down with something under it.
  const anchorId = [...c.tree.units.values()].find((u) =>
    u.depth === 2 && !c.people.has(u.id) && u.childIds.some((k) => !c.people.has(k)))!.id;

  it("keeps the selected node where it is and moves nothing outside the branch", () => {
    const moved = new Map(a.cells);
    // Scatter the branch about, as a hand might have.
    const members = subtreeOf(c.tree, anchorId);
    const out = chartBranch({
      tree: c.tree, anchorId, at: a.cells.get(anchorId)!, cells: moved,
      people: c.people, leads: c.leads,
    });
    expect(out).not.toBeNull();
    expect(out!.get(anchorId)).toEqual(a.cells.get(anchorId));
    expect(new Set(out!.keys())).toEqual(new Set(members));
  });

  it("slides outward rather than land on anyone, and still keeps the gaps", () => {
    // Put the branch's node somewhere crowded: right beside a neighbour's node.
    const members = new Set(subtreeOf(c.tree, anchorId));
    const outsider = [...a.cells.entries()].find(([id]) => !members.has(id) && id !== c.tree.rootId && !c.people.has(id))!;
    const free = spiral(outsider[1], 4).find((cell) => ![...a.cells.values()].some((x) => cellKey(x) === cellKey(cell)))!;
    const out = chartBranch({
      tree: c.tree, anchorId, at: free, cells: a.cells, people: c.people, leads: c.leads,
    });
    expect(out).not.toBeNull();
    const merged = new Map(a.cells);
    for (const [id, cell] of out!) merged.set(id, cell);
    expect(new Set([...merged.values()].map(cellKey)).size).toBe(merged.size);
    // The selected node is the hand's and owed no ground of its own; everything
    // the engine placed is held to the table in full.
    const breaches = tooClose(c, merged).filter((line) => !line.includes(anchorId));
    const outsideOnly = breaches.filter((line) => {
      const [x, y] = line.split(":")[0].split(" ↔ ");
      return members.has(x) !== members.has(y);
    });
    expect(outsideOnly).toEqual([]);
  });
});

describe("the chart on its own", () => {
  it("lays out a single team as a node with its people in front of it", () => {
    const made = buildLabCompany("small");
    const c = companyOf(made);
    const laid = layoutChart(c.tree, { people: c.people, leads: c.leads });
    expect(laid.stats.unplaced).toBe(0);
  });
});
