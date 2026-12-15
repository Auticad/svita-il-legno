const fs = require('fs'); const E = require('./engine.js');
const files = fs.readdirSync('lv').filter(f => /^L\d+\.json$/.test(f)).map(f => 'lv/' + f);
const cols = ['#c98b4a', '#a8693a', '#d9a65e', '#8f5b34', '#e0b574', '#b57a42', '#9c6a3d', '#d19a56', '#7e5230'];
const out = [];
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(f)); const LD = E.prepare(d.lvl); LD.lock = true;
  let st = E.initialState(), ok = true; for (const [a, b] of d.path) { if (!E.isLegal(LD, st, a, b)) { ok = false; break; } st = E.apply(LD, st, a, b); }
  if (!ok || !E.isWin(LD, st.left)) { console.log('SCARTATO', f); continue; }
  const forced = d.steps.filter(s => s.good === 1).length;
  const shapes = d.lvl.shapes.map((sh, i) => {
    const b = d.bars[i], c = Math.cos(b.ang), s = Math.sin(b.ang), h = b.L / 2 - 6;
    const ln = off => [[b.c[0] - h * c - off * s, b.c[1] - h * s + off * c], [b.c[0] + h * c - off * s, b.c[1] + h * s + off * c]].map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
    return { name: 'asse', color: cols[i % cols.length], pts: sh.pts, deco: [['l', ln(-11), 3, 'rgba(60,30,10,.22)'], ['l', ln(4), 2, 'rgba(255,235,200,.25)'], ['l', ln(13), 3, 'rgba(60,30,10,.18)']] };
  });
  out.push({ file: f, S: d.lvl.screws.length, N: d.path.length, forced, F: d.F, n: d.bars.length, shapes, screws: d.lvl.screws, free: d.lvl.free, sol: d.path });
}
out.sort((a, b) => (a.S - b.S) || (a.N - b.N) || (a.F - b.F));
const tierOf = i => (i < 3 ? 0 : i < 6 ? 1 : i < 8 ? 2 : 3);
const names = ['Primi giri', 'Due file', 'Incrocio', 'Cavalletto', 'Catasta', 'Pila a croce', 'Intreccio', 'Nodo', 'Groviglio', 'Labirinto'];
const levels = out.map((o, i) => ({ id: i + 1, name: names[i] || 'Livello ' + (i + 1), tier: tierOf(i), kmin: o.F, ref: o.N, shapes: o.shapes, screws: o.screws, free: o.free, sol: o.sol }));
fs.writeFileSync('levels4.json', JSON.stringify(levels));
console.log('liv', 'file', 'assi', 'viti', 'fori', 'mosse', 'obbligati');
out.forEach((o, i) => console.log(i + 1, o.file, o.n, o.S, o.F, o.N, o.forced + '/' + o.N));
