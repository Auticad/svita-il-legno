/* Sprite dei pezzi, delle viti e del tavolo: disegnati una volta sola su canvas fuori schermo. */
import { BH, BW, SCREW_R } from '../engine/engine';
import type { LevelData, Pt, ShapeDef } from '../engine/types';

export interface ShapeSprite { c: HTMLCanvasElement; ox: number; oy: number; w: number; h: number }
export interface ScrewSprite { c: HTMLCanvasElement; half: number; size: number }
export interface BoardSprite { c: HTMLCanvasElement; off: number; w: number; h: number }

const TAU = Math.PI * 2;

export function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath(); g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export function mkCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  return c;
}

/** f > 0 schiarisce, f < 0 scurisce */
export function shadeHex(h: string, f: number): string {
  const n = parseInt(h.slice(1), 16);
  let r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
  const t = f < 0 ? 0 : 255, k = Math.abs(f);
  r = Math.round(r + (t - r) * k); gg = Math.round(gg + (t - gg) * k); b = Math.round(b + (t - b) * k);
  return `rgb(${r},${gg},${b})`;
}

export function polyPath(g: CanvasRenderingContext2D, pts: Pt[]): void {
  g.beginPath();
  pts.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  g.closePath();
}

function drawDeco(g: CanvasRenderingContext2D, d: unknown[]): void {
  const t = d[0], n = (k: number) => d[k] as number, col = (k: number) => d[k] as string;
  if (t === 'c') { g.beginPath(); g.arc(n(1), n(2), n(3), 0, TAU); g.fillStyle = col(4); g.fill(); }
  else if (t === 'e') { g.beginPath(); g.ellipse(n(1), n(2), n(3), n(4), (n(5) * Math.PI) / 180, 0, TAU); g.fillStyle = col(6); g.fill(); }
  else if (t === 'r') { rrect(g, n(1), n(2), n(3), n(4), Math.max(0, Math.min(n(5), n(3) / 2, n(4) / 2))); g.fillStyle = col(6); g.fill(); }
  else if (t === 'p') { polyPath(g, d[1] as Pt[]); g.fillStyle = col(2); g.fill(); }
  else if (t === 'l') {
    g.beginPath();
    (d[1] as Pt[]).forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.strokeStyle = col(3); g.lineWidth = n(2); g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
  }
}

/** disegna un pezzo in coordinate assolute (senza ombra) */
export function paintPart(g: CanvasRenderingContext2D, sh: ShapeDef, outline: number): void {
  let miny = 1e9, maxy = -1e9;
  for (const p of sh.pts) { miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
  g.lineJoin = 'round';
  const gr = g.createLinearGradient(0, miny, 0, maxy);
  gr.addColorStop(0, shadeHex(sh.color, 0.14)); gr.addColorStop(1, shadeHex(sh.color, -0.1));
  polyPath(g, sh.pts); g.fillStyle = gr; g.fill();
  g.save(); polyPath(g, sh.pts); g.clip();
  for (const d of sh.deco) drawDeco(g, d);
  polyPath(g, sh.pts); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 7; g.stroke();
  g.restore();
  polyPath(g, sh.pts); g.strokeStyle = shadeHex(sh.color, -0.58); g.lineWidth = outline; g.stroke();
}

export function makeShapeSprite(sh: ShapeDef, cen: { x: number; y: number }, S: number): ShapeSprite {
  let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
  for (const p of sh.pts) { minx = Math.min(minx, p[0]); maxx = Math.max(maxx, p[0]); miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
  const pad = 16, w = maxx - minx + 2 * pad, h = maxy - miny + 2 * pad;
  const c = mkCanvas(w * S, h * S), g = c.getContext('2d') as CanvasRenderingContext2D;
  g.scale(S, S); g.translate(pad - minx, pad - miny);
  polyPath(g, sh.pts);
  g.shadowColor = 'rgba(0,0,0,.36)'; g.shadowBlur = 8 * S; g.shadowOffsetY = 4 * S; g.fillStyle = sh.color; g.fill();
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  paintPart(g, sh, 3);
  return { c, ox: pad - (minx - cen.x), oy: pad - (miny - cen.y), w: c.width / S, h: c.height / S };
}

/** anteprima del livello per il menu */
export function makeThumb(shapes: ShapeDef[], W: number): HTMLCanvasElement {
  const c = mkCanvas(W, (W * 760) / 600), g = c.getContext('2d') as CanvasRenderingContext2D, k = W / 600;
  g.scale(k, k);
  for (const sh of shapes) paintPart(g, sh, 5);
  return c;
}

export function makeScrewSprite(S: number): ScrewSprite {
  const R = SCREW_R, pad = 8, size = (R + pad) * 2, c = mkCanvas(size * S, size * S), g = c.getContext('2d') as CanvasRenderingContext2D;
  g.scale(S, S); g.translate(size / 2, size / 2);
  g.beginPath(); g.arc(0, 0, R, 0, TAU);
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 5 * S; g.shadowOffsetY = 2.5 * S; g.fillStyle = '#7d8690'; g.fill();
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  const gr = g.createRadialGradient(-5, -6, 2, 0, 0, R);
  gr.addColorStop(0, '#fbfcfd'); gr.addColorStop(0.55, '#c3cad2'); gr.addColorStop(1, '#8a939d');
  g.beginPath(); g.arc(0, 0, R - 1, 0, TAU); g.fillStyle = gr; g.fill();
  g.strokeStyle = '#5d6670'; g.lineWidth = 1.6; g.stroke();
  g.lineCap = 'round'; g.strokeStyle = '#4b535c'; g.lineWidth = 4.6;
  g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.moveTo(0, -9); g.lineTo(0, 9); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(-9, 1.8); g.lineTo(9, 1.8); g.moveTo(1.8, -9); g.lineTo(1.8, 9); g.stroke();
  return { c, half: size / 2, size };
}

export function makeBoardSprite(S: number): BoardSprite {
  const bg = '#e9dcbc';
  const pad = 44, off = pad + 12, w = BW + 24 + 2 * pad, h = BH + 24 + 2 * pad, c = mkCanvas(w * S, h * S), g = c.getContext('2d') as CanvasRenderingContext2D;
  g.scale(S, S); g.translate(off, off);
  rrect(g, -12, -12, BW + 24, BH + 24, 36);
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 20 * S; g.shadowOffsetY = 10 * S; g.fillStyle = '#58321a'; g.fill();
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  rrect(g, -6, -6, BW + 12, BH + 12, 31);
  const gr = g.createLinearGradient(0, 0, 0, BH);
  gr.addColorStop(0, shadeHex(bg, 0.08)); gr.addColorStop(1, shadeHex(bg, -0.08)); g.fillStyle = gr; g.fill();
  g.save(); rrect(g, -6, -6, BW + 12, BH + 12, 31); g.clip();
  g.fillStyle = 'rgba(0,0,0,.05)';
  for (let x = 20; x < BW; x += 40) for (let y = 20; y < BH; y += 40) { g.beginPath(); g.arc(x, y, 2.2, 0, TAU); g.fill(); }
  g.restore();
  rrect(g, -6, -6, BW + 12, BH + 12, 31); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2; g.stroke();
  return { c, off, w, h };
}

export function makeShapeSprites(LD: LevelData, S: number): ShapeSprite[] {
  return LD.shapes.map((sh, i) => makeShapeSprite(sh, LD.cen[i], S));
}
