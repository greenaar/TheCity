// Procedural 3D buildings for every BuildingKind (see models/kinds.ts for the individual designs).
import { still } from "./still.ts"; // [Performance]
import * as THREE from "three";
import type { Building, Season } from "../../shared/protocol.ts";
import type { BuildingModel, ModelCtx } from "./api.ts";
import { Kit, disposeObject, setWindowsNight, strSeed, rng } from "./models/kit.ts";
import { setGlassTime } from "./models/surface.ts";
import { buildKind, type BCtx } from "./models/kinds.ts";
import { Smoke } from "./models/smoke.ts";
import { buildHouse } from "./models/house.ts"; // [Houses]
import { buildSite, isSiteKind } from "./models/sites.ts"; // [Transport] pit house, charcoal kiln, smelting furnace
import { buildWorkshop, isWorkshopKind } from "./models/workshops.ts"; // [Economy] brickworks, lime kiln, glassworks
import { addScaffold, buildBaustelle } from "./models/baustelle.ts"; // [Housing] construction sites + scaffolds
import { buildAltar } from "./models/altar.ts"; // [Being] stone pile / shrine / altar / temple / ruin
import { buildKollegium } from "./models/kollegium.ts"; // [Guilds] tower of the "Kollegium im Nebel"
import { isEntwKind } from "./models/arten.ts"; // [Development] schoolhouse, granary, tannery, watermill, bathhouse, library, infirmary, town hall

/** [Smaller download] the models of later buildings arrive after the start; until then such a building stands there without a body (scene.ts builds it anew) */
let later: typeof import("./models/entw.ts") | undefined;
export const giveModels = (m: typeof import("./models/entw.ts")) => { later = m; later.giveTown(town); };
let town: typeof import("./models/stadt.ts").buildTown | undefined; export const giveTown = (b: typeof town) => { town = b; later?.giveTown(b); };

/** [Stork nest] every building that is on screen right now, with its chimneys */
const ROOFS = new Map<string, { root: THREE.Object3D; flues: THREE.Vector3[] }>(), RAY = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0);
/** changes when the building was built anew */ export const roofOf = (id: string) => ROOFS.get(id)?.root.id;
/** the highest place in the middle of a roof, or the top of its first chimney; `v` changes when the building was built anew */
export function roofTop(id: string, flue: boolean): { x: number; y: number; z: number; v: number } | undefined {
  const R = ROOFS.get(id); if (!R) return undefined; R.root.updateWorldMatrix(true, true); const c = flue ? R.flues[0] : undefined; if (c) { const p = c.clone().applyMatrix4(R.root.matrixWorld); return { x: p.x, y: p.y, z: p.z, v: R.root.id }; }
  const at = new THREE.Vector3().setFromMatrixPosition(R.root.matrixWorld), y0 = at.y; let best: { x: number; y: number; z: number; v: number } | undefined;
  for (const [dx, dz] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12], [0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24]] as const) { RAY.set(new THREE.Vector3(at.x + dx, y0 + 12, at.z + dz), DOWN); const h = RAY.intersectObject(R.root, true).find((q) => (q.object as THREE.Mesh).isMesh && q.object.visible); if (h && (!best || h.point.y > best.y + 0.01)) best = { x: h.point.x, y: h.point.y, z: h.point.z, v: R.root.id }; }
  return best;
}

/** Rotation so that the local front (+Z) faces the door tile. */
export function doorRotation(b: Building): number {
  const { door } = b;
  if (door.y >= b.y + b.h) return 0;            // south
  if (door.y < b.y) return Math.PI;             // north
  if (door.x >= b.x + b.w) return Math.PI / 2;  // east
  if (door.x < b.x) return -Math.PI / 2;        // west
  return 0;
}

export function createBuilding(b: Building, ctx: ModelCtx): BuildingModel {
  const rot = doorRotation(b);
  const sideways = Math.abs(Math.sin(rot)) > 0.5;
  const W = sideways ? b.h : b.w, D = sideways ? b.w : b.h;
  const cx = b.x + b.w / 2, cz = b.y + b.h / 2;
  const baseY = ctx.heightAt(cx, cz);

  const c: BCtx = {
    kit: new Kit(ctx, 0.55, strSeed(b.id)), snow: new Kit(ctx), rnd: rng(strSeed(b.id + b.name)), ctx,
    chimneys: [], anims: [], extra: [],
  };
  if (b.kind === "house") { // [Houses] individual house from id seed + look (client/three/models/house.ts)
    const gy = (lx: number, lz: number) => {
      const wx = cx + lx * Math.cos(rot) + lz * Math.sin(rot), wz = cz - lx * Math.sin(rot) + lz * Math.cos(rot);
      return Math.max(-0.3, Math.min(0.3, ctx.heightAt(wx, wz) - baseY));
    };
    buildHouse({ kit: c.kit, snow: c.snow, chimneys: c.chimneys, gy }, b, W, D);
    if (b.construction !== undefined) addScaffold(c, b, W, D); // [Housing] extension / renovation in progress
  } else if (b.kind === "baustelle") buildBaustelle(c, b, W, D); // [Housing] new house growing with b.construction
  else if (isSiteKind(b.kind)) buildSite(b.kind, c, W, D, b.ausbau ?? 1); // [Transport]
  else if (isWorkshopKind(b.kind)) buildWorkshop(b.kind, c, W, D); // [Economy]
  else if (b.kind === "altar") buildAltar(c, b, W, D); // [Being]
  else if (b.kind === "kollegium") buildKollegium(c, b, W, D); // [Guilds]
  else if (isEntwKind(b.kind)) later?.buildEntw(c, b, W, D); // [Development]
  else if (b.construction !== undefined) { // [Villages] well, chapel or market of a hamlet still being built
    if (b.construction < 0.5) buildBaustelle(c, { construction: b.construction * 2, stufe: 1 }, W, D);
    else { buildKind(b.kind, c, W, D); addScaffold(c, { construction: b.construction, stufe: 1 }, W, D); }
  } else buildKind(b.kind, c, W, D, b.ausbau ?? 1, b.umbau);
  if (b.umbau !== undefined) addScaffold(c, { construction: b.umbau, stufe: 3 }, W, D, b.kind === "church" ? 2.3 : undefined); // [Building time] improved while in use

  const root = new THREE.Group();
  root.name = `building-${b.id}`;
  root.position.set(cx, baseY, cz);
  // [Free orientation] houses sit a little askew like in a grown village; public buildings only slightly
  const jit = ((strSeed(b.id + "#yaw") % 1000) / 1000 - 0.5) * 2;
  const freeYaw = b.kind === "house" || b.kind === "baustelle" ? 0.2 : 0.06; // ±11° / ±3.4°
  root.rotation.y = rot + jit * freeYaw;
  root.userData.buildingId = b.id;

  root.add(still(c.kit.build()));
  const snowGroup = c.snow.build(false);
  snowGroup.visible = ctx.season === "winter";
  root.add(still(snowGroup));
  for (const e of c.extra) {
    e.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    root.add(e);
  }

  ROOFS.set(b.id, { root, flues: c.chimneys }); // [Stork nest]
  let smoke: Smoke | null = null;
  if (c.chimneys.length) {
    smoke = new Smoke(c.chimneys);
    root.add(smoke.points);
  }

  let night = 0;
  let season: Season = ctx.season;
  const updateSmoke = () => {
    if (!smoke) return;
    const evening = 0.35 + night * 0.5;
    smoke.amount = Math.min(1, evening + (season === "winter" ? 0.35 : season === "autumn" ? 0.15 : 0));
  };
  updateSmoke();

  return {
    root,
    setNight(n: number) { night = n; setWindowsNight(n); updateSmoke(); },
    setSeason(s: Season) { season = s; snowGroup.visible = s === "winter"; updateSmoke(); },
    update(dt: number, t: number) {
      setGlassTime(t);
      for (const a of c.anims) a(dt, t);
      smoke?.update(dt, t);
    },
    dispose() { if (ROOFS.get(b.id)?.root === root) ROOFS.delete(b.id); disposeObject(root); smoke?.dispose(); },
  };
}
