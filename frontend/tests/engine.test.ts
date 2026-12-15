import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { apply, initialState, isLegal, isWin, legal, prepare, solve } from '../src/engine/engine';
import type { Level } from '../src/engine/types';
import { buildPatches, clipConvex } from '../src/engine/weave';

const levels = JSON.parse(readFileSync('../levels/levels.json', 'utf8')) as Level[];
interface ParityStep { left: number; occ: number; sources: number[]; free: number; covAll: number }
const parity = JSON.parse(readFileSync('../levels/parity.json', 'utf8')) as {
  id: number; steps: ParityStep[]; solver: { status: string; path: [number, number][]; expanded: number }
}[];

describe('motore TypeScript', () => {
  it('ha 15 livelli, di cui almeno 5 con intreccio', () => {
    expect(levels.length).toBe(15);
    expect(levels.filter((l) => l.over && l.over.length).length).toBeGreaterThanOrEqual(5);
  });

  it.each(levels.map((l) => [l.id, l] as const))('livello %i: la soluzione incorporata e legale e vince', (_id, lv) => {
    const LD = prepare(lv);
    let st = initialState();
    for (const [f, t] of lv.sol) {
      expect(isLegal(LD, st, f, t)).toBe(true);
      st = apply(LD, st, f, t);
    }
    expect(isWin(LD, st.left)).toBe(true);
  });

  it('mosse legali identiche al riferimento JavaScript (stessi dati usati dai test Java)', () => {
    for (const p of parity) {
      const lv = levels.find((l) => l.id === p.id) as Level;
      const LD = prepare(lv);
      p.steps.forEach((s, i) => {
        const l = legal(LD, { left: s.left, occ: s.occ });
        expect({ id: p.id, i, sources: l.sources, free: l.free, covAll: l.covAll }).toEqual({ id: p.id, i, sources: s.sources, free: s.free, covAll: s.covAll });
      });
    }
  });

  it('il solver trova la stessa strada e gli stessi nodi del riferimento', () => {
    for (const p of parity) {
      const lv = levels.find((l) => l.id === p.id) as Level;
      const r = solve(prepare(lv), initialState(), { w: 3, cap: 200000 });
      expect(r.status).toBe(p.solver.status);
      expect(r.expanded).toBe(p.solver.expanded);
      expect(r.path).toEqual(p.solver.path);
    }
  });

  it('una mossa sbagliata puo portare a un vicolo cieco dimostrato', () => {
    // il livello 1 ha vicoli ciechi: almeno una mossa legale iniziale non permette di vincere
    const LD = prepare(levels[0]);
    const st0 = initialState(), L = legal(LD, st0);
    let dead = 0;
    for (const f of L.sources) for (let t = 0; t < LD.H; t++) {
      if (!((L.free >> t) & 1)) continue;
      const r = solve(LD, apply(LD, st0, f, t), { w: 3, cap: 100000 });
      if (r.status === 'dead') dead++;
    }
    expect(dead).toBeGreaterThan(0);
  });
});

describe('intreccio', () => {
  it('clipConvex interseca due rettangoli', () => {
    const a: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const b: [number, number][] = [[5, 5], [15, 5], [15, 15], [5, 15]];
    const r = clipConvex(a, b);
    const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]);
    expect(Math.min(...xs)).toBeCloseTo(5); expect(Math.max(...xs)).toBeCloseTo(10);
    expect(Math.min(...ys)).toBeCloseTo(5); expect(Math.max(...ys)).toBeCloseTo(10);
  });

  it('ogni livello Maestro ha un ciclo vero: nessun ordine totale per indice spiega tutte le coppie', () => {
    for (const lv of levels.filter((l) => l.over && l.over.length)) {
      const LD = prepare(lv);
      // cerca un ciclo A>B>C>A tra tre pezzi che si sovrappongono a coppie
      const patches = buildPatches(LD);
      const overlaps = new Set(patches.map((p) => `${p.upper},${p.lower}`));
      let hasCycle = false;
      for (let a = 0; a < LD.n && !hasCycle; a++) for (let b = 0; b < LD.n && !hasCycle; b++) for (let c = 0; c < LD.n; c++) {
        if (a === b || b === c || a === c) continue;
        if (LD.ab[a][b] && LD.ab[b][c] && LD.ab[c][a]) { hasCycle = true; break; }
      }
      expect(patches.length).toBeGreaterThan(0);
      expect(overlaps.size).toBeGreaterThan(0);
      expect(hasCycle).toBe(true);
    }
  });
});
