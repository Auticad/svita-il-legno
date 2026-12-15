/* Motore di gioco: geometria, regole, mosse, solver.
 * Porting 1:1 di tools/engine.js; il backend Java (engine/*.java) e' verificato contro gli stessi dati. */
import type { Legal, Level, LevelData, Pt, RestPose, State } from './types';

export const BW = 600;
export const BH = 760;
export const PIN_DEPTH = 19; // una vite "attraversa" una forma se e' dentro di almeno questo margine
export const R_COV = 19; // un foro e' "coperto" se il bordo di una forma e' piu' vicino di questo
export const SCREW_R = 17;

// ---------- utilita' ----------
export function popcnt(x: number): number {
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/** indice del bit piu' alto */
export function highBit(x: number): number { return 31 - Math.clz32(x); }

// ---------- geometria ----------
export function polyCentroid(p: Pt[]): { x: number; y: number; area: number } {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const c = p[j][0] * p[i][1] - p[i][0] * p[j][1];
    a += c; cx += (p[j][0] + p[i][0]) * c; cy += (p[j][1] + p[i][1]) * c;
  }
  a /= 2;
  return { x: cx / (6 * a), y: cy / (6 * a), area: Math.abs(a) };
}

/** momento d'inerzia (densita' 1) rispetto al baricentro */
export function polyInertia(p: Pt[], c: { x: number; y: number }): number {
  let s = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const x0 = p[j][0] - c.x, y0 = p[j][1] - c.y, x1 = p[i][0] - c.x, y1 = p[i][1] - c.y;
    const cr = x0 * y1 - x1 * y0;
    s += cr * (x0 * x0 + x0 * x1 + x1 * x1 + y0 * y0 + y0 * y1 + y1 * y1);
  }
  return Math.abs(s / 12);
}

/** distanza con segno dal bordo: negativa dentro il poligono */
export function signedDist(px: number, py: number, pts: Pt[]): number {
  let inside = false, minD = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    const dx = xj - xi, dy = yj - yi;
    let t = ((px - xi) * dx + (py - yi) * dy) / (dx * dx + dy * dy || 1);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = xi + t * dx - px, qy = yi + t * dy - py;
    const d = qx * qx + qy * qy;
    if (d < minD) minD = d;
  }
  const d = Math.sqrt(minD);
  return inside ? -d : d;
}

export function rotPts(pts: Pt[], cx: number, cy: number, ang: number): Pt[] {
  const c = Math.cos(ang), s = Math.sin(ang);
  return pts.map((p) => {
    const x = p[0] - cx, y = p[1] - cy;
    return [cx + x * c - y * s, cy + x * s + y * c] as Pt;
  });
}

export function normAng(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a <= -Math.PI) a += 2 * Math.PI;
  return a;
}

// ---------- preparazione livello ----------
function coverBits(LD: Pick<LevelData, 'holes'>, poly: Pt[]): number {
  let m = 0;
  for (let h = 0; h < LD.holes.length; h++) {
    if (signedDist(LD.holes[h].x, LD.holes[h].y, poly) < R_COV) m |= 1 << h;
  }
  return m;
}

export function prepare(level: Level): LevelData {
  const shapes = level.shapes, n = shapes.length, screws = level.screws, S = screws.length;
  const holes = screws.map((s) => ({ x: s.x, y: s.y })).concat(level.free.map((f) => ({ x: f.x, y: f.y })));
  const LD: LevelData = {
    n, S, H: holes.length, holes, level, shapes,
    head: screws.map((s) => s.own),
    F0: new Array<number>(n).fill(0), cen: [], area: [], Ic: [], covInit: [], rest: [],
    holeMask: 0, covT: new Int32Array(n), lock: true, ab: [], upper: []
  };
  // ordine di sovrapposizione per coppia: di base vince l'indice piu' alto; level.over puo' rovesciare singole coppie
  // (intreccio vero: A sopra B, B sopra C, C sopra A)
  const ab: boolean[][] = [];
  for (let a = 0; a < n; a++) {
    ab.push(new Array<boolean>(n).fill(false));
    for (let b = 0; b < a; b++) ab[a][b] = true;
  }
  for (const [u, l] of level.over ?? []) { ab[u][l] = true; ab[l][u] = false; }
  LD.ab = ab;
  for (let h = 0; h < n; h++) {
    const up: number[] = [];
    for (let t = 0; t < n; t++) if (t !== h && ab[t][h]) up.push(t);
    LD.upper.push(up);
  }
  for (let s = 0; s < S; s++) {
    const o = LD.head[s];
    for (let i = 0; i < n; i++) {
      if ((i === o || ab[o][i]) && signedDist(screws[s].x, screws[s].y, shapes[i].pts) <= -PIN_DEPTH) LD.F0[i] |= 1 << s;
    }
  }
  for (let h = 0; h < LD.H; h++) LD.holeMask |= 1 << h;
  for (let i = 0; i < n; i++) {
    const c = polyCentroid(shapes[i].pts);
    LD.cen.push({ x: c.x, y: c.y }); LD.area.push(c.area);
    LD.Ic.push(polyInertia(shapes[i].pts, c));
    LD.covInit.push(coverBits(LD, shapes[i].pts));
    const r: (RestPose | null)[] = new Array<RestPose | null>(S).fill(null);
    for (let s = 0; s < S; s++) {
      if (!(LD.F0[i] & (1 << s))) continue;
      const px = screws[s].x, py = screws[s].y;
      const rx = c.x - px, ry = c.y - py, d = Math.hypot(rx, ry);
      if (d < 8) { r[s] = null; continue; }
      const alpha = Math.atan2(ry, rx);
      const ang = normAng(Math.PI / 2 - alpha);
      const poly = rotPts(shapes[i].pts, px, py, ang);
      const Ip = LD.Ic[i] + c.area * d * d;
      r[s] = { ang, alpha, d, Ip, poly, cov: coverBits(LD, poly), px, py };
    }
    LD.rest.push(r);
  }
  return LD;
}

// ---------- stato logico ----------
// st = {left, occ}: left = bitmask delle viti gia' mosse; occ = fori occupati da viti mosse
export function pinsOf(LD: LevelData, i: number, left: number): number { return LD.F0[i] & ~left; }

function covOf(LD: LevelData, i: number, pins: number): number {
  if (popcnt(pins) >= 2) return LD.covInit[i];
  const r = LD.rest[i][highBit(pins)];
  return r ? r.cov : LD.covInit[i];
}

/** posa logica di una forma: poligono corrente (null se non e' piu' fissata) */
export function polyOf(LD: LevelData, i: number, left: number): Pt[] | null {
  const pins = pinsOf(LD, i, left);
  if (pins === 0) return null;
  if (popcnt(pins) >= 2) return LD.shapes[i].pts;
  const r = LD.rest[i][highBit(pins)];
  return r ? r.poly : LD.shapes[i].pts;
}

export function covers(LD: LevelData, left: number): number {
  const covT = LD.covT;
  let all = 0;
  for (let i = 0; i < LD.n; i++) {
    const p = LD.F0[i] & ~left;
    if (p === 0) { covT[i] = 0; continue; }
    const m = covOf(LD, i, p);
    covT[i] = m; all |= m;
  }
  return all;
}

/** dopo covers(): la vite s (non mossa) e' coperta da un pezzo che le sta sopra? */
export function isBlocked(LD: LevelData, left: number, s: number): boolean {
  const covT = LD.covT, up = LD.upper[LD.head[s]];
  for (let k = 0; k < up.length; k++) {
    const T = up[k];
    if ((LD.F0[T] & ~left) !== 0 && ((covT[T] >> s) & 1)) return true;
  }
  return false;
}

export function isWin(LD: LevelData, left: number): boolean {
  for (let i = 0; i < LD.n; i++) if (LD.F0[i] & ~left) return false;
  return true;
}

/** mosse possibili: viti prelevabili, maschera dei fori di destinazione liberi, fori coperti */
export function legal(LD: LevelData, st: State): Legal {
  const S = LD.S, left = st.left, occ = st.occ;
  const all = covers(LD, left);
  const unmoved = ((1 << S) - 1) & ~left;
  const occupied = occ | unmoved;
  const free = LD.holeMask & ~occupied & ~all;
  const sources: number[] = [];
  for (let s = 0; s < S; s++) {
    if (!((unmoved >> s) & 1)) continue;
    if (!isBlocked(LD, left, s)) sources.push(s);
  }
  if (!LD.lock) for (let t = 0; t < LD.H; t++) if ((occ >> t) & 1) sources.push(t);
  return { sources, free, covAll: all };
}

export function apply(LD: LevelData, st: State, from: number, to: number): State {
  if (from < LD.S && !((st.left >> from) & 1)) return { left: st.left | (1 << from), occ: st.occ | (1 << to) };
  return { left: st.left, occ: (st.occ & ~(1 << from)) | (1 << to) };
}

export function isLegal(LD: LevelData, st: State, from: number, to: number): boolean {
  const L = legal(LD, st);
  return L.sources.indexOf(from) >= 0 && ((L.free >> to) & 1) === 1;
}

export function keyOf(st: State): number { return st.left * 1073741824 + st.occ; }

export function heur(LD: LevelData, left: number): number {
  let u = 0;
  for (let i = 0; i < LD.n; i++) u |= LD.F0[i] & ~left;
  return popcnt(u);
}

export function initialState(): State { return { left: 0, occ: 0 }; }

// ---------- solver best-first pesato ----------
export interface SolverOptions { w?: number; cap?: number }

export class Solver {
  status: 'running' | 'solved' | 'dead' | 'cap' = 'running';
  expanded = 0;
  private goal = -1;
  private readonly w: number;
  private readonly cap: number;
  private readonly L: number[] = [];
  private readonly O: number[] = [];
  private readonly G: number[] = [];
  private readonly P: number[] = [];
  private readonly M: number[] = [];
  private readonly F: number[] = [];
  private readonly heap: number[] = [];
  private readonly visited = new Map<number, number>();

  constructor(private readonly LD: LevelData, st: State, opt: SolverOptions = {}) {
    this.w = opt.w ?? 3;
    this.cap = opt.cap ?? 60000;
    if (isWin(LD, st.left)) { this.status = 'solved'; this.goal = 0; this.push(st, 0, -1, -1); return; }
    const id = this.push(st, 0, -1, -1);
    this.visited.set(keyOf(st), 0);
    this.heapPush(id);
  }

  private push(st: State, g: number, par: number, mv: number): number {
    const id = this.L.length;
    this.L.push(st.left); this.O.push(st.occ); this.G.push(g); this.P.push(par); this.M.push(mv);
    this.F.push(g + this.w * heur(this.LD, st.left) + id * 1e-9);
    return id;
  }

  private heapPush(id: number): void {
    const h = this.heap, F = this.F;
    h.push(id);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (F[h[p]] <= F[h[i]]) break;
      const t = h[p]; h[p] = h[i]; h[i] = t; i = p;
    }
  }

  private heapPop(): number {
    const h = this.heap, F = this.F, top = h[0], last = h.pop() as number;
    if (h.length) {
      h[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < h.length && F[h[l]] < F[h[m]]) m = l;
        if (r < h.length && F[h[r]] < F[h[m]]) m = r;
        if (m === i) break;
        const t = h[m]; h[m] = h[i]; h[i] = t; i = m;
      }
    }
    return top;
  }

  /** espande al piu' maxNodes nodi (o fino alla scadenza in ms di performance.now) */
  step(maxNodes: number, deadline?: number): 'running' | 'solved' | 'dead' | 'cap' {
    if (this.status !== 'running') return this.status;
    const LD = this.LD;
    let cnt = 0;
    while (this.heap.length) {
      if (cnt >= maxNodes || (deadline && cnt % 64 === 0 && performance.now() > deadline)) return 'running';
      if (this.expanded >= this.cap) { this.status = 'cap'; return this.status; }
      const id = this.heapPop(); cnt++; this.expanded++;
      const st: State = { left: this.L[id], occ: this.O[id] }, g = this.G[id];
      const info = legal(LD, st);
      for (const from of info.sources) {
        for (let to = 0; to < LD.H; to++) {
          if (!((info.free >> to) & 1)) continue;
          const ns = apply(LD, st, from, to), k = keyOf(ns);
          const pg = this.visited.get(k);
          if (pg !== undefined && pg <= g + 1) continue;
          this.visited.set(k, g + 1);
          const nid = this.push(ns, g + 1, id, from * 32 + to);
          if (isWin(LD, ns.left)) { this.status = 'solved'; this.goal = nid; return this.status; }
          this.heapPush(nid);
        }
      }
    }
    this.status = 'dead';
    return this.status;
  }

  path(): [number, number][] | null {
    if (this.goal < 0) return null;
    const out: [number, number][] = [];
    let id = this.goal;
    while (this.P[id] >= 0) { out.push([this.M[id] >> 5, this.M[id] & 31]); id = this.P[id]; }
    return out.reverse();
  }
}

export function solve(LD: LevelData, st: State, opt?: SolverOptions): { status: string; path: [number, number][] | null; expanded: number } {
  const s = new Solver(LD, st, opt);
  s.step(Infinity);
  return { status: s.status, path: s.path(), expanded: s.expanded };
}
