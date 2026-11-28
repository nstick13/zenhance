/**
 * **How the chart driver measures up**, on every company the lab knows.
 *
 * `npx tsx scripts/hexChart.ts` — one line per company: how long the layout
 * took, Law 1 (everyone placed, nobody sharing), Law 3 (everyone further out
 * along their chart than their parent), Law 4 (pairs closer than the table
 * allows) and how big the map is in hexagons across.
 */
import { buildOrbitalTree } from "@/lib/map/layout/model";
import { buildLabCompany, fromSpec, NORTHWIND } from "@/app/lab/hex/company";
import { allocateByTerritory } from "@/lib/map/layout/hex/territory";
import { partingRule } from "@/lib/map/layout/hex/spacing";
import { cellKey, cellToWorld, hexDistance, spiral } from "@/lib/map/layout/hex/coords";

const companies = {
  small: buildLabCompany("small"),
  medium: buildLabCompany("medium"),
  large: buildLabCompany("large"),
  northwind: fromSpec(NORTHWIND),
};

for (const [name, company] of Object.entries(companies)) {
  const tree = buildOrbitalTree(company.org, { mergePassThroughRoot: false, workCountFor: () => 6 });
  const people = new Set(company.groups.map(([id]) => id));
  const leads = new Set(company.leads);
  for (const driver of ["radial", "chart"] as const) {
    const t0 = performance.now();
    const a = allocateByTerritory(tree, { driver, people, leads, sideways: "forbid" });
    const ms = performance.now() - t0;
    const rule = partingRule(tree, people);
    const near = spiral({ q: 0, r: 0 }, 3);
    let tooClose = 0;
    for (const [id, c] of a.cells) {
      for (const off of near) {
        const d = hexDistance(off, { q: 0, r: 0 });
        if (d === 0) continue;
        const who = a.occupants.get(cellKey({ q: c.q + off.q, r: c.r + off.r }));
        if (!who || who <= id) continue;
        if (d <= rule.clearBetween(id, who)) tooClose++;
      }
    }
    const shared = a.cells.size - new Set([...a.cells.values()].map(cellKey)).size;
    // Further from the master centre than the parent, as a stand-in for "further
    // along the chart's own axis" that works for either driver.
    let outward = 0, withParent = 0;
    for (const [id, c] of a.cells) {
      const p = tree.units.get(id)?.parentId;
      const pc = p ? a.cells.get(p) : undefined;
      if (!pc) continue;
      withParent++;
      const w = cellToWorld(c, 1), wp = cellToWorld(pc, 1);
      if (Math.hypot(w.x, w.y) > Math.hypot(wp.x, wp.y) - 1e-6) outward++;
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const c of a.cells.values()) {
      const w = cellToWorld(c, 1);
      minX = Math.min(minX, w.x); maxX = Math.max(maxX, w.x);
      minY = Math.min(minY, w.y); maxY = Math.max(maxY, w.y);
    }
    const across = Math.round((maxX - minX) / 1.5) + 1;
    const down = Math.round((maxY - minY) / Math.sqrt(3)) + 1;
    console.log(
      `${name.padEnd(10)} ${driver.padEnd(6)} units ${String(tree.units.size).padStart(5)}`
      + ` · ${ms.toFixed(0).padStart(4)}ms · unplaced ${tree.units.size - a.cells.size} · shared ${shared}`
      + ` · outward ${outward}/${withParent} · too close ${tooClose}`
      + ` · ${across}×${down} hexagons · touching parent ${a.stats.touchingParent}`,
    );
  }
}
