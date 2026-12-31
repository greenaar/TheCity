// Grid A* (8-neighbourhood, no corner cutting). cost(i) = Infinity means blocked.

// [Performance] The arrays stay from one search to the next; a tile counts as untouched until it carries the number of the current one.
let G = new Float64Array(0), C = new Float64Array(0), came = new Int32Array(0), closed = new Uint32Array(0), touched = new Uint32Array(0), priced = new Uint32Array(0), run = 0;
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

export function astar(
  w: number, h: number,
  price: (i: number) => number,
  start: number, goal: number,
  minCost = 1,
): number[] | null {
  if (!Number.isInteger(start) || !Number.isInteger(goal)) return null; // half tiles would never be reached
  if (start === goal) return [start];
  if (!isFinite(price(goal))) return null;
  const n = w * h;
  if (G.length < n || run > 4e9) { G = new Float64Array(n); C = new Float64Array(n); came = new Int32Array(n); closed = new Uint32Array(n); touched = new Uint32Array(n); priced = new Uint32Array(n); run = 0; }
  const id = ++run;
  /** what a tile costs is asked once per search */
  const cost = (i: number) => { if (priced[i] === id) return C[i]!; priced[i] = id; return (C[i] = price(i)); };
  const gx = goal % w, gy = (goal / w) | 0;
  const heur = (i: number) => {
    const dx = Math.abs((i % w) - gx), dy = Math.abs(((i / w) | 0) - gy);
    return minCost * (Math.max(dx, dy) + 0.4142 * Math.min(dx, dy));
  };
  // binary heap of [f, i]
  const heapF: number[] = [], heapI: number[] = [];
  const push = (f: number, i: number) => {
    let k = heapF.length; heapF.push(f); heapI.push(i);
    while (k > 0) { const p = (k - 1) >> 1; if (heapF[p]! <= f) break;
      heapF[k] = heapF[p]!; heapI[k] = heapI[p]!; k = p; }
    heapF[k] = f; heapI[k] = i;
  };
  const pop = (): number => {
    const top = heapI[0]!; const lf = heapF.pop()!, li = heapI.pop()!;
    if (heapF.length) {
      let k = 0; const len = heapF.length;
      while (true) { let c = 2 * k + 1; if (c >= len) break;
        if (c + 1 < len && heapF[c + 1]! < heapF[c]!) c++;
        if (heapF[c]! >= lf) break;
        heapF[k] = heapF[c]!; heapI[k] = heapI[c]!; k = c; }
      heapF[k] = lf; heapI[k] = li;
    }
    return top;
  };
  G[start] = 0; came[start] = -1; touched[start] = id; push(heur(start), start);
  while (heapF.length) {
    const cur = pop();
    if (cur === goal) break;
    if (closed[cur] === id) continue;
    closed[cur] = id;
    const cx = cur % w, cy = (cur / w) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d]!, ny = cy + DY[d]!;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (closed[ni] === id) continue;
      const c = cost(ni);
      if (!isFinite(c)) continue;
      let step = c;
      if (d >= 4) {
        if (!isFinite(cost(cy * w + nx)) || !isFinite(cost(ny * w + cx))) continue; // no corner cutting
        step *= 1.4142;
      }
      const ng = G[cur]! + step;
      if (touched[ni] !== id || ng < G[ni]!) { touched[ni] = id; G[ni] = ng; came[ni] = cur; push(ng + heur(ni), ni); }
    }
  }
  if (touched[goal] !== id || came[goal] === -1) return null;
  const path: number[] = [];
  for (let i = goal; i !== -1; i = came[i]!) { path.push(i); if (i === start) break; }
  path.reverse();
  return path[0] === start ? path : null;
}
