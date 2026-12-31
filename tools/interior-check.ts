// Checks the furnished houses behind the lifted roof (client/three/innen.ts, client/innen.ts) and what GET /house tells about them. No browser needed.
// Usage: bun run tools/interior-check.ts
import * as THREE from "three";
import "../server/config.ts";
import { Sim } from "../server/sim.ts";
import { Interior } from "../client/three/innen.ts";
import { T } from "../client/text/innen.ts";
const log = console.log; console.log = () => {};
let fails = 0; const ok = (x: boolean, what: string) => { log(`  ${x ? "ok" : "FAIL"}: ${what}`); if (!x) fails++; };
const s = new Sim(14); s.initFresh(); const st = (a: any, activity: string, inside: string) => ({ ...s.state(a), activity, inside }) as any; const houses = s.buildings.filter((b) => b.kind === "house");
let beds = 0, people = 0, bad: string[] = [], far = 0; const size: number[] = [];
for (const b of houses) for (const tier of [1, 2, 3, 4]) {
  const R = s.living().filter((a) => a.info.homeId === b.id), h = new Interior({ ...b, stufe: tier } as any, R.map((a) => a.info), { heirlooms: tier > 2 ? ["ring", "book"] : [], furn: tier % 2 ? ["bed", "dresser~", "rocker", "bench"] : ["bed~", "cradle", "shelf~", "rocker~", "bench~"], ...(tier === 4 ? { shop: "tailor" as const } : {}) }, b.w, b.h);
  let n = 0; h.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; }); if (tier === 1 || tier === 4) size.push(n); people += R.length; beds += h.beds.length; if (R.length && !h.beds.length) bad.push(b.name);
  const awake = h.place(R.map((a, i) => ({ id: a.info.id, info: a.info, st: st(a, i % 2 ? "eating" : "working", b.id) })) as any); if (awake.size !== R.length) bad.push(`${b.name}: ${awake.size} of ${R.length} seen`); for (const p of awake.values()) if (Math.abs(p.x) > b.w || Math.abs(p.z) > b.h || !Number.isFinite(p.x + p.z)) far++;
  const seats = new Set([...awake.values()].map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`)); if (R.length <= 6 && seats.size !== R.length) bad.push(`${b.name}: two people on one spot`);
  const asleep = h.place(R.map((a) => ({ id: a.info.id, info: a.info, st: st(a, "sleeping", b.id) })) as any); if (asleep.size) bad.push(`${b.name}: ${asleep.size} asleep without a bed`); h.update(1, 1, true); const v = new THREE.Vector3(); for (const p of awake.values()) h.world(p, v); if (!Number.isFinite(v.x)) bad.push("world"); h.dispose();
}
ok(!bad.length, `${houses.length} houses at four tiers have a bed for everybody asleep and a place for everybody awake ${bad.slice(0, 5).join("; ")}`); ok(far === 0, "nobody stands outside the walls"); ok(beds > 0 && people > 0 && size.every((n) => n > 0), `furnished (${beds} beds)`);
const a = s.living().find((x) => houses.some((b) => b.id === x.info.homeId))!; s.erben.pieces.push({ ...(s.erben.pieces[0] ?? { id: "e1", kind: "ring", maker: "Ann", year: 1, past: [] }), id: "echk", owner: a.info.id } as any); const H = s.erben.inHouse(a.info.homeId); ok(H.heirlooms.length > 0 && H.lines.every((l) => l.length > 5 && !l.includes("undefined")), "heirlooms stand in the house of their owner"); ok(!s.erben.inHouse("nope").lines.length, "an unknown house is empty"); ok(Object.keys(T).length > 0, "texts are there");
log(fails ? `${fails} FAILED` : "all ok"); process.exit(fails ? 1 : 0);
