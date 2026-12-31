// [Post] Letters that take their time (server/post.ts, class Post, sim.post).
//  • Project `posthaus`, only once a neighbour town is known. A rider of the post comes and goes with a leather bag.
//  • People write in their free time: to those who moved away, or to a pen friend they have never seen. The answer comes back with
//    one of the next riders, sometimes with a parcel (goods, a recipe, a book). News from the towns travels with the bag.
//  • Hardship, gate "mail" (reife.ts): the bag is lost on the way, or somebody reads what was not meant for them and talks about it.
//    The council may pay for seals and a sworn post. God mode: `lost_mail` and `good_news`.
import type { PostView } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { Rng, clamp } from "./rng.ts";
import { T } from "./text/post.ts";

export const POST = { pause: 4, stamp: 1, max: 30, parcel: 0.18, lost: 0.12, open: 0.14, seals: 50, sealed: 0.3, guests: 0.1, write: 0.045 };
interface Letter { by: string; to: string; town: string; day: number }
interface Ride { town: string; name: string; from: number; back: number; bag: Letter[] }
interface Friend { name: string; town: string; n: number }
export interface PostSave { v: 1; rider?: string; ride?: Ride; box: Letter[]; friends: Record<string, Friend>; sent: number; came: number; lost: number; opened: number; parcels: number; next: number; seals?: boolean; last: number }

export class Post {
  rider?: string; ride?: Ride; /** waiting for the next rider */ box: Letter[] = []; friends: Record<string, Friend> = {}; sent = 0; came = 0; lost = 0; opened = 0; parcels = 0; seals = false; private next = 0; private last = -999; private r = new Rng(1); private registered = false;
  constructor(private s: Sim) {}
  reseed() { this.r = new Rng(this.s.seed * 409 + 13 + Math.floor(this.s.T)); }
  save(): PostSave { return { v: 1, rider: this.rider, ride: this.ride, box: this.box, friends: this.friends, sent: this.sent, came: this.came, lost: this.lost, opened: this.opened, parcels: this.parcels, next: this.next, seals: this.seals, last: this.last }; }
  load(d?: PostSave) { this.rider = d?.rider; this.ride = d?.ride; this.box = d?.box ?? []; this.friends = d?.friends ?? {}; this.sent = d?.sent ?? 0; this.came = d?.came ?? 0; this.lost = d?.lost ?? 0; this.opened = d?.opened ?? 0; this.parcels = d?.parcels ?? 0; this.next = d?.next ?? 0; this.seals = d?.seals ?? false; this.last = d?.last ?? -999; this.reseed(); }
  house() { return this.s.buildings.find((b) => b.kind === "posthaus" && b.construction === undefined); }
  private ag(id: string): Agent | undefined { const a = this.s.agents.get(id); return a?.alive ? a : undefined; }

  daily() {
    this.register(); const s = this.s, r = this.r, d = s.dayAbs(); if (!this.house()) return; if (!this.rider) { this.rider = r.pick(T.riders); this.next = d + 1; s.addChron("event", T.first(this.rider), [], 0); }
    for (const id of Object.keys(this.friends)) if (!this.ag(id)) delete this.friends[id];
    const o = this.ride; if (o) { if (d >= o.back) this.arrive(o); return; } if (d < this.next || s.krank.quarantine || s.krieg.on() || !s.nachbarn.towns.length) return;
    const N = s.nachbarn.towns, want = this.box[0]?.town, t = N.find((x) => x.id === want) ?? r.pick(N), bag = this.box.filter((l) => l.town === t.id); this.box = this.box.filter((l) => l.town !== t.id && N.some((x) => x.id === l.town)); this.sent += bag.length; this.ride = { town: t.id, name: t.name, from: d, back: d + Math.max(3, Math.round(t.days * 2) + r.int(1, 3)), bag };
  }
  private arrive(o: Ride) {
    const s = this.s, r = this.r, lv = s.reife.level("mail") * (this.seals ? POST.sealed : 1), t = s.nachbarn.towns.find((x) => x.id === o.town); this.ride = undefined; this.next = s.dayAbs() + POST.pause; if (lv > 0 && o.bag.length && r.chance(POST.lost * lv)) { this.lose(o.bag, o.name); return; }
    let told = 0; for (const l of o.bag) { const a = this.ag(l.by); if (!a) continue; this.answer(a, l, o.name, told++ === 0); }
    if (t && r.chance(0.5)) { t.stance = clamp(t.stance + 0.015, -1, 1); s.story("post_neues", 20, "misc", r.pick(T.news)(t.name), [], 0); for (const a of s.living()) a.needs.curiosity = Math.max(0, a.needs.curiosity - 0.05); }
    if (lv > 0 && o.bag.length && r.chance(POST.open * lv)) this.peek(r.pick(o.bag));
  }
  private answer(a: Agent, l: Letter, town: string, tell: boolean) {
    const s = this.s, r = this.r, f = this.friends[a.info.id]; this.came++; if (f) f.n++; s.life.addJoy(a, 0.05); s.setEmotion(a, "joy", 0.7); a.needs.social = Math.max(0, a.needs.social - 0.35); s.remember(a, T.mem(l.to));
    if (r.chance(POST.parcel)) { this.parcels++; const k = r.pick(["cheese", "book", "seeds", "scarf"] as const); if (k === "cheese") s.economy.add("kaese", 4, "post"); else if (k === "book") s.know.observe(a, 2); else if (k === "seeds") s.economy.add("gemuese", 6, "post"); else s.life.addJoy(a, 0.05); s.story("post_paket", 15, "event", T.parcel[k](a.info.name, l.to, town), [a.info.id], 0); return; }
    if (tell) s.story("post_brief", 10, "misc", r.pick(T.answer)(a.info.name, l.to, town), [a.info.id], 0);
  }
  // ------------------------------------------------------------ hardship
  private lose(bag: Letter[], town: string) { const s = this.s; this.lost += bag.length; for (const l of bag) { const a = this.ag(l.by); if (a) { s.life.addJoy(a, -0.03); s.setEmotion(a, "sadness", 0.6); } } s.addChron("event", this.r.pick(T.lost)(this.rider ?? T.theRider, town, bag.length), [], 0); this.ask(); }
  private peek(l: Letter) {
    const s = this.s, a = this.ag(l.by); if (!a) return; const L = s.living().filter((x) => x !== a && s.age(x) >= 14 && !s.entw.isVisitor(x)); if (!L.length) return; const b = this.r.weighted(L, (x) => 0.05 + x.info.temperament.curiosity * (1 - x.info.conscience)); this.opened++; s.setRel(a, b, (a.rel[b.info.id] ?? 0) - 0.3); s.setEmotion(a, "anger", 0.8); s.drama.addRep(b, -0.06); s.remember(a, T.peekMem(b.info.name)); s.addChron("conflict", this.r.pick(T.peek)(a.info.name, b.info.name, l.to), [a.info.id, b.info.id], 0); this.ask();
  }
  private ask() { const s = this.s; if (!this.seals && !s.drama.hasMotion("post_siegel")) s.drama.motion({ kind: "ext", ext: "post_siegel", prio: 4 }); }
  private register() {
    if (this.registered || !this.s.drama?.extMotions) return; this.registered = true; const s = this.s;
    s.drama.extMotions.post_siegel = { text: () => T.motion(POST.seals), lean: (a) => (this.friends[a.info.id] ? 0.5 : 0) + a.info.conscience * 0.3 - 0.2 + (s.treasury > 300 ? 0.1 : -0.3), apply: (_q, pass) => { if (!pass || s.treasury < POST.seals) return T.motionNo; s.treasury -= POST.seals; this.seals = true; return T.motionYes; } };
  }
  /** sim.decide: a letter */
  freeTime(a: Agent): boolean {
    const s = this.s, r = this.r, b = this.house(), h = s.hour(); if (!b || h < 9 || h >= 20 || this.box.length >= POST.max || s.age(a) < 12 || a.coins < POST.stamp || s.entw.isVisitor(a) || !r.chance(POST.write * (0.6 + a.info.temperament.sociability)) || this.box.some((l) => l.by === a.info.id) || this.ride?.bag.some((l) => l.by === a.info.id)) return false;
    const N = s.nachbarn.towns; if (!N.length) return false; let f: Friend | undefined = this.friends[a.info.id]; if (f && !N.some((t) => t.id === f!.town)) f = undefined; if (!f) { const t = r.pick(N), kin = t.people.length && r.chance(0.6) ? r.pick(t.people).name : undefined; f = this.friends[a.info.id] = { name: kin ?? r.pick(T.pens), town: t.id, n: 0 }; } const to: Friend = f;
    s.assign(a, s.taskHelpers(a).inside(b, "working", r.range(25, 55), T.walk, r.pick(T.write)(to.name), { kind: "brief", onDone: (x) => { x.coins -= POST.stamp; s.treasury += POST.stamp; this.box.push({ by: x.info.id, to: to.name, town: to.town, day: s.dayAbs() }); x.needs.social = Math.max(0, x.needs.social - 0.15); } })); return true;
  }
  god(ev: "lost_mail" | "good_news") {
    const s = this.s, r = this.r; if (ev === "lost_mail") { const bag = this.ride?.bag ?? this.box; if (this.house() && bag.length) { const L = [...bag], t = this.ride?.name ?? T.afar; if (this.ride) this.ride.bag = []; else this.box = []; this.lose(L, t); } else s.addChron("event", T.noBag, [], 0); return; }
    const L = s.living().filter((a) => s.age(a) >= 12 && !s.entw.isVisitor(a)); if (!L.length) return; for (let i = 0; i < 3; i++) { const a = r.pick(L); s.life.addJoy(a, 0.08); s.setEmotion(a, "joy", 0.9); } const a = r.pick(L), f = this.friends[a.info.id]; for (const t of s.nachbarn.towns) t.stance = clamp(t.stance + 0.05, -1, 1); s.treasury += 25; s.life.addJoy(a, 0.1); s.addChron("festival", T.good(a.info.name, f?.name ?? T.aunt), [a.info.id], 0);
  }
  notes(a: Agent): string[] { const f = this.friends[a.info.id]; return f ? [T.note(f.name, this.s.nachbarn.towns.find((t) => t.id === f.town)?.name ?? T.afar, f.n)] : []; }
  view(): PostView | undefined {
    if (!this.house()) return undefined; const o = this.ride, d = this.s.dayAbs(); return { rider: this.rider ?? "", box: this.box.length, sent: this.sent, came: this.came, parcels: this.parcels, ...(o ? { town: o.name, days: Math.max(0, o.back - d), bag: o.bag.length } : {}), ...(this.lost ? { lost: this.lost } : {}), ...(this.opened ? { opened: this.opened } : {}), ...(this.seals ? { seals: true as const } : {}) };
  }
}
