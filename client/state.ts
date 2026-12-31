// Client-side world state (mirrors server messages) + interpolation bookkeeping.
import type { AgentDetail, AgentInfo, AgentState, Building, ChronicleEntry, DeadInfo, Stats, WorldMap, WorldTime } from "../shared/protocol.ts";
import type { BuildingSprite } from "./sprites.ts";
import type { TerrainLayer } from "./terrain.ts";

export interface AgentView {
  info: AgentInfo;
  st: AgentState;
  // interpolation (tile coords)
  fx: number; fy: number; /** [Fences] a step aside */ sx?: number; sy?: number; tx: number; ty: number; t0: number;
  x: number; y: number;  // current display position (tile coords)
  phase: number;         // walk cycle
  born: number;          // performance.now() when added (fade-in)
  seen: boolean;         // has received at least one state
}

export interface Ghost { info: AgentInfo; x: number; y: number; t: number; cause: string }

export interface StatSample { t: number; s: Stats }

export const S = {
  connected: false,
  map: null as WorldMap | null,
  terrain: null as TerrainLayer | null,
  buildings: [] as Building[],
  bSprites: new Map<string, BuildingSprite>(),
  buildingById: new Map<string, Building>(),
  dead: new Map<string, DeadInfo>(),     // [Search] the departed (from init + agentDied)
  infos: new Map<string, AgentInfo>(),   // includes dead (for names in chronicle)
  agents: new Map<string, AgentView>(),  // living
  ghosts: [] as Ghost[],
  time: null as WorldTime | null,
  stats: null as Stats | null,
  chronicle: [] as ChronicleEntry[],
  hist: [] as StatSample[],
  selected: null as string | null,
  hover: null as string | null,
  follow: false,
  detail: null as AgentDetail | null,
  rainUntil: 0,
  lastTick: 0,
  tickInterval: 200,
};

export const TICK_MS = 200;
