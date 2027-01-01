// [Smaller download] The scenes that are not needed for the first picture: fairs, trams, circus tents, the cable car and all the other things a village
// earns over the years. main3d.ts fetches this file by itself (`import("./three/szenen.ts")`) while the ground and the houses are being built.
import type * as THREE from "three";
import type { Building, Season, Stats, WorldMap } from "../../shared/protocol.ts";
import type { AgentView } from "../state.ts";
import { DramaFx } from "./drama3d.ts"; // [Drama] burning houses, wolves
import { SmithyFx } from "./smithy3d.ts"; // [Smithy] charcoal stack, ore mine, anvil sparks
import { HafenFx } from "./hafen3d.ts"; // [Harbour]
import { BuehneFx } from "./buehne3d.ts"; // [Stage]
import { WerkFx } from "./werk3d.ts"; // [Beneath] [Great fair] [Inventors] [Saints] [Water works] and what else the newer expansions leave on the map
import { GassenFx } from "./gassen3d.ts"; // [Newcomers] [Rival town] [School of thought] [Medicine] [After dark]
import { WesenFx } from "./wesen3d.ts"; // [Being] light pillar, oracle glow, blessing sparks, curse cloud
import { GildenFx } from "./gilden3d.ts"; // [Guilds] watchmen's lanterns, Kollegium wisp / mist / backfire flash
import { EinweihungFx, entwTarget } from "./einweihung3d.ts"; // [Look2] garlands, petals, camera flight to projects
import { WissenFx } from "./wissen3d.ts"; // [Look2] discovered laws visible in the world
import { GeldFx } from "./geld3d.ts"; // [Money] decay, endowments, festival decorations, tents of the bondsmen
import { VerbundFx } from "./verbund3d.ts"; // [Country]
import { WuesteFx } from "./wueste3d.ts"; // [Desert] [Far trade]
import { KuesteFx } from "./kueste3d.ts"; // [Coast] [Mountains]
import { WeiteFx } from "./weite3d.ts"; // [Plains] [Deep forest]
import { EntwFx } from "./entw3d.ts"; // [Development] stone paths, lanterns, town wall, market stalls, stone bridge, covered wagons

import type { TownFx } from "./stadt3d.ts";

type H = (x: number, z: number) => number;
export interface SceneTime { /** seconds */ now: number; dt: number; /** minutes since the village was founded */ total: number; minute: number; day: number; clock: number; night: number; season: Season; /** what one looks at, from how far, and from where */ eye?: { x: number; z: number; dist: number; cam: THREE.Vector3 } }
export { entwTarget };
export class Scenes {
  readonly drama: DramaFx; readonly smithy: SmithyFx; readonly harbour: HafenFx; readonly stage: BuehneFx; readonly werk: WerkFx; /** [Smaller download] fetched once there is a grown town (stadt.ts) */ private town?: TownFx; readonly lanes: GassenFx;
  readonly being: WesenFx; readonly guilds: GildenFx; readonly entw: EntwFx; readonly feast: EinweihungFx; readonly laws: WissenFx; readonly money: GeldFx; readonly wide: WeiteFx; readonly shore: KuesteFx; readonly dunes: WuesteFx; readonly nation: VerbundFx;
  constructor(scene: THREE.Scene, h: H, water: H) {
    this.drama = new DramaFx(scene, h); this.smithy = new SmithyFx(scene, h); this.harbour = new HafenFx(scene, h, water); this.stage = new BuehneFx(scene, h); this.werk = new WerkFx(scene, h, water); this.lanes = new GassenFx(scene, h);
    this.being = new WesenFx(scene, h); this.guilds = new GildenFx(scene, h); this.entw = new EntwFx(scene, h); this.feast = new EinweihungFx(scene, h); this.laws = new WissenFx(scene, h, water); this.money = new GeldFx(scene, h); this.wide = new WeiteFx(scene, h); this.shore = new KuesteFx(scene, h, water); this.dunes = new WuesteFx(scene, h); this.nation = new VerbundFx(scene, h);
  }
  townHere(T: typeof TownFx, scene: THREE.Scene, h: H, water: H) { this.town ??= new T(scene, h, water); }
  update(st: Stats | null | undefined, map: WorldMap | undefined, buildings: Building[], agents: Map<string, AgentView>, plaza: { x: number; z: number }, t: SceneTime) {
    this.drama.update(st?.village, t.now); this.smithy.update(st?.smithy, buildings, t.now, t.dt); this.harbour.update(st?.harbour, map, buildings, t.total, t.clock, t.night); this.stage.update(st?.stage, t.clock, t.dt, t.night);
    this.lanes.update(st, buildings, plaza, t.clock, t.night); this.werk.day = t.day - 1; /* the leaves of the tree house */ this.werk.update(st, map, agents, buildings, plaza, t.minute, t.clock, t.night); if (this.town) { this.town.day = t.day - 1; this.town.update(st, map, agents, buildings, plaza, t.minute, t.clock, t.night); }
    this.being.update(st?.wesen, buildings, t.now, t.dt, t.night); this.guilds.update(agents, buildings, st?.gilden, t.night, t.now);
    this.entw.update(map, buildings, st?.entw, t.night, t.now, st?.gas?.on ? st.gas.lamps / st.gas.most : 0); // [Gas light]
    this.feast.update(buildings, st?.entw, t.now); this.laws.update(map, buildings, st?.entw, t.now, st?.economy?.fields); this.money.update(map, buildings, st?.entw, st?.geld, t.night, t.now); this.wide.update(st, map, buildings, agents, t, t.eye); this.shore.update(st, map, agents, t, t.eye); this.dunes.update(st, map, buildings, t, t.eye); this.nation.update(st, map, buildings, agents, plaza, t);
  }
}
