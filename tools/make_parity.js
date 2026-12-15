// Genera levels/parity.json: per ogni livello, gli stati lungo la soluzione incorporata con mosse legali
// calcolate dal motore JS, e il risultato del solver JS dallo stato iniziale. I test Java devono coincidere.
const E = require('./engine.js'); const fs = require('fs');
const levels = JSON.parse(fs.readFileSync('../levels/levels.json'));
const out = [];
for (const lv of levels) {
  const LD = E.prepare(lv); let st = E.initialState(); const steps = [];
  const rec = () => { const l = E.legal(LD, st); steps.push({ left: st.left, occ: st.occ, sources: l.sources, free: l.free, covAll: l.covAll }); };
  rec();
  for (const [f, t] of lv.sol) { st = E.apply(LD, st, f, t); rec(); }
  const r = E.solve(LD, E.initialState(), { w: 3, cap: 200000 });
  out.push({ id: lv.id, steps, solver: { status: r.status, path: r.path, expanded: r.expanded } });
  console.log(lv.id, 'passi', steps.length, 'solver', r.status, r.path && r.path.length, 'esp', r.expanded);
}
fs.writeFileSync('../levels/parity.json', JSON.stringify(out));
