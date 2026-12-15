const E = require('./engine.js'); const fs = require('fs');
const { signedDist, PIN_DEPTH, CLEAR, R_COV, BW, BH } = E;
const src = fs.readFileSync('gen4.js', 'utf8').replace(/main\(\);\s*$/, 'module.exports={placeBar,mulberry32};');
const m = { exports: {} }; new Function('require', 'module', 'exports', 'process', src)(require, m, m.exports, process);
const { placeBar, mulberry32 } = m.exports; const r1 = v => Math.round(v * 10) / 10;
const n = Number(process.argv[2] || 8), seed = Number(process.argv[3] || 1), tmax = Number(process.argv[4] || 200) * 1000, out = process.argv[5] || 'lock7.json', FMAX = Number(process.argv[6] || 3);
const rnd = mulberry32(seed * 977 + n), t0 = Date.now();
const PARK = [[48, 300], [48, 460], [552, 300], [552, 460], [200, 48], [400, 48]];
function build(bars) {
  const shapes = bars.map(b => ({ pts: placeBar(b) }));
  for (const sh of shapes) if (!sh.pts.every(p => p[0] > 24 && p[0] < BW - 24 && p[1] > 24 && p[1] < BH - 24)) return null;
  const screws = [];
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
  const base = build(bars); if (!base) return null; let res = null;
  for (let F = 2; F <= Math.min(FMAX, base.cand.length); F++) {
    const lvl = { shapes: base.shapes, screws: base.screws, free: base.cand.slice(0, F) };
    let LD; try { LD = E.prepare(lvl); } catch (e) { continue; } LD.lock = true;
    const a = analyze(LD, 120000); if (!a) continue;
    const score = a.extra * 1.5 - a.forced * 2.5 - a.N * 0.5 + (F - 2) * 8;
    if (!res || score < res.score) res = { score, a, lvl, F };
  }
  return res;
}
function rand() { const bars = []; for (let i = 0; i < n; i++) bars.push({ L: 230 + Math.floor(rnd() * 5) * 25, ang: Math.floor(rnd() * 12) * 15 * Math.PI / 180, c: [170 + rnd() * 260, 210 + rnd() * 340], k: rnd() < 0.35 ? 3 : 2 }); return bars; }
function mutate(bars) {
  const nb = bars.map(b => ({ L: b.L, ang: b.ang, c: b.c.slice(), k: b.k })), i = Math.floor(rnd() * nb.length), t = rnd();
  if (t < 0.45) { nb[i].c[0] += (rnd() - .5) * 110; nb[i].c[1] += (rnd() - .5) * 110; }
  else if (t < 0.7) nb[i].ang += (Math.floor(rnd() * 5) - 2) * 15 * Math.PI / 180;
  else if (t < 0.85) nb[i].L = 230 + Math.floor(rnd() * 5) * 25;
  else nb[i].k = nb[i].k === 3 ? 2 : 3;
  if (rnd() < 0.12) { const j = Math.floor(rnd() * nb.length), tmp = nb[i]; nb[i] = nb[j]; nb[j] = tmp; }
  return nb;
}
let cur = null, curBars = null, best = null, it = 0;
while (Date.now() - t0 < tmax) {
  it++;
  const bars = cur && rnd() < 0.92 ? mutate(curBars) : rand();
  const e = evalBars(bars); if (!e) continue;
  const T = Math.max(0.5, 6 * (1 - (Date.now() - t0) / tmax));
  if (!cur || e.score < cur.score || rnd() < Math.exp((cur.score - e.score) / T)) { cur = e; curBars = bars; }
  if (!best || e.score < best.score) { best = e; fs.writeFileSync(out, JSON.stringify({ lvl: e.lvl, F: e.F, path: e.a.path, steps: e.a.steps, bars })); console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] it ${it} n=${n} S=${e.lvl.screws.length} F=${e.F} mosse=${e.a.N} forzati=${e.a.forced}/${e.a.N} extra=${e.a.extra} vicoli=${e.a.trap} score=${e.score.toFixed(1)}`); }
}
console.log('fine', it);
