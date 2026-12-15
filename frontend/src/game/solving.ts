/* Calcolo della strada: in locale (TypeScript, a fette di tempo tra un frame e l'altro) oppure, se il backend
 * e' raggiungibile, tramite l'API REST. In ogni caso di errore si ricade sul calcolo locale. */
import { Solver } from '../engine/engine';
import type { LevelData, Move, SolveStatus, State } from '../engine/types';

declare const __STATIC_ONLY__: boolean;

export interface SolveResult { status: SolveStatus; path: Move[] | null }

interface Job { solver: Solver; res: (r: SolveResult) => void }

export class LocalSolveQueue {
  private jobs: Job[] = [];
  private pumping = false;

  submit(LD: LevelData, st: State, opt: { w: number; cap: number }): Promise<SolveResult> {
    return new Promise((res) => {
      this.jobs.push({ solver: new Solver(LD, st, opt), res });
      if (!this.pumping) { this.pumping = true; requestAnimationFrame(this.pump); }
    });
  }

  cancelAll(): void {
    while (this.jobs.length) (this.jobs.shift() as Job).res({ status: 'cancelled', path: null });
  }

  private pump = (): void => {
    const j = this.jobs[0];
    if (!j) { this.pumping = false; return; }
    const r = j.solver.step(1e9, performance.now() + 7);
    if (r !== 'running') { this.jobs.shift(); j.res({ status: r, path: j.solver.path() }); }
    requestAnimationFrame(this.pump);
  };
}

/** Client dell'API del backend (Spring Boot). Disattivato nella build statica per GitHub Pages. */
export class RemoteSolver {
  private ok: boolean | null = null;
  private readonly base: string;

  constructor() {
    this.base = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
  }

  /** true se il backend risponde (controllato una volta sola) */
  async available(): Promise<boolean> {
    if (__STATIC_ONLY__) return false;
    if (this.ok !== null) return this.ok;
    try {
      const r = await fetch(`${this.base}/api/health`, { signal: AbortSignal.timeout(1500) });
      this.ok = r.ok;
    } catch { this.ok = false; }
    return this.ok;
  }

  async route(levelId: number, st: State): Promise<SolveResult | null> {
    if (!(await this.available())) return null;
    try {
      const r = await fetch(`${this.base}/api/levels/${levelId}/route`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(st), signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) return null;
      const j = (await r.json()) as { status: SolveStatus; path: Move[] | null };
      return { status: j.status, path: j.path };
    } catch { this.ok = false; return null; }
  }
}
