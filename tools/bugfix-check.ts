// Regression checks for saves, restarts, the password lockout, purses, the inn, dreams and romance.
// Usage: bun run tools/bugfix-check.ts   (rules only; servers run in a temporary data folder)
import "../server/config.ts";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Sim, type Agent } from "../server/sim.ts";

const log = console.log;
console.log = () => {}; // the simulation is chatty
let fails = 0;
const ok = (c: boolean, what: string) => { log(`  ${c ? "ok" : "FAIL"}: ${what}`); if (!c) fails++; };
const fresh = (seed: number) => { const s = new Sim(seed); s.initFresh(); return s; };
let clock = 1_700_000_000_000;

// ---------------------------------------------------------------- purses
{
  let started = 0, back = 0, balanced = true, noDebt = true;
  for (let seed = 1; seed <= 6; seed++) {
    const s = fresh(seed); s.advance(180, clock);
    for (let k = 0; k < 8; k++) {
      const before = new Map(s.living().map((a) => [a.info.id, a.coins]));
      s.god("found_purse");
      const f = s.living().find((a) => a.dilemma); if (!f) continue;
      const d = f.dilemma!, owner = s.agents.get(d.ownerId)!;
      if (Math.abs(before.get(d.ownerId)! - owner.coins - d.amount) > 1e-6) balanced = false;
      if (owner.coins < 0) noDebt = false;
      f.info.conscience = 0.98; f.numbness = 0; d.returning = true; f.task = undefined; started++;
      let cut = false;
      for (let i = 0; i < 2880 && f.dilemma; i++) {
        s.advance(1, clock += 1000);
        if (!cut && (f as Agent).task?.kind === "return_purse") { cut = true; f.task = undefined; } // like a storm or a festival
      }
      if (!f.dilemma && s.chronicle.some((e) => e.kind === "event" && e.agentIds[0] === f.info.id && e.agentIds[1] === owner.info.id)) back++;
      f.dilemma = undefined;
    }
  }
  ok(started > 20 && back === started, `an interrupted purse still gets home (${back}/${started})`);
  ok(balanced && noDebt, "a purse holds exactly what its owner lost");
  const s = fresh(1); s.god("found_purse"); s.living().find((a) => a.dilemma)!.dilemma!.returning = true;
  const s2 = new Sim(); s2.load(JSON.parse(JSON.stringify(s.save())));
  ok(s2.living().some((a) => a.dilemma?.returning), "a purse on its way survives save and load");
}

// ---------------------------------------------------------------- the inn
{
  const s = fresh(3); s.T = 16 * 60;
  for (const m of ["life", "smithy", "seelen", "gilden", "naehe"]) (s as any)[m].preDecide = () => false;
  const troubled = (a: Agent, coins: number) => {
    a.coins = coins; a.beliefs.Glaube = -0.8; a.mournUntil = 0; a.task = undefined;
    Object.assign(a.needs, { faith: 0.9, hunger: 0.1, energy: 0.9 });
    s.decide(a); return a.task as unknown as { kind: string };
  };
  const kid = s.living().find((a) => s.age(a) >= 4 && s.age(a) < 12)!;
  const adult = s.living().find((a) => s.age(a) >= 20 && s.age(a) < 60 && a.info.job !== "priest")!;
  const often = (a: Agent, coins: number) => Array.from({ length: 60 }, () => troubled(a, coins).kind); // church, home, a friend or the inn: a choice, so ask often
  ok(!often(kid, 5).includes("drink"), "a troubled child goes to church, not to the inn");
  ok(!often(adult, 0).includes("drink"), "nobody drinks without a coin");
  ok(often(adult, 5).includes("drink"), "a troubled adult with money still may");
  s.faithChoice(kid, "tavern"); ok((kid.task as any).kind === "pray", "nor can the AI send a child to the inn");
  adult.coins = 0.3; s.pay(adult, 1); ok(adult.coins === 0, "paying never leads below zero");
}

// ---------------------------------------------------------------- dreams
{
  const s = fresh(2), a = s.living().find((x) => s.age(x) > 20)!;
  const dreamOnce = () => { a.memories = []; for (let i = 0; i < 500 && !a.memories.length; i++) { a.dreamNight = undefined; s.dream(a); } return a.memories[0] ?? ""; };
  a.mood = -0.8; dreamOnce();
  ok(Math.abs(a.mood + 0.92) < 1e-9, "a nightmare lowers a bad mood");
  const dead = s.living().find((x) => x !== a && s.age(x) > 40)!; s.die(dead, "x");
  const n = s.first(dead);
  a.mournFor = dead.info.id; a.mournUntil = s.T + 1000; ok(dreamOnce().includes(n), "mourners dream of the dead");
  a.mournUntil = 0; a.mood = -0.8; ok(!dreamOnce().includes(n), "after the mourning other dreams return");
}

// ---------------------------------------------------------------- romance
{
  const jealous = (swap: boolean) => {
    const s = fresh(5), n = s.naehe as any, [a, b, p] = s.living().filter((x) => s.age(x) >= 20) as [Agent, Agent, Agent];
    n.couples = []; n.byAgent.clear(); n.add({ a: a.info.id, b: p.info.id, kind: "dating", since: 0 });
    n.rnd = () => 0.1; s.setRel(a, b, 0.8); s.setRel(b, a, 0.8);
    if (swap) n.onTalk(b, a); else n.onTalk(a, b);
    return n.stats.jealous as number;
  };
  ok(jealous(false) === 1 && jealous(true) === 1, "jealousy does not depend on who is listed first");
  const roll = (s: Sim, m: "naehe" | "transport") => { const r = (s[m] as any).rnd; return [r(), r(), r()].join(); };
  for (const m of ["naehe", "transport"] as const) {
    ok(roll(fresh(1), m) !== roll(fresh(99), m), `${m}: worlds with other seeds roll other dice`);
    ok(roll(fresh(7), m) === roll(fresh(7), m), `${m}: the same seed rolls the same dice`);
  }
  const s = fresh(7); roll(s, "naehe");
  const s2 = new Sim(); s2.load(JSON.parse(JSON.stringify(s.save())));
  ok(roll(s, "naehe") === roll(s2, "naehe"), "a restart continues the romance dice");
}

// ---------------------------------------------------------------- server: saves, restart, lockout, bad URLs
const ROOT = resolve(import.meta.dir, "..");
const base = mkdtempSync(join(tmpdir(), "thecity-check-"));
const port0 = 20000 + Math.floor(Math.random() * 20000);
async function serve(i: number, env: Record<string, string>, extra: string[], prep?: (dir: string) => void) {
  const dir = mkdtempSync(join(base, "d")), port = port0 + i;
  writeFileSync(join(dir, "god-password.txt"), "pw"); prep?.(dir);
  const proc = Bun.spawn([process.execPath, "run", join(ROOT, "server/main.ts"), "--no-ai", "--port", String(port), "--data", dir, ...extra],
    { env: { ...process.env, THECITY_LANG: "en", THECITY_NO_RESPAWN: "", TRUST_PROXY: "", ...env }, stdout: "ignore", stderr: "ignore" });
  const url = `http://127.0.0.1:${port}`;
  const up = async () => { for (let k = 0; k < 100; k++) { try { if ((await fetch(url + "/health")).ok) return true; } catch {} await Bun.sleep(200); } return false; };
  return { dir, port, url, proc, up };
}
/** send messages, return all answers that are not world traffic */
async function talk(port: number, msgs: object[], ip?: string): Promise<any[]> {
  const got: any[] = [];
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, (ip ? { headers: { "x-forwarded-for": ip } } : undefined) as any);
  ws.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (["init", "gameOp", "saves", "godAuth"].includes(m.type)) got.push(m); };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  for (const m of msgs) { ws.send(JSON.stringify(m)); await Bun.sleep(150); }
  await Bun.sleep(300); ws.close();
  return got;
}
const auth = (r: any[]) => r.filter((m) => m.type === "godAuth").map((m) => m.ok as boolean);
const wrong = Array.from({ length: 5 }, () => ({ type: "godAuth", pw: "x" })), right = { type: "godAuth", pw: "pw" };
const broken = JSON.stringify({ version: 1, lang: "en", T: 1, agents: [], buildings: [] }), noJson = "{ broken";

await Promise.all([
  ...[broken, noJson].map(async (text, i) => {
    const s = await serve(i, {}, [], (d) => writeFileSync(join(d, "world.json"), text));
    const up = await s.up(); s.proc.kill(); await s.proc.exited;
    const kept = readdirSync(s.dir).filter((f) => f.startsWith("world.unreadable-"));
    ok(up && kept.length === 1 && readFileSync(join(s.dir, kept[0]!), "utf8") === text, `an unreadable save is kept (${i ? "no JSON" : "wrong content"})`);
  }),
  (async () => {
    const s = await serve(2, { TRUST_PROXY: "1" }, []); await s.up();
    ok(!auth(await talk(s.port, [...wrong, right], "9.9.9.9, 10.0.0.1")).includes(true), "proxy: the guesser is locked out");
    ok(auth(await talk(s.port, [right], "9.9.9.9, 10.0.0.2"))[0] === true, "proxy: other visitors are not");
    ok(auth(await talk(s.port, [right], "8.8.8.8, 10.0.0.1"))[0] === false, "proxy: a made-up first address does not help");
    for (const u of ["/assets/%E0%A4%A", "/reports/%E0%A4%A"]) ok((await fetch(s.url + u)).status === 400, `${u} is a bad request`);
    const r = await talk(s.port, [{ type: "saveGame", name: "home", pw: "pw" }, { type: "saveGame", name: "home.meta", pw: "pw" }, { type: "saveList", pw: "pw" }], "10.0.0.3");
    ok(r.filter((m) => m.type === "saves").at(-1)?.saves.map((x: any) => x.name).join() === "home", "a save called home.meta cannot hide home");
    s.proc.kill(); await s.proc.exited;
  })(),
  (async () => {
    const s = await serve(3, {}, []); await s.up();
    await talk(s.port, [...wrong], "10.0.0.1");
    ok(auth(await talk(s.port, [right], "10.0.0.2"))[0] === false, "without TRUST_PROXY the header is ignored");
    s.proc.kill(); await s.proc.exited;
  })(),
  (async () => {
    const s = await serve(4, {}, ["--fresh"]); await s.up();
    await talk(s.port, [{ type: "saveGame", name: "keep", pw: "pw" }]);
    const f = join(s.dir, "saves", "keep.json"); for (let i = 0; i < 100 && !existsSync(f); i++) await Bun.sleep(100); // a busy build server takes its time
    const j = JSON.parse(readFileSync(f, "utf8"));
    j.T += 5 * 360 * 1440; writeFileSync(f, JSON.stringify(j)); // recognisable: year 6
    await talk(s.port, [{ type: "loadGame", name: "keep", pw: "pw" }]); await s.proc.exited; await Bun.sleep(500);
    const h: any = (await s.up()) ? await (await fetch(s.url + "/health")).json() : {};
    ok(h.time?.year === 6, "loading works on a server started with --fresh");
    // the respawned server is detached: find it by its data folder
    const cmd = (p: string) => { try { return readFileSync(`/proc/${p}/cmdline`, "utf8"); } catch { return ""; } }; // slim images have no pgrep
    const pid = (existsSync("/proc/self") ? readdirSync("/proc").filter((p) => /^\d+$/.test(p) && cmd(p).includes(s.dir)) : Bun.spawnSync(["pgrep", "-f", s.dir]).stdout.toString().trim().split("\n")).map(Number).filter((p) => p && p !== process.pid);
    for (const p of pid) try { process.kill(p); } catch {}
    await Bun.sleep(800);
  })(),
]);
rmSync(base, { recursive: true, force: true });
log(fails ? `\n${fails} FAILED` : "\nALL OK");
process.exit(fails ? 1 : 0);
