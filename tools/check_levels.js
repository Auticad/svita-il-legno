const E = require('./engine.js'); const fs = require('fs');
const levels = JSON.parse(fs.readFileSync(process.argv[2] || '../levels/levels.json'));
let bad = 0;
for (const lv of levels) {
  const LD = E.prepare(lv); let st = E.initialState(), ok = true;
  for (const [f, t] of lv.sol) { if (!E.isLegal(LD, st, f, t)) { ok = false; break; } st = E.apply(LD, st, f, t); }
  const win = ok && E.isWin(LD, st.left); if (!win) bad++;
  console.log(lv.id, lv.name, 'viti', LD.S, 'mosse', lv.sol.length, win ? 'OK' : 'KO');
}
console.log('KO', bad); process.exit(bad ? 1 : 0);
