// Validate the knowledge tree: ids, tiers, prerequisites (exist and acyclic), modifiers and translations.
// Run once per language: THECITY_LANG=en|de|pl bun run tools/tree-check.ts
import { TREE } from "../server/wissensbaum.ts";
import { HYPS, HYP } from "../server/knowledge.ts";
import { T } from "../server/text/wissensbaum.ts";
import { T as MORE } from "../server/text/gesetze.ts"; // [Knowledge] the 90 newer entries keep their texts in a list

const WHERE = new Set(["forest", "river", "field", "meadow", "hills", "smithy", "home", "well"]);
const LEVER = new Set(Object.keys(T.lever));
let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log("  FAIL:", msg); } };

const seen = new Set<string>();
for (const h of HYPS) { ok(!seen.has(h.id), `duplicate id ${h.id}`); seen.add(h.id); }

const tiers: Record<number, number> = {};
for (const h of TREE) {
  const t = h.tier ?? 1;
  tiers[t] = (tiers[t] ?? 0) + 1;
  ok(t >= 1 && t <= 6, `${h.id}: tier ${t} out of 1..6`);
  ok((h.where?.length ?? 0) > 0, `${h.id}: no where places`);
  for (const w of h.where ?? []) ok(WHERE.has(w), `${h.id}: unknown place ${w}`);
  for (const r of h.requires ?? []) {
    ok(HYP.has(r), `${h.id}: requires unknown id ${r}`);
    ok(HYP.get(r)?.truth === true, `${h.id}: requires non-true id ${r}`);
  }
  for (const k of Object.keys(h.mods ?? {})) ok(LEVER.has(k), `${h.id}: unknown lever ${k}`);
  const l = h.extra ? (MORE.law as Record<string, readonly string[]>)[h.id] : undefined;
  const tt = l ? { text: l[0], short: l[1], clause: l[2], anlass: l[3], test: l[4], unlock: l[5], practice: l[5] } : (T.tree as Record<string, { text?: string; short?: string; clause?: string; anlass?: string; test?: string; unlock?: string }>)[h.id];
  ok(!!tt, `${h.id}: missing text entry`);
  for (const f of ["text", "short", "clause", "anlass", "test"] as const) ok(!!tt?.[f]?.trim(), `${h.id}: empty ${f}`);
  if (h.truth) ok(!!tt?.unlock?.trim(), `${h.id}: true law without unlock text`);
  if (h.practice) ok(!!(tt as { practice?: string } | undefined)?.practice?.trim(), `${h.id}: practice missing in text`);
}

// prerequisite graph must be acyclic
const state = new Map<string, number>();
const visit = (id: string): boolean => {
  const st = state.get(id) ?? 0;
  if (st === 1) return false;
  if (st === 2) return true;
  state.set(id, 1);
  for (const r of HYP.get(id)?.requires ?? []) if (!visit(r)) return false;
  state.set(id, 2);
  return true;
};
for (const h of TREE) ok(visit(h.id), `${h.id}: prerequisite cycle`);

console.log(`tree-check (${process.env.THECITY_LANG ?? "default"}): true=${HYPS.filter((h) => h.truth).length} false=${HYPS.filter((h) => !h.truth).length} tree=${TREE.length} tiers=${JSON.stringify(tiers)}`);
console.log(fails ? `FAILED: ${fails}` : "ALL OK");
process.exit(fails ? 1 : 0);
