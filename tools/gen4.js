/* gen4.js - ricerca locale: bastoncini rigidi, 1 solo foro libero, massimizza i passi obbligati */
const E = require('./engine.js'); const { analyze } = require('./analyze.js'); const fs = require('fs');
const { signedDist, PIN_DEPTH, CLEAR, R_COV, BW, BH } = E;
const r1 = v => Math.round(v * 10) / 10;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function roundRect(L, T, r) {
  const pts = [[-L / 2, -T / 2], [L / 2, -T / 2], [L / 2, T / 2], [-L / 2, T / 2]], out = [];
  for (let i = 0; i < 4; i++) {
    const p = pts[i], a = pts[(i + 3) % 4], b = pts[(i + 1) % 4];
    const d1 = Math.hypot(a[0] - p[0], a[1] - p[1]), d2 = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const A = [p[0] + (a[0] - p[0]) / d1 * r, p[1] + (a[1] - p[1]) / d1 * r], B = [p[0] + (b[0] - p[0]) / d2 * r, p[1] + (b[1] - p[1]) / d2 * r];
    for (let k = 0; k <= 5; k++) { const t = k / 5, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); }
  }
  return out;
}
const placeBar = (b) => { const cs = Math.cos(b.ang), sn = Math.sin(b.ang); return roundRect(b.L, 54, 12).map(p => [r1(b.c[0] + p[0] * cs - p[1] * sn), r1(b.c[1] + p[0] * sn + p[1] * cs)]); };
function build(bars) {
  const n = bars.length, shapes = bars.map(b => ({ pts: placeBar(b) }));
  for (const sh of shapes) if (!sh.pts.every(p => p[0] > 24 && p[0] < BW - 24 && p[1] > 24 && p[1] < BH - 24)) return null;
  const screws = [];
  for (let i = 0; i < n; i++) for (const sgn of [-1, 1]) {
    let ok = null;
    for (const off of [36, 44, 52, 60, 68, 76, 30]) {
      const x = r1(bars[i].c[0] + sgn * (bars[i].L / 2 - off) * Math.cos(bars[i].ang)), y = r1(bars[i].c[1] + sgn * (bars[i].L / 2 - off) * Math.sin(bars[i].ang));
      if (x < 36 || x > BW - 36 || y < 36 || y > BH - 36) continue;
      let good = true;
      for (let j = 0; j < n && good; j++) if (j !== i) { const d = signedDist(x, y, shapes[j].pts); if (d > -PIN_DEPTH && d < CLEAR) good = false; }
      for (const s of screws) if (good && Math.hypot(s.x - x, s.y - y) < 50) good = false;
      if (good) { ok = { x, y, own: i }; break; }
    }
    if (!ok) return null; screws.push(ok);
  }
  const rnd = mulberry32(12345), cand = [];
  for (let k = 0; k < 4000 && cand.length < 5; k++) {
    const x = r1(46 + rnd() * (BW - 92)), y = r1(46 + rnd() * (BH - 92));
    if (shapes.some(sh => signedDist(x, y, sh.pts) < R_COV + 10)) continue;
    if (screws.some(s => Math.hypot(s.x - x, s.y - y) < 54)) continue;
    if (cand.some(c => Math.hypot(c.x - x, c.y - y) < 60)) continue;
    cand.push({ x, y });
  }
  if (!cand.length) return null;
  return { shapes, screws, cand };
}
function evaluate(bars, deep) {
  const base = build(bars); if (!base) return null;
  let best = null;
  for (let h = 0; h < base.cand.length; h++) {
    const lvl = { shapes: base.shapes, screws: base.screws, free: [base.cand[h]] };
    const LD = E.prepare(lvl);
    const r = E.solve(LD, E.initialState(), { w: 3, cap: 30000 });
    if (r.status !== 'solved') continue;
    const a = analyze(LD, 50000); if (!a || a.len < bars.length * 2) continue;
    const s = a.steps, N = s.length;
    const extra = s.reduce((x, y) => x + (y.opt - 1) + y.sub, 0), traps = s.reduce((x, y) => x + y.trap, 0), forced = s.filter(x => x.opt === 1 && x.sub === 0).length;
    const score = extra * 3 - traps * 0.6 - forced * 3;
    if (!best || score < best.score) best = { score, lvl, a, forced, extra, traps, N };
  }
  return best;
}
function mutate(bars, rnd) {
  const nb = bars.map(b => ({ L: b.L, ang: b.ang, c: b.c.slice() })), i = Math.floor(rnd() * nb.length), t = rnd();
  if (t < 0.5) { nb[i].c[0] += (rnd() - .5) * 120; nb[i].c[1] += (rnd() - .5) * 120; }
  else if (t < 0.8) nb[i].ang += (Math.floor(rnd() * 5) - 2) * 15 * Math.PI / 180;
  else nb[i].L = 230 + Math.floor(rnd() * 5) * 25;
  if (rnd() < 0.15) { const j = Math.floor(rnd() * nb.length); const tmp = nb[i]; nb[i] = nb[j]; nb[j] = tmp; } // cambia ordine di strato
  return nb;
}
function main() {
  const n = Number(process.argv[2] || 7), seed = Number(process.argv[3] || 1), tmax = Number(process.argv[4] || 240) * 1000, out = process.argv[5] || 'bars_best.json';
  const rnd = mulberry32(seed * 7919 + n); const t0 = Date.now();
  let cur = null, curBars = null, it = 0;
  while (!cur && Date.now() - t0 < tmax / 2) { // partenza risolvibile
    const bars = []; for (let i = 0; i < n; i++) bars.push({ L: 230 + Math.floor(rnd() * 5) * 25, ang: Math.floor(rnd() * 12) * 15 * Math.PI / 180, c: [150 + rnd() * 300, 190 + rnd() * 380] });
    const e = evaluate(bars); if (e) { cur = e; curBars = bars; }
  }
  if (!cur) { console.log('nessuna partenza'); return; }
  let best = cur, bestBars = curBars;
  console.log('partenza', cur.score.toFixed(1), 'forzati', cur.forced + '/' + cur.N);
  while (Date.now() - t0 < tmax) {
    it++;
    const nb = mutate(curBars, rnd); const e = evaluate(nb); if (!e) continue;
    const T = Math.max(0.5, 6 * (1 - (Date.now() - t0) / tmax));
    if (e.score < cur.score || rnd() < Math.exp((cur.score - e.score) / T)) { cur = e; curBars = nb; }
    if (cur.score < best.score) {
      best = cur; bestBars = curBars;
      fs.writeFileSync(out, JSON.stringify({ lvl: best.lvl, path: best.a.path, steps: best.a.steps, bars: bestBars }));
      console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] it ${it} mosse=${best.a.len} forzati=${best.forced}/${best.N} extra=${best.extra} vicoli=${best.traps} score=${best.score.toFixed(1)}`);
    }
  }
  console.log('fine, iterazioni', it);
}
main();
