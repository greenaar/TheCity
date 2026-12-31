// [Land] [Villages] [Neighbours] marks and names on the minimap; the tab "Land" is in land.ts and is fetched later.
import type { LandView, PlaceKind, TownOut, VillageOut } from "../shared/protocol.ts";

export const COLOR: Record<PlaceKind, string> = {
  fertile: "#e8c860", berries: "#d0506a", mushrooms: "#c89a6a", hunting: "#8a6a3a",
  ore: "#8a90b8", timber: "#4a8a4a", spring: "#9ae0f0", scenic: "#e898d0", // [Finds]
  fishing: "#6ac0e8", clay: "#c07a50", stone: "#b8b8b0", ruins: "#e0d8c8",
};

/** small coloured diamonds for discovered places on the minimap */
export function drawPlaceMarks(x: CanvasRenderingContext2D, sx: number, sy: number, v: LandView | undefined) {
  if (!v) return;
  for (const p of v.places) {
    const cx = (p.x + 0.5) * sx, cy = (p.y + 0.5) * sy, r = 3.2;
    x.fillStyle = COLOR[p.kind];
    x.strokeStyle = "rgba(20,20,20,.8)"; x.lineWidth = 1;
    if (p.hazard) { x.strokeStyle = "#ff5030"; x.lineWidth = 1.8; } // [Finds] dangerous
    x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx + r, cy); x.lineTo(cx, cy + r); x.lineTo(cx - r, cy); x.closePath();
    x.fill(); x.stroke();
  }
}

/** [Villages] names of the hamlets and villages on the minimap */
export function drawVillages(x: CanvasRenderingContext2D, sx: number, sy: number, vs: VillageOut[] | undefined) {
  if (!vs?.length) return;
  x.save(); x.textAlign = "center"; x.lineJoin = "round";
  for (const h of vs) {
    x.font = `${h.village ? "bold 10px" : "9px"} sans-serif`;
    const cx = Math.max(22, Math.min(x.canvas.width - 22, (h.x + 0.5) * sx)), cy = Math.max(10, (h.y + 0.5) * sy - 5);
    x.strokeStyle = "rgba(20,16,10,.85)"; x.lineWidth = 3; x.strokeText(h.name, cx, cy);
    x.fillStyle = "#fff2cf"; x.fillText(h.name, cx, cy);
  }
  x.restore();
}

/** [Neighbours] signposts at the edge of the minimap */
export function drawTowns(x: CanvasRenderingContext2D, ts: TownOut[] | undefined) {
  if (!ts?.length) return;
  x.save(); x.font = "9px sans-serif"; x.lineJoin = "round"; x.strokeStyle = "rgba(20,16,10,.85)"; x.lineWidth = 3; x.textBaseline = "middle";
  const n = { east: 0, west: 0 };
  for (const t of ts) {
    const east = t.side === "east", y = x.canvas.height * 0.42 + n[t.side]++ * 13, label = east ? `${t.name} →` : `← ${t.name}`;
    x.textAlign = east ? "right" : "left"; const cx = east ? x.canvas.width - 4 : 4;
    x.strokeText(label, cx, y); x.fillStyle = t.stance < -0.4 ? "#ff9a80" : t.pact ? "#b8f0a0" : "#cfe4ff"; x.fillText(label, cx, y);
  }
  x.restore();
}
