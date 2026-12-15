// Converte gli output di gen8 (wv/W*.json) in livelli "Maestro" con intreccio vero e li aggiunge a levels/levels.json.
const fs = require('fs'); const E = require('./engine.js');
const base = JSON.parse(fs.readFileSync('../levels/levels.json')).filter(l => l.tier < 4);
const cols = ['#c98b4a', '#a8693a', '#d9a65e', '#8f5b34', '#e0b574', '#b57a42', '#9c6a3d', '#d19a56', '#7e5230'];
const files = fs.readdirSync('wv').filter(f => /^W\d+\.json$/.test(f)).map(f => 'wv/' + f);
const out = [];
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(f)); const LD = E.prepare(d.lvl);
  let st = E.initialState(), ok = true;
  for (const [a, b] of d.path) { if (!E.isLegal(LD, st, a, b)) { ok = false; break; } st = E.apply(LD, st, a, b); }
  if (!ok || !E.isWin(LD, st.left)) { console.log('SCARTATO', f); continue; }
  if (d.cyc < 1) { console.log('SENZA CICLO', f); continue; }
  if (d.steps.filter(s => s.good === 1).length / d.path.length < 0.4) { console.log('TROPPO FACILE (poche mosse obbligate)', f); continue; }
  const forced = d.steps.filter(s => s.good === 1).length;
  const shapes = d.lvl.shapes.map((sh, i) => {
    const b = d.bars[i], c = Math.cos(b.ang), s = Math.sin(b.ang), h = b.L / 2 - 6;
    const ln = off => [[b.c[0] - h * c - off * s, b.c[1] - h * s + off * c], [b.c[0] + h * c - off * s, b.c[1] + h * s + off * c]].map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
    return { name: 'asse', color: cols[(i + 3) % cols.length], pts: sh.pts, deco: [['l', ln(-11), 3, 'rgba(60,30,10,.22)'], ['l', ln(4), 2, 'rgba(255,235,200,.25)'], ['l', ln(13), 3, 'rgba(60,30,10,.18)']] };
  });
  out.push({ f, S: d.lvl.screws.length, N: d.path.length, forced, F: d.F, n: d.bars.length, cyc: d.cyc, shapes, screws: d.lvl.screws, free: d.lvl.free, over: d.lvl.over, sol: d.path });
}
out.sort((a, b) => (a.n - b.n) || (a.S - b.S) || (a.N - b.N));
const names = ['Primo nodo', 'Giro di corda', 'Anello', 'Treccia', 'Nodo scorsoio', 'Capolavoro'];
const add = out.map((o, i) => ({ id: base.length + i + 1, name: names[i] || 'Maestro ' + (i + 1), tier: 4, kmin: o.F, ref: o.N, shapes: o.shapes, screws: o.screws, free: o.free, over: o.over, sol: o.sol }));
fs.writeFileSync('../levels/levels.json', JSON.stringify(base.concat(add)));
console.log('liv assi viti mosse obbligati cicli file');
out.forEach((o, i) => console.log(base.length + i + 1, o.n, o.S, o.N, o.forced + '/' + o.N, o.cyc, o.f));
