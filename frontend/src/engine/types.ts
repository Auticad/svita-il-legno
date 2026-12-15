/** Tipi condivisi tra motore, gioco e API. Il formato JSON dei livelli e' lo stesso del backend. */

export type Pt = [number, number];

export interface ShapeDef {
  name: string;
  color: string;
  pts: Pt[];
  /** decorazioni: ['l', punti, spessore, colore] | ['c', ...] | ['e', ...] | ['r', ...] | ['p', ...] */
  deco: unknown[][];
}

export interface ScrewDef { x: number; y: number; own: number }

export interface Level {
  id: number;
  name: string;
  /** 0 Facile, 1 Medio, 2 Difficile, 3 Esperto, 4 Maestro (intreccio) */
  tier: number;
  kmin: number;
  ref: number;
  shapes: ShapeDef[];
  screws: ScrewDef[];
  free: { x: number; y: number }[];
  /** coppie [sopra, sotto] che rovesciano l'ordine di base (indice piu' alto = sopra) */
  over?: [number, number][];
  sol: [number, number][];
}

export interface State { left: number; occ: number }

export interface Legal { sources: number[]; free: number; covAll: number }

export type Move = [number, number];

export type SolveStatus = 'solved' | 'dead' | 'cap' | 'running' | 'cancelled';

export interface RestPose {
  ang: number; alpha: number; d: number; Ip: number;
  poly: Pt[]; cov: number; px: number; py: number;
}

export interface LevelData {
  n: number; S: number; H: number;
  holes: { x: number; y: number }[];
  level: Level; shapes: ShapeDef[];
  head: number[];
  F0: number[];
  cen: { x: number; y: number }[];
  area: number[];
  Ic: number[];
  covInit: number[];
  rest: (RestPose | null)[][];
  holeMask: number;
  covT: Int32Array;
  lock: boolean;
  ab: boolean[][];
  upper: number[][];
}
