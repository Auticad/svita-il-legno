/* gen8.js - generatore con INTRECCIO VERO: ordine di sovrapposizione per coppia (ciclo A>B>C>A) */
const E = require('./engine.js'); const fs = require('fs');
const { signedDist, PIN_DEPTH, CLEAR, R_COV, BW, BH } = E;
const src = fs.readFileSync(__dirname + '/gen4.js', 'utf8').replace(/main\(\);\s*$/, 'module.exports={placeBar,mulberry32};');
const m = { exports: {} }; new Function('require', 'module', 'exports', 'process', '__dirname', src)(require, m, m.exports, process, __dirname);
const { placeBar, mulberry32 } = m.exports; const r1 = v => Math.round(v * 10) / 10;
const n = Number(process.argv[2] || 7), seed = Number(process.argv[3] || 1), tmax = Number(process.argv[4] || 120) * 1000, out = process.argv[5] || 'weave.json', FMAX = Number(process.argv[6] || 3), MINCYC = Number(process.argv[7] || 1);
const rnd = mulberry32(seed * 7919 + n), t0 = Date.now();
const PARK = [[48, 300], [48, 460], [552, 300], [552, 460], [200, 48], [400, 48]];
function area(p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; }
function clip(subj, cp) { // Sutherland-Hodgman, cp convesso
  const ccw = area(cp) > 0; let out = subj.map(p => p.slice());
  for (let i = 0; i < cp.length && out.length; i++) {
    const a = cp[i], b = cp[(i + 1) % cp.length], inp = out; out = [];
    const side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const inside = p => ccw ? side(p) >= 0 : side(p) <= 0;
    for (let k = 0; k < inp.length; k++) {
      const P = inp[k], Q = inp[(k + 1) % inp.length], ip = inside(P), iq = inside(Q);
      if (ip) out.push(P);
      if (ip !== iq) { const sp = side(P), sq = side(Q), t = sp / (sp - sq); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
    }
  }
  return out;
}
const ar = p => p.length < 3 ? 0 : Math.abs(area(p));
function geom(bars) {
  const shapes = bars.map(b => placeBar(b)), nn = bars.length, ov = [];
  for (let i = 0; i < nn; i++) { ov.push(new Array(nn).fill(0)); }
  for (let i = 0; i < nn; i++) for (let j = i + 1; j < nn; j++) { const a = ar(clip(shapes[i], shapes[j])); ov[i][j] = ov[j][i] = a; }
  return { shapes, ov };
}
function overList(bars) { const o = []; for (const k of bars.flip) { const [i, j] = k.split(',').map(Number); o.push([i, j]); } return o; }
function aboveFn(bars) { const set = new Set(bars.flip); return (a, b) => (a > b ? !set.has(b + ',' + a) : set.has(a + ',' + b)); }
function cycles(bars, G) {
  const nn = bars.length, ab = aboveFn(bars); let good = 0, bad = 0;
  for (let a = 0; a < nn; a++) for (let b = a + 1; b < nn; b++) { if (G.ov[a][b] < 30) continue;
    for (let c = b + 1; c < nn; c++) { if (G.ov[a][c] < 30 || G.ov[b][c] < 30) continue;
      const cyc = (ab(a, b) && ab(b, c) && ab(c, a)) || (ab(b, a) && ab(c, b) && ab(a, c)); if (!cyc) continue;
      const common = ar(clip(clip(G.shapes[a], G.shapes[b]), G.shapes[c])); if (common > 4) bad++; else good++; } }
  return { good, bad };
}
function build(bars, G) {
  const shapes = G.shapes.map(pts => ({ pts })); const screws = [];
  for (const sh of shapes) if (!sh.pts.every(p => p[0] > 24 && p[0] < BW - 24 && p[1] > 24 && p[1] < BH - 24)) return null;
  for (let i = 0; i < bars.length; i++) {
    const offs = bars[i].k === 3 ? [-1, 0, 1] : [-1, 1];
    for (const sgn of offs) {
      let ok = null; const trial = sgn === 0 ? [0, 14, -14, 24, -24] : [36, 44, 52, 60, 68, 76, 30];
      for (const off of trial) {
        const t = sgn === 0 ? off : sgn * (bars[i].L / 2 - off);
        const x = r1(bars[i].c[0] + t * Math.cos(bars[i].ang)), y = r1(bars[i].c[1] + t * Math.sin(bars[i].ang));
        if (x < 36 || x > BW - 36 || y < 36 || y > BH - 36) continue;
        let good = true;
        for (let j = 0; j < bars.length && good; j++) if (j !== i) { const d = signedDist(x, y, shapes[j].pts); if (d > -PIN_DEPTH && d < CLEAR) good = false; }
        for (const s of screws) if (good && Math.hypot(s.x - x, s.y - y) < 50) good = false;
        if (good) { ok = { x, y, own: i }; break; }
      }
      if (!ok) return null; screws.push(ok);
    }
  }
  if (screws.length > 23) return null;
  const cand = PARK.filter(([x, y]) => !shapes.some(sh => signedDist(x, y, sh.pts) < R_COV + 8) && !screws.some(s => Math.hypot(s.x - x, s.y - y) < 54)).map(([x, y]) => ({ x, y }));
  if (cand.length < 2) return null;
  return { shapes, screws, cand };
}
function analyze(LD, cap) {
  const memo = new Map(); let nodes = 0, over = false;
  function win(st) { if (E.isWin(LD, st.left)) return true; const k = E.keyOf(st); if (memo.has(k)) return memo.get(k);
    if (++nodes > cap) { over = true; return false; }
    const info = E.legal(LD, st); let r = false;
    for (const f of info.sources) { for (let t = 0; t < LD.H && !r; t++) if ((info.free >> t) & 1) if (win(E.apply(LD, st, f, t))) r = true; if (r) break; }
    memo.set(k, r); return r; }
  if (!win(E.initialState()) || over) return null;
  let st = E.initialState(), extra = 0, trap = 0, forced = 0, N = 0; const path = [], steps = [];
  while (!E.isWin(LD, st.left)) {
    const info = E.legal(LD, st), ms = []; for (const f of info.sources) for (let t = 0; t < LD.H; t++) if ((info.free >> t) & 1) ms.push([f, t]);
    const good = ms.filter(mv => win(E.apply(LD, st, mv[0], mv[1]))); if (over) return null;
    steps.push({ legal: ms.length, good: good.length }); extra += good.length - 1; trap += ms.length - good.length; if (good.length === 1) forced++; N++;
    path.push(good[0]); st = E.apply(LD, st, good[0][0], good[0][1]);
  }
  return { extra, trap, forced, N, path, steps };
}
function evalBars(bars) {
  const G = geom(bars), cy = cycles(bars, G); if (cy.bad > 0 || cy.good < MINCYC) return null;
  const base = build(bars, G); if (!base) return null; let res = null;
  for (let F = 2; F <= Math.min(FMAX, base.cand.length); F++) {
    const lvl = { shapes: base.shapes, screws: base.screws, free: base.cand.slice(0, F), over: overList(bars) };
    let LD; try { LD = E.prepare(lvl); } catch (e) { continue; }
    const a = analyze(LD, 120000); if (!a) continue;
    const score = a.extra * 1.5 - a.forced * 2.5 - a.N * 0.5 + (F - 2) * 8;
    if (!res || score < res.score) res = { score, a, lvl, F, cyc: cy.good };
  }
  return res;
}
function rand() {
  const bars = []; for (let i = 0; i < n; i++) bars.push({ L: 230 + Math.floor(rnd() * 5) * 25, ang: Math.floor(rnd() * 12) * 15 * Math.PI / 180, c: [170 + rnd() * 260, 210 + rnd() * 340], k: rnd() < 0.35 ? 3 : 2 });
  bars.flip = new Set(); const G = geom(bars);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (G.ov[i][j] > 30 && rnd() < 0.5) bars.flip.add(i + ',' + j);
  return bars;
}
function mutate(bars) {
  const nb = bars.map(b => ({ L: b.L, ang: b.ang, c: b.c.slice(), k: b.k })); nb.flip = new Set(bars.flip);
  const t = rnd(), i = Math.floor(rnd() * n);
  if (t < 0.35) { nb[i].c[0] += (rnd() - .5) * 110; nb[i].c[1] += (rnd() - .5) * 110; }
  else if (t < 0.5) nb[i].ang += (Math.floor(rnd() * 5) - 2) * 15 * Math.PI / 180;
  else if (t < 0.6) nb[i].L = 230 + Math.floor(rnd() * 5) * 25;
  else if (t < 0.68) nb[i].k = nb[i].k === 3 ? 2 : 3;
  else { const G = geom(nb), pairs = []; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) if (G.ov[a][b] > 30) pairs.push(a + ',' + b); if (pairs.length) { const k = pairs[Math.floor(rnd() * pairs.length)]; if (nb.flip.has(k)) nb.flip.delete(k); else nb.flip.add(k); } }
  return nb;
}
let cur = null, curBars = null, best = null, it = 0;
while (Date.now() - t0 < tmax) {
  it++;
  const bars = cur && rnd() < 0.93 ? mutate(curBars) : rand();
  const e = evalBars(bars); if (!e) continue;
  const T = Math.max(0.5, 6 * (1 - (Date.now() - t0) / tmax));
  if (!cur || e.score < cur.score || rnd() < Math.exp((cur.score - e.score) / T)) { cur = e; curBars = bars; }
  if (!best || e.score < best.score) {
    best = e; fs.writeFileSync(out, JSON.stringify({ lvl: e.lvl, F: e.F, cyc: e.cyc, path: e.a.path, steps: e.a.steps, bars: bars.map(b => ({ L: b.L, ang: b.ang, c: b.c, k: b.k })) }));
    console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] it ${it} n=${n} S=${e.lvl.screws.length} F=${e.F} cicli=${e.cyc} mosse=${e.a.N} forzati=${e.a.forced}/${e.a.N} extra=${e.a.extra} vicoli=${e.a.trap} score=${e.score.toFixed(1)}`);
  }
}
console.log('fine', it);
