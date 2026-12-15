/* Intreccio vero: per le coppie di pezzi il cui ordine di sovrapposizione contraddice l'ordine di disegno
 * (indice piu' alto = sopra) serve una "toppa": il pezzo che sta sopra viene ridisegnato ritagliato
 * sull'area di intersezione. I pezzi sono convessi, quindi basta Sutherland-Hodgman. */
import type { LevelData, Pt } from './types';

/** Interseca il poligono subject con il poligono convesso clip (entrambi in senso qualsiasi). */
export function clipConvex(subject: Pt[], clip: Pt[]): Pt[] {
  let area = 0;
  for (let i = 0, j = clip.length - 1; i < clip.length; j = i++) area += clip[j][0] * clip[i][1] - clip[i][0] * clip[j][1];
  const sign = area >= 0 ? 1 : -1;
  let out = subject.slice();
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length];
    const inside = (p: Pt) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >= 0;
    const cross = (p: Pt, q: Pt): Pt => {
      const dx1 = q[0] - p[0], dy1 = q[1] - p[1], dx2 = b[0] - a[0], dy2 = b[1] - a[1];
      const den = dx1 * dy2 - dy1 * dx2 || 1e-12;
      const t = ((a[0] - p[0]) * dy2 - (a[1] - p[1]) * dx2) / den;
      return [p[0] + t * dx1, p[1] + t * dy1];
    };
    const input = out;
    out = [];
    for (let k = 0; k < input.length; k++) {
      const cur = input[k], prev = input[(k + input.length - 1) % input.length];
      if (inside(cur)) {
        if (!inside(prev)) out.push(cross(prev, cur));
        out.push(cur);
      } else if (inside(prev)) out.push(cross(prev, cur));
    }
  }
  return out;
}

export interface Patch { upper: number; lower: number; poly: Pt[] }

/** Toppe necessarie: coppie (a sopra b) con a < b, cioe' in contrasto con l'ordine di disegno. */
export function buildPatches(LD: LevelData): Patch[] {
  const out: Patch[] = [];
  for (let a = 0; a < LD.n; a++) {
    for (let b = a + 1; b < LD.n; b++) {
      if (!LD.ab[a][b]) continue;
      const poly = clipConvex(LD.shapes[a].pts, LD.shapes[b].pts);
      if (poly.length >= 3) out.push({ upper: a, lower: b, poly });
    }
  }
  return out;
}
