/* engine.js - logica condivisa (browser + Node): geometria, regole, mosse, solver */
(function (root) {
  'use strict';
  const BW = 600, BH = 760;
  const PIN_DEPTH = 19;   // una vite "attraversa" una forma se e' dentro di almeno questo margine
  const CLEAR = 22;       // una vite e' "fuori" da una forma se dista almeno questo margine
  const R_COV = 19;       // un foro/vite e' "coperto" se il bordo di una forma e' piu' vicino di questo
  const SCREW_R = 17;

  // ---------- utilita' ----------
  function popcnt(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return Math.imul((x + (x >>> 4)) & 0x0F0F0F0F, 0x01010101) >>> 24;
  }
  function lowBit(x) { return 31 - Math.clz32(x & -x); }

  // ---------- geometria ----------
  function polyArea(p) {
    let a = 0;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
    return a / 2;
  }
  function polyCentroid(p) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const c = p[j][0] * p[i][1] - p[i][0] * p[j][1];
      a += c; cx += (p[j][0] + p[i][0]) * c; cy += (p[j][1] + p[i][1]) * c;
    }
    a /= 2;
    return { x: cx / (6 * a), y: cy / (6 * a), area: Math.abs(a) };
  }
  // momento d'inerzia (densita' 1) rispetto al baricentro
  function polyInertia(p, c) {
    let s = 0;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const x0 = p[j][0] - c.x, y0 = p[j][1] - c.y, x1 = p[i][0] - c.x, y1 = p[i][1] - c.y;
      const cr = x0 * y1 - x1 * y0;
      s += cr * (x0 * x0 + x0 * x1 + x1 * x1 + y0 * y0 + y0 * y1 + y1 * y1);
    }
    return Math.abs(s / 12);
  }
  function signedDist(px, py, pts) {
    let inside = false, minD = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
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
  function rotPts(pts, cx, cy, ang) {
    const c = Math.cos(ang), s = Math.sin(ang);
    return pts.map(p => {
      const x = p[0] - cx, y = p[1] - cy;
      return [cx + x * c - y * s, cy + x * s + y * c];
    });
  }
  function normAng(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a <= -Math.PI) a += 2 * Math.PI;
    return a;
  }

  // ---------- preparazione livello ----------
  // level: {shapes:[{pts:[[x,y]..], mat, type}], screws:[{x,y,own}], free:[{x,y}], extra?:[..]}
  function coverBits(LD, poly) {
    let m = 0;
    for (let h = 0; h < LD.holes.length; h++) {
      if (signedDist(LD.holes[h].x, LD.holes[h].y, poly) < R_COV) m |= (1 << h);
    }
    return m;
  }
  function prepare(level) {
    const shapes = level.shapes, n = shapes.length, screws = level.screws, S = screws.length;
    const holes = screws.map(s => ({ x: s.x, y: s.y })).concat(level.free.map(f => ({ x: f.x, y: f.y })));
    const LD = {
      n, S, H: holes.length, holes, level, shapes,
      head: screws.map(s => s.own),
      F0: new Array(n).fill(0), cen: [], area: [], Ic: [], covInit: [], rest: [],
      holeMask: 0, _covT: new Int32Array(n), lock: level.lock !== false
    };
    // ordine di sovrapposizione per coppia: di base vince l'indice piu' alto; level.over = [[sopra, sotto], ...]
    // puo' rovesciare singole coppie (intreccio: A sopra B, B sopra C, C sopra A)
    const ab = []; for (let a = 0; a < n; a++) { ab.push(new Array(n).fill(false)); for (let b = 0; b < a; b++) ab[a][b] = true; }
    for (const [u, l] of (level.over || [])) { ab[u][l] = true; ab[l][u] = false; }
    LD.ab = ab; LD.upper = [];
    for (let h = 0; h < n; h++) { const up = []; for (let t = 0; t < n; t++) if (t !== h && ab[t][h]) up.push(t); LD.upper.push(up); }
    for (let s = 0; s < S; s++) {
      const o = LD.head[s];
      for (let i = 0; i < n; i++) {
        if ((i === o || ab[o][i]) && signedDist(screws[s].x, screws[s].y, shapes[i].pts) <= -PIN_DEPTH) LD.F0[i] |= (1 << s);
      }
    }
    for (let h = 0; h < LD.H; h++) LD.holeMask |= (1 << h);
    for (let i = 0; i < n; i++) {
      const c = polyCentroid(shapes[i].pts);
      LD.cen.push({ x: c.x, y: c.y }); LD.area.push(c.area);
      LD.Ic.push(polyInertia(shapes[i].pts, c));
      LD.covInit.push(coverBits(LD, shapes[i].pts));
      const r = new Array(S).fill(null);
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

  // aggiunge un foro (bonus) e aggiorna le tabelle di copertura
  function addHole(LD, x, y) {
    const q = LD.holes.length;
    if (q >= 30) return -1;
    LD.holes.push({ x, y }); LD.H++;
    LD.holeMask |= (1 << q);
    for (let i = 0; i < LD.n; i++) {
      if (signedDist(x, y, LD.shapes[i].pts) < R_COV) LD.covInit[i] |= (1 << q);
      for (let s = 0; s < LD.S; s++) {
        const r = LD.rest[i][s];
        if (r && signedDist(x, y, r.poly) < R_COV) r.cov |= (1 << q);
      }
    }
    return q;
  }
  // posizione libera per un foro extra: non coperta in nessuna posa
  function findExtraHole(LD, rnd) {
    let best = null, bestD = -1;
    for (let k = 0; k < 900; k++) {
      const x = 44 + (rnd ? rnd() : Math.random()) * (BW - 88), y = 44 + (rnd ? rnd() : Math.random()) * (BH - 88);
      let ok = true, md = 1e9;
      for (const h of LD.holes) { const d = Math.hypot(h.x - x, h.y - y); if (d < 50) { ok = false; break; } md = Math.min(md, d); }
      if (!ok) continue;
      for (let i = 0; i < LD.n && ok; i++) {
        if (signedDist(x, y, LD.shapes[i].pts) < R_COV + 8) ok = false;
        for (let s = 0; s < LD.S && ok; s++) { const r = LD.rest[i][s]; if (r && signedDist(x, y, r.poly) < R_COV + 8) ok = false; }
      }
      if (ok && md > bestD) { bestD = md; best = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }; }
    }
    return best;
  }

  // ---------- stato logico ----------
  // st = {left, occ}: left = bitmask delle viti gia' mosse; occ = fori occupati da viti mosse (gettoni)
  function pinsOf(LD, i, left) { return LD.F0[i] & ~left; }
  function covOf(LD, i, pins) {
    const c = popcnt(pins);
    if (c >= 2) return LD.covInit[i];
    const r = LD.rest[i][31 - Math.clz32(pins)];
    return r ? r.cov : LD.covInit[i];
  }
  // posa logica di una forma: {rest: info|null}
  function polyOf(LD, i, left) {
    const pins = pinsOf(LD, i, left);
    if (pins === 0) return null;
    if (popcnt(pins) >= 2) return LD.shapes[i].pts;
    const r = LD.rest[i][31 - Math.clz32(pins)];
    return r ? r.poly : LD.shapes[i].pts;
  }
  function covers(LD, left) {
    const covT = LD._covT; let all = 0;
    for (let i = 0; i < LD.n; i++) {
      const p = LD.F0[i] & ~left;
      if (p === 0) { covT[i] = 0; continue; }
      const m = covOf(LD, i, p); covT[i] = m; all |= m;
    }
    return all;
  }
  function isBlocked(LD, left, s) {
    // dopo covers(): controlla se la vite s (non mossa) e' coperta da una forma sopra di lei
    const covT = LD._covT, up = LD.upper[LD.head[s]];
    for (let k = 0; k < up.length; k++) {
      const T = up[k];
      if ((LD.F0[T] & ~left) !== 0 && ((covT[T] >> s) & 1)) return true;
    }
    return false;
  }
  function isWin(LD, left) {
    for (let i = 0; i < LD.n; i++) if (LD.F0[i] & ~left) return false;
    return true;
  }
  // info sulle mosse: {sources:[fori da cui si puo' prelevare], free: maschera dei fori di destinazione}
  function legal(LD, st) {
    const S = LD.S, left = st.left, occ = st.occ;
    const all = covers(LD, left);
    const unmoved = ((1 << S) - 1) & ~left;
    const occupied = occ | unmoved;
    const free = LD.holeMask & ~occupied & ~all;
    const sources = [];
    for (let s = 0; s < S; s++) {
      if (!((unmoved >> s) & 1)) continue;
      if (!isBlocked(LD, left, s)) sources.push(s);
    }
    if (!LD.lock) for (let t = 0; t < LD.H; t++) if ((occ >> t) & 1) sources.push(t);
    return { sources, free, covAll: all };
  }
  function apply(LD, st, from, to) {
    if (from < LD.S && !((st.left >> from) & 1)) return { left: st.left | (1 << from), occ: st.occ | (1 << to) };
    return { left: st.left, occ: (st.occ & ~(1 << from)) | (1 << to) };
  }
  function isLegal(LD, st, from, to) {
    const L = legal(LD, st);
    return L.sources.indexOf(from) >= 0 && ((L.free >> to) & 1) === 1;
  }
  function keyOf(st) { return st.left * 1073741824 + st.occ; }
  function heur(LD, left) {
    let u = 0;
    for (let i = 0; i < LD.n; i++) u |= (LD.F0[i] & ~left);
    return popcnt(u);
  }
  function initialState() { return { left: 0, occ: 0 }; }

  // ---------- solver best-first ----------
  class Solver {
    constructor(LD, st, opt) {
      opt = opt || {};
      this.LD = LD; this.w = opt.w || 3; this.cap = opt.cap || 60000;
      this.L = []; this.O = []; this.G = []; this.P = []; this.M = [];
      this.heap = []; this.F = []; this.visited = new Map();
      this.expanded = 0; this.status = 'running'; this.goal = -1;
      if (isWin(LD, st.left)) { this.status = 'solved'; this.goal = 0; this._push(st, 0, -1, -1); return; }
      const id = this._push(st, 0, -1, -1);
      this.visited.set(keyOf(st), 0);
      this._heapPush(id);
    }
    _push(st, g, par, mv) {
      const id = this.L.length;
      this.L.push(st.left); this.O.push(st.occ); this.G.push(g); this.P.push(par); this.M.push(mv);
      this.F.push(g + this.w * heur(this.LD, st.left) + id * 1e-9);
      return id;
    }
    _heapPush(id) {
      const h = this.heap, F = this.F; h.push(id);
      let i = h.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (F[h[p]] <= F[h[i]]) break; const t = h[p]; h[p] = h[i]; h[i] = t; i = p; }
    }
    _heapPop() {
      const h = this.heap, F = this.F, top = h[0], last = h.pop();
      if (h.length) {
        h[0] = last; let i = 0;
        for (;;) {
          let l = 2 * i + 1, r = l + 1, m = i;
          if (l < h.length && F[h[l]] < F[h[m]]) m = l;
          if (r < h.length && F[h[r]] < F[h[m]]) m = r;
          if (m === i) break;
          const t = h[m]; h[m] = h[i]; h[i] = t; i = m;
        }
      }
      return top;
    }
    step(maxNodes, deadline) {
      if (this.status !== 'running') return this.status;
      const LD = this.LD;
      let cnt = 0;
      while (this.heap.length) {
        if (cnt >= maxNodes || (deadline && cnt % 64 === 0 && performance.now() > deadline)) return 'running';
        if (this.expanded >= this.cap) { this.status = 'cap'; return this.status; }
        const id = this._heapPop(); cnt++; this.expanded++;
        const st = { left: this.L[id], occ: this.O[id] }, g = this.G[id];
        const info = legal(LD, st);
        for (const from of info.sources) {
          for (let to = 0; to < LD.H; to++) {
            if (!((info.free >> to) & 1)) continue;
            const ns = apply(LD, st, from, to), k = keyOf(ns);
            const pg = this.visited.get(k);
            if (pg !== undefined && pg <= g + 1) continue;
            this.visited.set(k, g + 1);
            const nid = this._push(ns, g + 1, id, from * 32 + to);
            if (isWin(LD, ns.left)) { this.status = 'solved'; this.goal = nid; return this.status; }
            this._heapPush(nid);
          }
        }
      }
      this.status = 'dead';
      return this.status;
    }
    path() {
      if (this.goal < 0) return null;
      const out = []; let id = this.goal;
      while (this.P[id] >= 0) { out.push([this.M[id] >> 5, this.M[id] & 31]); id = this.P[id]; }
      return out.reverse();
    }
  }
  function solve(LD, st, opt) {
    const s = new Solver(LD, st, opt);
    s.step(Infinity);
    return { status: s.status, path: s.path(), expanded: s.expanded };
  }

  const API = {
    BW, BH, PIN_DEPTH, CLEAR, R_COV, SCREW_R,
    popcnt, lowBit, polyArea, polyCentroid, polyInertia, signedDist, rotPts, normAng,
    prepare, addHole, findExtraHole, legal, apply, isLegal, keyOf, isWin, heur, covers, isBlocked,
    pinsOf, polyOf, initialState, Solver, solve
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Engine = API;
})(typeof window !== 'undefined' ? window : globalThis);
