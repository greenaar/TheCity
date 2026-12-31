// TheCity — [Leisure]: boredom as a need, varied leisure activities with memory.
//
// • a.freizeit.boredom 0..1 rises in everyday life (work, sitting around) depending on curiosity; leisure lowers it –
//   but only if it is new: whoever does the same thing three times a week gets bored doing it.
// • Activities (visible, with meeting point and groups): bowling on the green, music & dancing on the village square,
//   storytelling evening, dice & cards at the tavern, a walk to the river or the lookout, fishing, whittling/needlework
//   at home, children's games (tag, hide and seek, marbles), market day, church choir, visiting friends.
//   Group activities form "rounds" (one per kind): whoever joins goes to the same place.
// • Choice: Jeff picks among the 3–4 best fitting (AIBrain.choose, with thinking time; only occasionally), otherwise rules
//   by temperament, age, time of day, weekday, variety and who is already there.
// • Chronicle only via story() with long intervals (dance evening, bowling tournament, storytelling evening, choir rehearsal …).
// Hooks in shared files are marked with [Leisure].
import type { Activity, Building } from "../shared/protocol.ts";
import { clamp } from "./rng.ts";
import type { Agent, Sim } from "./sim.ts";
import { T } from "./text/freizeit.ts";

interface Pt { x: number; y: number }
export interface FreizeitAgent {
  boredom: number;
  /** recent activities: [key, absolute day] (newest first, max 12) */
  recent: [string, number][];
  /** liking per activity (grows with good experiences) */
  like?: Record<string, number>;
}

interface Act {
  key: string;
  label: string;                // for the choice + panel
  group: boolean;
  activity: Activity;
  ok: (a: Agent, age: number, h: number) => boolean;
  fit: (a: Agent, age: number) => number;
}
interface Session { kind: string; tiles: Pt[]; enter?: Building; until: number; ids: Set<string>; peak: number; leader?: string; /** skittles: who throws, until when */ turn?: string; turnUntil?: number; /** children: which game */ games?: Map<string, string>; started: number; x: number; y: number }

const WEEKDAY = (d: number) => d % 7; // 6 = Sunday (Sim.isSunday)

/** [Playground] where the swings hang and the rope is skipped, seen from the centre tile; client/three/freizeit3d.ts builds it */
export const PLAY = { w: 2, h: 1, swings: [{ x: -2, y: 0 }, { x: -1, y: 0 }], rope: { x: 1, y: 0 }, turn: 14 };

export class Freizeit {
  sessions = new Map<string, Session>();
  cnt: Record<string, number> = {};
  private spots?: { green: Pt[]; river: Pt[]; view: Pt[]; kids: Pt[] };
  constructor(private s: Sim) {}
  private get r() { return this.s.rng; }

  ensure(a: Agent): FreizeitAgent {
    return (a.freizeit ??= { boredom: this.r.range(0.1, 0.35), recent: [] });
  }

  // ------------------------------------------------------------ places
  /** a new village has its playground from the first minute, not only once somebody looks for a place to go */
  found() { this.places(); this.spots = undefined; }
  private places() {
    if (this.spots) return this.spots;
    const s = this.s, W = s.map.width;
    const pl = s.tiles.plaza;
    const c = pl.length ? { x: pl.reduce((p, q) => p + q.x, 0) / pl.length, y: pl.reduce((p, q) => p + q.y, 0) / pl.length } : { x: 26, y: 22 };
    const ter = (x: number, y: number) => s.map.terrain[y * W + x];
    const free = (x: number, y: number) => x > 0 && y > 0 && x < W - 1 && y < s.map.height - 1 && s.walkable(y * W + x) && ["grass", "meadow"].includes(ter(x, y)!);
    // the green: a 3×3 patch of grass/meadow close to the plaza
    let best: Pt | undefined, bd = 1e9;
    for (let y = Math.floor(c.y) - 14; y <= c.y + 14; y++) for (let x = Math.floor(c.x) - 14; x <= c.x + 14; x++) {
      const d = Math.hypot(x - c.x, y - c.y);
      if (d < 5 || d > bd) continue;
      let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -2; dx <= 2 && ok; dx++) if (!free(x + dx, y + dy)) ok = false;
      if (ok) { best = { x, y }; bd = d; }
    }
    const green: Pt[] = [];
    if (best) for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) green.push({ x: best.x + dx, y: best.y + dy });
    const near = (l: Pt[], r: number) => l.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) < r);
    const river = near(s.tiles.river, 24);
    const hills = s.tiles.hills.slice().sort((p, q) => (s.map.elevation[q.y * W + q.x]! - s.map.elevation[p.y * W + p.x]!) + (Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y)) * 0.01).slice(0, 12);
    const school = s.buildings.find((b) => b.kind === "school");
    const play = this.playground(best, free, school?.door ?? c), kids: Pt[] = [];
    if (play) for (let dy = -PLAY.h; dy <= PLAY.h; dy++) for (let dx = -PLAY.w; dx <= PLAY.w; dx++) kids.push({ x: play.x + dx, y: play.y + dy });
    else kids.push(...(school ? s.neighbourTiles(school.door, 2) : pl));
    this.spots = { green: green.length ? green : pl, river: river.length ? river : s.tiles.river.slice(0, 20), view: hills.length ? hills : s.tiles.meadow.slice(0, 10), kids };
    return this.spots;
  }

  /** [Playground] five by three tiles near the school (or the square) that belong to the children; it stays where it is unless somebody builds on it */
  private playground(green: Pt | undefined, free: (x: number, y: number) => boolean, near: Pt): Pt | undefined {
    const s = this.s, M = s.map, all = (x: number, y: number, ok: (x: number, y: number) => boolean) => { for (let dy = -PLAY.h; dy <= PLAY.h; dy++) for (let dx = -PLAY.w; dx <= PLAY.w; dx++) if (!ok(x + dx, y + dy)) return false; return true; };
    if (M.play && all(M.play.x, M.play.y, free)) return M.play;
    const taken = new Set<number>(); for (const p of M.props) if (p.kind !== "flowers") taken.add(Math.floor(p.y) * M.width + Math.floor(p.x));
    for (const b of s.buildings) taken.add(b.door.y * M.width + b.door.x);
    let best: Pt | undefined, bd = 1e9;
    for (let y = Math.floor(near.y) - 26; y <= near.y + 26; y++) for (let x = Math.floor(near.x) - 26; x <= near.x + 26; x++) {
      const d = Math.hypot(x - near.x, y - near.y); if (d < 3 || d >= bd || (green && Math.abs(x - green.x) < 6 && Math.abs(y - green.y) < 4)) continue;
      if (all(x, y, (a, b) => free(a, b) && !taken.has(b * M.width + a) && !s.zaun?.yard(b * M.width + a))) { best = { x, y }; bd = d; }
    }
    if (best) M.props = M.props.filter((p) => Math.abs(Math.floor(p.x) - best!.x) > PLAY.w || Math.abs(Math.floor(p.y) - best!.y) > PLAY.h);
    if (best || M.play) { M.play = best; if (s.T > 0) s.outbox.push(s.initMsg()); }
    return best;
  }
  /** the same for a tile number: new lanes go around it */
  playTile(i: number) { const x = i % this.s.map.width, y = Math.floor(i / this.s.map.width); return this.onPlay(x, y) && (!this.s.wasserbau?.at(x, y) || this.s.wasserbau.ditch(x, y)) && !this.s.eisenbahn?.at(x, y) && !this.s.zirkus?.at(x, y) && !this.s.zeltlager?.at(x, y) && !this.s.baumhaus?.on(x, y); /* [Circus] [Children's camp] */ /* [Railway] a level crossing */ /* [Water works] over a footbridge */ }
  /** nobody builds or ploughs on the playground */
  onPlay(x: number, y: number) { const p = this.s.map.play, s = this.s; if (s.storchennest?.kept(x, y) || s.zeitkapsel?.kept(x, y) || s.seilbahn?.kept(x, y) || s.skihuette?.kept(x, y) || s.umbau?.kept(x, y) || s.erdbau?.kept(x, y) || s.hangbuehne?.kept(x, y) || s.grabung?.at(x, y) || s.heilige?.at(x, y) || s.wasserbau?.at(x, y) || s.muehlgraben?.at(x, y) || s.eisenbahn?.at(x, y) || s.winter?.at(x, y) || s.therme?.at(x, y) || s.garten?.at(x, y) || s.zirkus?.at(x, y) || s.zeltlager?.at(x, y) || s.baumhaus?.on(x, y)) return true; /* [Beneath] [Saints] [Water works] */ return !!p && Math.abs(x - p.x) <= PLAY.w && Math.abs(y - p.y) <= PLAY.h; }

  // ------------------------------------------------------------ catalogue
  private actCache?: { key: string; acts: Act[] };
  private acts(): Act[] {
    const s = this.s, d = s.dayAbs(), wd = WEEKDAY(d), season = s.season(), sp = this.places();
    const ck = `${d}:${Math.floor(s.hour())}`;
    if (this.actCache?.key === ck) return this.actCache.acts;
    const has = (k: string) => s.buildings.some((b) => b.kind === k);
    const winter = season === "winter";
    const jobs = new Set(s.living().map((x) => x.info.job as string));
    const job = (j: string) => jobs.has(j);
    const pt = (a: Agent) => (s.naehe.partnerOf(a) ? 0.6 : 0); // [Romance] a couple likes to do things together
    const acts: Act[] = [
      { key: "kegeln", label: T.labels.kegeln!, group: true, activity: "idle", ok: (a, age, h) => age >= 13 && h >= 14 && h < 20 && !winter && sp.green.length > 0, fit: (a, age) => 0.6 + a.info.temperament.sociability * 0.8 + (a.info.sex === "m" ? 0.2 : 0) - (age > 60 ? 0.3 : 0) },
      { key: "tanz", label: T.labels.tanz!, group: true, activity: "idle", ok: (a, age, h) => age >= 14 && age < 60 && h >= 18 && h < 22.5 && !s.kloster.noDancing() /* [Monastery] */ && (wd === 5 || s.festivalUntil > s.T || wd === 6), fit: (a, age) => 0.5 + a.info.temperament.sociability * 1.2 + (age < 30 ? 0.5 : 0) + (a.spouse ? 0.1 : 0.3) + pt(a) },
      { key: "erzaehlen", label: T.labels.erzaehlen!, group: true, activity: "talking", ok: (a, age, h) => age >= 6 && h >= 18 && h < 21.5 && has("tavern"), fit: (a, age) => 0.6 + (age > 55 ? 0.9 : 0) + (age < 14 ? 0.5 : 0) + a.info.temperament.curiosity * 0.4 + pt(a) },
      { key: "wuerfeln", label: T.labels.wuerfeln!, group: true, activity: "drinking", ok: (a, age, h) => age >= 16 && a.coins >= 3 && h >= 16 && h < 23 && has("tavern"), fit: (a) => 0.4 + a.info.temperament.sociability * 0.6 + (1 - a.info.conscience) * 0.5 + (a.beliefs.Glaube! < 0 ? 0.3 : 0) },
      { key: "spaziergang", label: T.labels.spaziergang!, group: false, activity: "idle", ok: (a, age, h) => age >= 8 && h >= 7 && h < 20, fit: (a, age) => 0.6 + a.info.temperament.curiosity * 0.6 + (a.spouse ? 0.3 : 0) + (age > 50 ? 0.2 : 0) + pt(a) },
      { key: "angeln", label: T.labels.angeln!, group: false, activity: "idle", ok: (a, age, h) => age >= 9 && h >= 6 && h < 19 && !winter && sp.river.length > 0, fit: (a) => 0.5 + (1 - a.info.temperament.sociability) * 0.8 + (1 - a.info.temperament.anxiety) * 0.2 },
      { key: "basteln", label: T.labels.basteln!, group: false, activity: "idle", ok: (a, age) => age >= 10, fit: (a, age) => 0.4 + (1 - a.info.temperament.sociability) * 0.8 + a.info.temperament.stubbornness * 0.2 + (winter ? 0.5 : 0) + (age > 60 ? 0.3 : 0) },
      { key: "markt", label: T.labels.markt!, group: true, activity: "trading", ok: (a, age, h) => age >= 12 && wd === 2 && h >= 8.5 && h < 13 && has("market"), fit: (a) => 0.6 + a.info.temperament.sociability * 0.6 + a.info.temperament.curiosity * 0.4 + Math.min(0.4, a.coins / 100) },
      { key: "chor", label: T.labels.chor!, group: true, activity: "idle", ok: (a, age, h) => age >= 10 && (wd === 3 || wd === 6) && h >= 17.5 && h < 20.5 && has("church") && (a.beliefs.Glaube ?? 0) > -0.1 && job("priest"), fit: (a) => 0.4 + Math.max(0, a.beliefs.Glaube ?? 0) * 1.2 + a.info.temperament.sociability * 0.3 },
      { key: "besuch", label: T.labels.besuch!, group: false, activity: "talking", ok: (a, age, h) => age >= 10 && h >= 9 && h < 21 && s.friendsOf(a, 1).length > 0, fit: (a) => 0.5 + a.info.temperament.sociability * 0.8 },
    ];
    this.actCache = { key: ck, acts };
    return acts;
  }
  private kidGames: { key: string; label: string; verb: string }[] = ["fangen", "verstecken", "murmeln", "seilspringen", "schaukeln"].map((key) => ({ key, ...T.kidGames[key]! }));


  // ------------------------------------------------------------ needs
  /** per step (hook in updateNeeds) */
  tick(a: Agent, dt: number, act: string) {
    const f = this.ensure(a);
    if (act === "sleeping") return;
    const t = a.info.temperament;
    const kind = a.task?.kind ?? "";
    let d = dt * (0.12 + 0.36 * t.curiosity) / 1440 * 1.4;
    if (kind.startsWith("fz_")) d = 0; // handled in onDone (novelty)
    else if (act === "talking") d -= dt * 0.0012;
    else if (act === "exploring" || act === "drinking" || kind === "festival" || kind === "feast" || kind === "play") d -= dt * 0.002;
    else if (act === "working" || act === "learning") d *= 1.25;
    f.boredom = clamp(f.boredom + d);
  }
  moodMalus(a: Agent) { const b = a.freizeit?.boredom ?? 0; return b > 0.35 ? (b - 0.35) * 0.35 : 0; }

  private times(f: FreizeitAgent, key: string, days: number) { const d = this.s.dayAbs(); return f.recent.filter(([k, dd]) => k === key && d - dd <= days).length; }
  private novelty(f: FreizeitAgent, key: string) { return 1 / (1 + this.times(f, key, 7) * 0.8 + this.times(f, key, 2) * 0.8); }

  // ------------------------------------------------------------ choice (hook in Sim.decide free time)
  freeTime(a: Agent): boolean {
    const s = this.s, age = s.age(a);
    if (age < 14 || a.info.job === "child") return false;
    const f = this.ensure(a);
    if (!this.r.chance(0.25 + f.boredom * 0.6)) return false;
    const h = s.hour();
    const opts = this.acts().filter((x) => x.ok(a, age, h)).map((x) => {
      const sess = this.sessions.get(x.key);
      const n = sess && sess.until > s.T ? this.live(sess) : 0;
      const like = f.like?.[x.key] ?? 0;
      const full = x.group && n >= (x.key === "markt" || x.key === "tanz" ? 18 : 9); // a bowling alley or a table only holds so many
      const w = Math.max(0.05, x.fit(a, age) + like) * this.novelty(f, x.key) * (x.group ? 1 + Math.min(1.5, n * 0.25) : 1) * (x.group && !n ? 0.75 : 1) * (full ? 0.08 : 1);
      return { x, w, n };
    }).sort((p, q) => q.w - p.w).slice(0, 4);
    if (!opts.length) return false;
    const rule = () => this.r.weighted(opts, (o) => o.w * o.w).x.key;
    const go = (key?: string) => { const k = key && opts.some((o) => o.x.key === key) ? key : rule(); this.start(a, k); };
    // Jeff decides now and then (bored people, slow speed); the pause shows "pondering …"
    if (s.ai && opts.length >= 3 && f.boredom > 0.45 && this.r.chance(0.25)) {
      const crit = Object.fromEntries(opts.map((o) => [o.x.key, o.x.label + (o.n ? T.alreadyThere(o.n) : "") + (this.times(f, o.x.key, 7) >= 2 ? T.oftThisWeek : "")]));
      if (s.ai.choose(a, T.chooseThinking(a.info.sex), T.choosePrompt(a.info.name, a.info.sex, f.boredom > 0.7), crit, (k) => go(k))) { this.c("jeff"); return true; }
    }
    go();
    return true;
  }

  /** children's games (hook in the child branch of Sim.decide) */
  childPlay(a: Agent): boolean {
    const s = this.s, age = s.age(a);
    if (age < 4 || age >= 14) return false;
    const f = this.ensure(a);
    if (!this.r.chance(0.35 + f.boredom * 0.5)) return false;
    this.places(); const g = this.r.weighted(this.kidGames.filter((x) => x.key !== "schaukeln" || s.map.play), (x) => this.novelty(f, x.key) * (x.key === "murmeln" ? 0.8 : 1));
    const sess = this.session("kinder", s.map.play ? this.places().kids : this.places().kids.concat(s.tiles.plaza.slice(0, 10)), undefined, 90);
    sess.ids.add(a.info.id); (sess.games ??= new Map()).set(a.info.id, g.key);
    const dur = this.r.range(30, 70);
    const t = this.mkTask(a, "fz_kinder", "idle", sess.tiles, undefined, T.kidsWalk, T.kidsDo(g.verb), dur, (x) => this.done(x, g.key, sess, 0.35));
    s.assign(a, t);
    this.c("act.kinder"); this.c("act.kinder." + g.key);
    return true;
  }

  /** drop members who left the activity (interrupted by a storm, a funeral, …); returns the live size */
  private live(x: Session) {
    for (const id of x.ids) { const a = this.s.agents.get(id); if (!a?.alive || a.task?.kind !== `fz_${x.kind}`) x.ids.delete(id); }
    return x.ids.size;
  }

  private session(kind: string, tiles: Pt[], enter: Building | undefined, minutes: number): Session {
    const s = this.s;
    let x = this.sessions.get(kind);
    if (!x || x.until < s.T) {
      const c = tiles.length ? tiles[Math.floor(tiles.length / 2)]! : { x: 26, y: 22 };
      x = { kind, tiles, enter, until: s.T + minutes, ids: new Set(), peak: 0, started: s.T, x: c.x + 0.5, y: c.y + 0.5 };
      this.sessions.set(kind, x);
    } else x.until = Math.max(x.until, s.T + minutes * 0.5);
    return x;
  }

  private mkTask(a: Agent, kind: string, activity: Activity, tiles: Pt[], enter: Building | undefined, walk: string, doing: string, dur: number, onDone: (x: Agent) => void) {
    const s = this.s;
    if (enter) return { kind, activity, duration: dur, intentWalk: walk, intentDo: doing, dest: enter.door, enter: enter.id, onDone };
    const dest = tiles.length ? this.r.pick(tiles) : s.nearestWalkable(Math.floor(a.x), Math.floor(a.y));
    return { kind, activity, duration: dur, intentWalk: walk, intentDo: doing, dest, wander: { tiles: tiles.length ? tiles : [dest], next: 0 }, onDone };
  }

  start(a: Agent, key: string) {
    const s = this.s, r = this.r, sp = this.places();
    const { home, byKind } = s.taskHelpers(a);
    const tavern = byKind("tavern"), church = byKind("church"), market = byKind("market");
    this.c("act." + key);
    const fin = (sess?: Session, gain = 0.3) => (x: Agent) => this.done(x, key, sess, gain);
    switch (key) {
      case "kegeln": {
        const sess = this.session("kegeln", sp.green, undefined, 150); sess.ids.add(a.info.id);
        const verb = r.pick(T.kegelnDo);
        return s.assign(a, this.mkTask(a, "fz_kegeln", "idle", sess.tiles, undefined, T.kegelnWalk, verb, r.range(50, 110), fin(sess, 0.4)));
      }
      case "tanz": {
        const sess = this.session("tanz", s.tiles.plaza, undefined, 180); sess.ids.add(a.info.id);
        if (!sess.leader || !s.agents.get(sess.leader)?.alive || !sess.ids.has(sess.leader)) sess.leader = a.info.id;
        const musician = sess.leader === a.info.id;
        const verb = musician ? r.pick(T.tanzMusician) : r.pick(T.tanzDancer);
        return s.assign(a, this.mkTask(a, "fz_tanz", musician ? "idle" : "idle", s.tiles.plaza, undefined, T.tanzWalk, verb, r.range(60, 120), fin(sess, 0.5)));
      }
      case "erzaehlen": {
        const sess = this.session("erzaehlen", [], tavern, 150); sess.ids.add(a.info.id);
        const old = s.age(a) > 55;
        if (old && (!sess.leader || !sess.ids.has(sess.leader))) sess.leader = a.info.id;
        const verb = sess.leader === a.info.id ? r.pick(T.erzaehlenTell) : T.erzaehlenListen(sess.leader ? s.firstById(sess.leader) : undefined);
        return s.assign(a, this.mkTask(a, "fz_erzaehlen", "talking", [], tavern, T.erzaehlenWalk, verb, r.range(60, 110), fin(sess, 0.4)));
      }
      case "wuerfeln": {
        const sess = this.session("wuerfeln", [], tavern, 160); sess.ids.add(a.info.id);
        return s.assign(a, this.mkTask(a, "fz_wuerfeln", "drinking", [], tavern, T.wuerfelnWalk, r.pick(T.wuerfelnDo), r.range(50, 120), (x) => {
          // small stakes: a little money changes hands between the players
          const others = [...sess.ids].map((id) => s.agents.get(id)).filter((o): o is Agent => !!o?.alive && o !== x && o.inside === x.inside);
          if (others.length) { const o = r.pick(others), st = r.range(0.5, 2.5); const [win, lose] = r.chance(0.5) ? [x, o] : [o, x]; const paid = Math.min(st, Math.max(0, lose.coins)); lose.coins -= paid; win.coins += paid; }
          x.coins = Math.max(0, x.coins - 0.5);
          this.done(x, key, sess, 0.35);
        }));
      }
      case "spaziergang": {
        const toView = r.chance(0.4) && sp.view.length > 0;
        const tiles = toView ? sp.view : sp.river;
        const sp2 = a.spouse ? s.agents.get(a.spouse) : undefined;
        const t = this.mkTask(a, "fz_spaziergang", "idle", tiles, undefined, toView ? T.spazWalkView : T.spazWalkRiver, toView ? T.spazDoView : T.spazDoRiver, r.range(40, 90), fin(undefined, 0.35));
        s.assign(a, t);
        // the spouse may come along (if free)
        if (sp2?.alive && !sp2.inside && sp2.task?.kind !== "sleep" && sp2.task?.kind !== "work" && sp2.convId === undefined && !sp2.task?.kind.startsWith("fz_") && r.chance(0.35)) {
          s.assign(sp2, { ...this.mkTask(sp2, "fz_spaziergang", "idle", [t.dest!], undefined, T.spazWith(s.first(a), toView), T.spazWithDo(s.first(a)), t.duration, fin(undefined, 0.35)), wander: { tiles, next: 0 } });
          s.setRel(a, sp2, (a.rel[sp2.info.id] ?? 0) + 0.01); s.setRel(sp2, a, (sp2.rel[a.info.id] ?? 0) + 0.01);
        }
        return;
      }
      case "angeln": {
        const spot = sp.river.length ? r.pick(sp.river) : home.door;
        return s.assign(a, this.mkTask(a, "fz_angeln", "idle", [spot], undefined, T.angelnWalk, r.pick(T.angelnDo), r.range(60, 140), (x) => {
          if (r.chance(0.35)) { s.food += r.range(1, 3); s.remember(x, T.angelnMemory); }
          this.done(x, key, undefined, 0.3);
        }));
      }
      case "basteln": {
        const what = a.info.sex === "f" ? r.pick(T.bastelnWomen) : r.pick(T.bastelnMen);
        return s.assign(a, this.mkTask(a, "fz_basteln", "idle", [], home, T.bastelnWalk, T.bastelnDo(what), r.range(50, 110), fin(undefined, 0.25)));
      }
      case "markt": {
        const tiles = market ? s.neighbourTiles(market.door, 2) : s.tiles.plaza;
        const sess = this.session("markt", tiles, undefined, 200); sess.ids.add(a.info.id);
        return s.assign(a, this.mkTask(a, "fz_markt", "trading", tiles, undefined, T.marktWalk, r.pick(T.marktDo), r.range(40, 90), (x) => { x.coins = Math.max(0, x.coins - r.range(0, 1.5)); this.done(x, key, sess, 0.35); }));
      }
      case "chor": {
        const sess = this.session("chor", [], church, 120); sess.ids.add(a.info.id);
        return s.assign(a, this.mkTask(a, "fz_chor", "idle", [], church, T.chorWalk, T.chorDo, r.range(60, 90), (x) => { x.needs.faith = clamp(x.needs.faith - 0.1); this.done(x, key, sess, 0.35); }));
      }
      case "besuch": {
        const fr = r.pick(s.friendsOf(a, 3));
        const fh = fr ? s.bById.get(fr.info.homeId) : undefined;
        if (!fr || !fh) return s.leisure(a);
        return s.assign(a, this.mkTask(a, "fz_besuch", "talking", s.neighbourTiles(fh.door, 1), undefined, T.besuchWalk(s.first(fr)), T.besuchDo(s.first(fr)), r.range(40, 80), (x) => { s.setRel(x, fr, (x.rel[fr.info.id] ?? 0) + 0.03); x.needs.social = clamp(x.needs.social - 0.25); this.done(x, key, undefined, 0.3); }));
      }
    }
    return s.leisure(a);
  }

  /** end of a leisure activity: boredom falls with novelty, memory of it, liking, stories */
  private done(a: Agent, key: string, sess: Session | undefined, gain: number) {
    const s = this.s, f = this.ensure(a);
    // children don't tire of playing as quickly as adults of their pastimes
    const nov = sess?.kind === "kinder" ? 1 / (1 + this.times(f, key, 2) * 0.3) : this.novelty(f, key);
    const n = sess ? this.live(sess) + 1 : 1; // + the one finishing now (task already cleared)
    const social = sess ? Math.min(1, n / 5) : 0;
    const eff = gain * (nov * 1.3 - 0.25) + social * 0.08;
    f.boredom = clamp(f.boredom - eff);
    f.recent.unshift([key, s.dayAbs()]);
    if (f.recent.length > 12) f.recent.pop();
    f.like ??= {};
    f.like[key] = clamp((f.like[key] ?? 0) + (eff > 0.1 ? 0.03 : -0.02), -0.4, 0.6);
    a.needs.social = clamp(a.needs.social - 0.1 - social * 0.2);
    a.needs.curiosity = clamp(a.needs.curiosity - (nov > 0.6 ? 0.1 : 0));
    if (a.life && eff > 0.1) a.life.joy = clamp((a.life.joy ?? 0) + 0.01);
    if (sess) { sess.peak = Math.max(sess.peak, n); this.storyFor(sess, a, n); }
    if (nov < 0.4 && this.r.chance(0.15)) s.remember(a, T.memTired(this.labelOf(key)));
    else if (nov > 0.9 && eff > 0.15 && this.r.chance(0.1)) s.remember(a, T.memNice(this.labelOf(key)));
  }

  labelOf(key: string) { return this.acts().find((x) => x.key === key)?.label ?? this.kidGames.find((x) => x.key === key)?.label ?? (key === "kinder" ? T.kidsGathering : key); }

  private storyFor(sess: Session, a: Agent, n: number) {
    const s = this.s, r = this.r;
    const ids = [...sess.ids].slice(0, 4).concat(a.info.id);
    const L = (id?: string) => (id ? s.agents.get(id) : undefined);
    switch (sess.kind) {
      case "kegeln":
        if (n >= 5) {
          const sunday = s.isSunday();
          const w = r.pick(ids.map((id) => s.agents.get(id)!).filter(Boolean));
          if (sunday && n >= 7) s.story("freizeit:kegelturnier", 20, "festival", T.kegelturnier(n, w.info.name), [w.info.id], 0);
          else s.story("freizeit:kegeln", 16, "misc", T.kegeln(n, w.info.name), [w.info.id], 0);
        }
        break;
      case "tanz":
        if (n >= 7) { const m = L(sess.leader); s.story("freizeit:tanz", 9, "festival", T.tanzStory(n, m?.info.name), m ? [m.info.id] : [], 0); }
        break;
      case "erzaehlen":
        { const m = L(sess.leader); if (m && n >= 3) s.sagen.evening(m, [...sess.ids].map((id) => s.agents.get(id)).filter((x): x is Agent => !!x?.alive)); } // [Culture]
        if (n >= 5) { const m = L(sess.leader); if (m) s.story("freizeit:erzaehlen", 12, "misc", T.erzaehlenStory(m.info.name, r.pick(T.erzaehlenTopics), n - 1), [m.info.id], 0); }
        break;
      case "chor":
        if (n >= 5) s.story("freizeit:chor", 21, "misc", T.chorStory(n), [], 0);
        break;
      case "wuerfeln":
        if (n >= 5 && r.chance(0.3)) s.story("freizeit:wuerfeln", 30, "misc", T.wuerfelnStory(a.info.name, a.info.sex), [a.info.id], 0);
        break;
      case "markt":
        if (n >= 10) s.story("freizeit:markt", 14, "festival", T.marktStory(n), [], 0);
        break;
      case "kinder":
        if (n >= 6) s.story("freizeit:kinder", 18, "misc", T.kinderStory(n, r.pick(T.kinderGames)), [], 0);
        break;
    }
  }

  /** the skittle alley: one player stands at the line and throws, the others wait beside the lane; everybody gets a turn */
  step() { this.skittles(); this.children(); }
  /** one child skips at a time, two swing; the others wait beside them for their turn */
  private children() {
    const x = this.sessions.get("kinder"), s = this.s, p = s.map.play; if (!x?.games || !p) return;
    const here = (k: string) => [...x.games!].filter(([, g]) => g === k).map(([id]) => s.agents.get(id)).filter((a): a is Agent => !!a?.alive && a.task?.kind === "fz_kinder" && a.phase === "do" && !a.inside && a.convId === undefined);
    for (const [key, spots] of [["seilspringen", [PLAY.rope]], ["schaukeln", PLAY.swings]] as const) {
      const L = here(key); if (!L.length) continue;
      L.sort((a, b) => (a.info.id < b.info.id ? -1 : 1));
      const n = Math.min(spots.length, L.length), at = L.length > n ? Math.floor(s.T / PLAY.turn) : 0, due = Array.from({ length: n }, (_, i) => L[(at + i) % L.length]!);
      // whoever sits already keeps the seat, the others take what is free
      const sits = (a: Agent) => spots.findIndex((o) => Math.hypot(a.x - p.x - o.x - 0.5, a.y - p.y - o.y - 0.5) < 0.5), on: (Agent | undefined)[] = spots.map((_, i) => due.find((a) => sits(a) === i));
      for (const a of due) if (!on.includes(a)) on[on.indexOf(undefined)] = a;
      L.forEach((a, i) => {
        const k = on.indexOf(a), o = k >= 0 ? spots[k]! : { x: key === "schaukeln" ? -2 + (i % 2) : 1 + (i % 2), y: i % 4 < 2 ? 1 : -1 }, t = { x: p.x + o.x, y: p.y + o.y };
        const there = Math.hypot(a.x - t.x - 0.5, a.y - t.y - 0.5) <= 0.15 && a.pathIdx >= a.path.length;
        a.task!.intentDo = k >= 0 && there ? T.kidsDo(T.kidGames[key]!.verb) : T.kidsWait; if (!s.walkable(t.y * s.map.width + t.x)) return;
        if (k >= 0 && !there && L.some((b) => b !== a && Math.hypot(b.x - t.x - 0.5, b.y - t.y - 0.5) < 0.5)) return; // let the other one off first
        a.task!.wander = { tiles: [t], next: Infinity }; if (a.pathIdx < a.path.length) return;
        if (Math.floor(a.x) !== t.x || Math.floor(a.y) !== t.y || (k >= 0 && !there)) s.planPath(a, t, k < 0); else a.facing = k >= 0 ? "s" : o.y < 0 ? "s" : "n";
      });
    }
  }
  private skittles() {
    const x = this.sessions.get("kegeln"), s = this.s;
    if (!x) return;
    const L = [...s.agents.values()].filter((a) => a.alive && a.task?.kind === "fz_kegeln" && a.phase === "do" && !a.inside && a.convId === undefined);
    if (!L.length) { x.turn = undefined; return; }
    const cx = Math.floor(x.x), cy = Math.floor(x.y);
    if (!L.some((a) => a.info.id === x.turn) || s.T >= (x.turnUntil ?? 0)) {
      const at = L.findIndex((a) => a.info.id === x.turn);
      x.turn = L[(at + 1) % L.length]!.info.id; x.turnUntil = s.T + 16;
      L.forEach((a, i) => { a.task!.intentDo = a.info.id === x.turn ? T.kegelnDo[i % 2]! : T.kegelnDo[i % 4 === 3 ? 3 : 2]!; });
    }
    let k = 0;
    for (const a of L) {
      const mine = a.info.id === x.turn;
      // beside the lane, never on it
      const spot = mine ? { x: cx - 1, y: cy } : { x: cx - (k >> 1) % 3 + 1, y: cy + (k % 2 ? 1 : -1) };
      if (!mine) k++;
      if (!s.walkable(spot.y * s.map.width + spot.x)) continue;
      a.task!.wander = { tiles: [spot], next: Infinity }; // stays there instead of strolling across the green
      if (a.pathIdx < a.path.length) continue; // on the way
      if (Math.floor(a.x) !== spot.x || Math.floor(a.y) !== spot.y || (mine && Math.hypot(a.x - spot.x - 0.5, a.y - spot.y - 0.5) > 0.2)) s.planPath(a, spot, !mine);
      else a.facing = mine ? "e" : spot.y < cy ? "s" : "n";
    }
  }

  // ------------------------------------------------------------ daily / view
  daily() {
    for (const [k, x] of this.sessions) if (x.until < this.s.T) this.sessions.delete(k);
    this.spots = undefined; // the map may have changed (new roads, houses)
    this.places(); // [Playground] there from the first day on
  }

  view() {
    const s = this.s, L = s.living();
    const gatherings: { kind: string; label: string; x: number; y: number; n: number }[] = [];
    const counts = new Map<string, number>();
    for (const a of L) { const k = a.task?.kind; if (k?.startsWith("fz_") && a.phase === "do") counts.set(k.slice(3), (counts.get(k.slice(3)) ?? 0) + 1); }
    for (const [k, x] of this.sessions) {
      if (x.until < s.T || x.enter) continue;
      const n = counts.get(k) ?? 0;
      if (n >= (k === "kegeln" || (k === "kinder" && s.map.play) ? 1 : 2)) gatherings.push({ kind: k, label: this.labelOf(k), x: x.x, y: x.y, n });
    }
    const b = L.length ? L.reduce((p, a) => p + (a.freizeit?.boredom ?? 0), 0) / L.length : 0;
    return { boredom: Math.round(b * 100) / 100, gatherings };
  }

  detail(a: Agent) {
    const f = this.ensure(a);
    const k = a.task?.kind?.startsWith("fz_") ? a.task.kind.slice(3) : undefined;
    const fav = Object.entries(f.like ?? {}).sort((p, q) => q[1] - p[1])[0];
    const seen = new Set<string>();
    const acts = f.recent.filter(([x]) => (seen.has(x) ? false : (seen.add(x), true))).slice(0, 4).map(([x]) => this.labelOf(x));
    const recent = [...this.s.naehe.recentDates(a), ...acts].slice(0, 4); // [Romance] dates first
    const date = a.task?.kind === "date" ? this.s.naehe.romanceText(a) : undefined;
    return { freizeit: { now: date ?? (k ? (k === "kinder" ? T.kidsNow : this.labelOf(k)) : undefined), recent, liebste: fav && fav[1] > 0.1 ? this.labelOf(fav[0]) : undefined } };
  }

  private c(k: string, n = 1) { this.cnt[k] = (this.cnt[k] ?? 0) + n; }
  debug() {
    const L = this.s.living();
    const b = L.reduce((p, a) => p + (a.freizeit?.boredom ?? 0), 0) / (L.length || 1);
    const acts = Object.entries(this.cnt).filter(([k]) => k.startsWith("act.") && k.split(".").length === 2).sort((p, q) => q[1] - p[1]).map(([k, n]) => `${k.slice(4)}:${n}`).join(" ");
    return `boredom avg ${b.toFixed(2)} >0.7: ${L.filter((a) => (a.freizeit?.boredom ?? 0) > 0.7).length} | ${acts} | jeff ${this.cnt.jeff ?? 0}`;
  }
}
