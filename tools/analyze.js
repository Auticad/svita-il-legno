const E = require('./engine.js');
function analyze(LD, cap) {
  const st0 = E.initialState();
  const best = E.solve(LD, st0, { w: 1, cap: cap || 150000 });
  if (best.status !== 'solved') return null;
  let st = st0; const steps = [];
  for (let i = 0; i < best.path.length; i++) {
    const rem = best.path.length - i, info = E.legal(LD, st);
    let opt = 0, sub = 0, trap = 0, unk = 0, tot = 0;
    for (const from of info.sources) for (let to = 0; to < LD.H; to++) {
      if (!((info.free >> to) & 1)) continue; tot++;
      const r = E.solve(LD, E.apply(LD, st, from, to), { w: 1, cap: 30000 });
      if (r.status === 'solved') { if (r.path.length + 1 <= rem) opt++; else sub++; }
      else if (r.status === 'dead') trap++; else unk++;
    }
    steps.push({ tot, opt, sub, trap, unk });
    const [f, t] = best.path[i]; st = E.apply(LD, st, f, t);
  }
  return { len: best.path.length, steps, path: best.path };
}
module.exports = { analyze };
if (require.main === module) {
  const L = JSON.parse(require('fs').readFileSync('levels3.json'));
  for (const l of L) {
    const LD = E.prepare(l); const a = analyze(LD, 80000);
    if (!a) { console.log(l.id, l.name, 'n/d'); continue; }
    const s = a.steps, n = s.length, avg = k => (s.reduce((x, y) => x + y[k], 0) / n).toFixed(1);
    const forced = s.filter(x => x.opt === 1 && x.sub === 0).length;
    console.log(l.id, l.name.padEnd(13), 'fori', l.free.length, 'mosse', a.len, '| per passo: legali', avg('tot'), 'vincenti', avg('opt'), 'ok-ma-lente', avg('sub'), 'vicoli', avg('trap'), '| passi obbligati', forced + '/' + n);
  }
}
