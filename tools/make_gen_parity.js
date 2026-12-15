// Genera levels/generator-parity.json: per ogni disposizione salvata in tools/wv/W*.json esporta i valori
// calcolati dal generatore JavaScript (aree di sovrapposizione, cicli, viti, risultato dell'analisi esatta).
// I test Java (GeneratorParityTest) devono riprodurli. Esporta anche i primi valori di mulberry32.
const fs = require('fs');
const E = require('./engine.js');
const { signedDist, PIN_DEPTH, CLEAR, R_COV, BW, BH } = E;
const src = fs.readFileSync(__dirname + '/gen4.js', 'utf8').replace(/main\(\);\s*$/, 'module.exports={placeBar,mulberry32};');
const m = { exports: {} }; new Function('require', 'module', 'exports', 'process', '__dirname', src)(require, m, m.exports, process, __dirname);
const { placeBar, mulberry32 } = m.exports;

// Le funzioni sotto sono copiate da gen8.js (che esegue la ricerca all'avvio e quindi non e' importabile).
const g8 = fs.readFileSync(__dirname + '/gen8.js', 'utf8');
const start = g8.indexOf('function area(p)'), end = g8.indexOf('function rand()');
const body = g8.slice(start, end);
const PARK = '[[48, 300], [48, 460], [552, 300], [552, 460], [200, 48], [400, 48]]';
const factory = new Function('E', 'placeBar', 'signedDist', 'PIN_DEPTH', 'CLEAR', 'R_COV', 'BW', 'BH', 'FMAX', 'MINCYC', 'r1',
  'const PARK=' + PARK + ';' + body + 'return {geom,cycles,build,analyze,evalBars,overList};');
const r1 = v => Math.round(v * 10) / 10;
const G = factory(E, placeBar, signedDist, PIN_DEPTH, CLEAR, R_COV, BW, BH, 3, 1, r1);

const out = { rng: [], layouts: [] };
for (const seed of [1, 7, 12345, 7919 * 3 + 7]) { const r = mulberry32(seed), v = []; for (let i = 0; i < 6; i++) v.push(r()); out.rng.push({ seed, values: v }); }
for (const f of fs.readdirSync(__dirname + '/wv').filter(f => /^W\d+\.json$/.test(f)).sort()) {
  const d = JSON.parse(fs.readFileSync(__dirname + '/wv/' + f));
  const bars = d.bars.map(b => ({ L: b.L, ang: b.ang, c: b.c, k: b.k }));
  bars.flip = new Set(d.lvl.over.map(p => p[0] + ',' + p[1]));
  const geo = G.geom(bars), cy = G.cycles(bars, geo), e = G.evalBars(bars);
  out.layouts.push({
    file: f, bars: d.bars, flip: Array.from(bars.flip),
    ov: geo.ov.map(r => r.map(v => Math.round(v * 1000) / 1000)), cycles: cy,
    result: e && { F: e.F, score: e.score, moves: e.a.N, forced: e.a.forced, extra: e.a.extra, trap: e.a.trap, path: e.a.path, screws: e.lvl.screws, free: e.lvl.free }
  });
  console.log(f, e ? 'F=' + e.F + ' mosse=' + e.a.N + ' score=' + e.score.toFixed(2) : 'null');
}
fs.writeFileSync(__dirname + '/../levels/generator-parity.json', JSON.stringify(out));
