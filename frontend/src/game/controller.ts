/* GameController: stato di gioco, fisica visiva, disegno su canvas, input e aggiornamento dell'interfaccia.
 * La struttura HTML e' resa da React (App.tsx); il controller la pilota in modo imperativo per tenere il ciclo
 * di disegno fuori dal rendering React. */
import {
  BH, BW, apply, covers, initialState, isLegal, isWin, keyOf, legal, normAng, polyOf, popcnt, prepare, signedDist, highBit
} from '../engine/engine';
import type { Level, LevelData, Move, State } from '../engine/types';
import { buildPatches, type Patch } from '../engine/weave';
import { LEVELS, TIER_NAMES } from '../levels';
import { isUnlocked, starText, starsFor, type Attempt, type Progress } from '../progress';
import { ensureAudio, isMuted, setMuted, sfx, vib } from './audio';
import { LocalSolveQueue, RemoteSolver, type SolveResult } from './solving';
import {
  makeBoardSprite, makeScrewSprite, makeShapeSprites, makeThumb, rrect,
  type BoardSprite, type ScrewSprite, type ShapeSprite
} from './sprites';


const G_PX = 3600, DAMP = 5.5, HOLE_R = 17.5, TAU = Math.PI * 2;
const STORAGE_KEY = 'svita-il-legno-v3';

interface Anim { t0: number; dur: number; x0: number; y0: number; x1: number; y1: number }
interface Screw { i: number; hole: number; moved: boolean; anim: Anim | null }
interface Visual {
  i: number; mode: 'rigid' | 'swing' | 'fall' | 'gone'; vis: boolean; ang: number; w: number; appear: number; settled: boolean;
  px: number; py: number; alpha: number; target: number; k: number; t0: number;
  fx: number; fy: number; fang: number; fw: number; vx: number; vy: number;
}
interface Particle { x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; life: number }
interface Timer { at: number; fn: () => void }
interface Drag { id: number; sx: number; sy: number; x: number; y: number; moved: boolean }
interface Solve { status: SolveResult['status']; path: Move[] | null; key: number }
type Hit = { i: number; blocked: boolean; moved?: boolean } | null;

const now = (): number => performance.now();
const ease = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

function loadProg(): Progress {
  try {
    const o = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Progress | null;
    if (o && o.best) return o;
  } catch { /* storage non disponibile */ }
  return { best: {}, last: 1, stars: {} };
}

export class GameController {
  private readonly cv: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private LV!: Level;
  private LD!: LevelData;
  private screws: Screw[] = [];
  private V: Visual[] = [];
  private states: number[][] = [];
  private ST: State = initialState();
  private LG = { sources: [] as number[], free: 0, covAll: 0 };
  private sprites: ShapeSprite[] = [];
  private screwSprite!: ScrewSprite;
  private boardSprite!: BoardSprite;
  private patches: Patch[] = [];
  private spriteS = 0;
  private W = 0; private H = 0; private dpr = 1; private scale = 1; private ox = 0; private oy = 0;
  private selected = -1;
  private drag: Drag | null = null;
  private hintAnim: { f: number; t: number; t0: number } | null = null;
  private showRoute = false;
  private attempt: Attempt = { retries: 0, aids: 0 };
  private errStreak = 0; private idleStuck = false; private lastAct = 0;
  private pendingMove = false; private pendingHint = false; private won = false;
  private levelId = 1; private prevLen: number | null = null;
  private curSolve: Solve | null = null;
  private solveTok = 0; private rewindTok = 0; private rewindTarget = -1;
  private deadDismissed = new Set<number>();
  private readonly pathCache = new Map<number, Move[]>();
  private timers: Timer[] = []; private particles: Particle[] = [];
  private prog = loadProg();
  private readonly queue = new LocalSolveQueue();
  private readonly remote = new RemoteSolver();
  private toastTimer = 0;
  private resetArm = 0;
  private raf = 0;
  private last = now();
  private destroyed = false;
  private readonly cleanups: (() => void)[] = [];

  constructor(private readonly root: HTMLElement) {
    this.cv = this.$('cv') as HTMLCanvasElement;
    this.ctx = this.cv.getContext('2d') as CanvasRenderingContext2D;
    this.bindUI();
    this.setSound(false);
    this.layout();
    this.levelId = Math.min(LEVELS.length, this.nextLevelId());
    this.startLevel(this.levelId);
    this.buildMenu();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.queue.cancelAll();
    this.cleanups.forEach((f) => f());
  }

  private $(id: string): HTMLElement { return this.root.querySelector('#' + id) as HTMLElement; }

  private on<K extends keyof WindowEventMap>(t: Window, ev: K, fn: (e: WindowEventMap[K]) => void): void {
    t.addEventListener(ev, fn as EventListener);
    this.cleanups.push(() => t.removeEventListener(ev, fn as EventListener));
  }

  // ---------- progressi ----------
  private saveProg(): void { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prog)); } catch { /* ignora */ } }

  // ---------- sprite e layout ----------
  private buildSprites(): void {
    this.spriteS = this.scale * this.dpr;
    this.screwSprite = makeScrewSprite(this.spriteS);
    this.boardSprite = makeBoardSprite(this.spriteS);
    this.sprites = this.LD ? makeShapeSprites(this.LD, this.spriteS) : [];
  }

  private layout = (): void => {
    this.dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.W = window.innerWidth; this.H = window.innerHeight;
    this.cv.width = Math.round(this.W * this.dpr); this.cv.height = Math.round(this.H * this.dpr);
    const top = this.$('hud').getBoundingClientRect().bottom + 4;
    const bot = (this.$('bar').querySelector('.in') as HTMLElement).getBoundingClientRect().top - 4;
    const availH = Math.max(100, bot - top);
    const ns = Math.min((this.W - 18) / (BW + 24), availH / (BH + 24));
    this.ox = (this.W - BW * ns) / 2; this.oy = top + (availH - BH * ns) / 2;
    const changed = Math.abs(ns * this.dpr - this.spriteS) > 0.02 * this.spriteS || !this.spriteS;
    this.scale = ns;
    if (changed && this.LV) this.buildSprites(); else if (changed) this.spriteS = this.scale * this.dpr;
  };

  private toLogical(e: PointerEvent): { x: number; y: number } {
    const r = this.cv.getBoundingClientRect();
    return { x: (e.clientX - r.left - this.ox) / this.scale, y: (e.clientY - r.top - this.oy) / this.scale };
  }

  // ---------- stato logico ----------
  private getState(): State {
    let left = 0, occ = 0;
    for (const sc of this.screws) if (sc.moved) { left |= 1 << sc.i; occ |= 1 << sc.hole; }
    return { left, occ };
  }
  private snapshot(): number[] { return this.screws.map((sc) => (sc.moved ? sc.hole + 1 : 0)); }
  private stateOfSnap(sn: number[]): State {
    let left = 0, occ = 0;
    sn.forEach((v, i) => { if (v > 0) { left |= 1 << i; occ |= 1 << (v - 1); } });
    return { left, occ };
  }
  private restoreSnap(sn: number[]): void {
    this.screws.forEach((sc, i) => {
      sc.anim = null;
      if (sn[i] > 0) { sc.moved = true; sc.hole = sn[i] - 1; } else { sc.moved = false; sc.hole = i; }
    });
  }
  private refreshLogic(): void { this.ST = this.getState(); this.LG = legal(this.LD, this.ST); }
  private holePos(h: number): { x: number; y: number } { return this.LD.holes[h]; }
  private screwAtHole(h: number): Screw | undefined { return this.screws.find((s) => s.hole === h); }
  private holeFree(q: number): boolean { return ((this.LG.free >> q) & 1) === 1; }
  private isBlockedScrew(sc: Screw): boolean { return !sc.moved && this.LG.sources.indexOf(sc.i) < 0; }

  // ---------- visuali (fisica) ----------
  private setSwing(v: Visual, i: number, s: number, r: NonNullable<LevelData['rest'][number][number]>): void {
    void s;
    v.mode = 'swing'; v.px = r.px; v.py = r.py; v.alpha = r.alpha; v.target = r.ang;
    v.k = (G_PX * this.LD.area[i] * r.d) / r.Ip; v.settled = false; v.t0 = now();
  }

  private syncVisualsInstant(): void {
    const LD = this.LD;
    for (let i = 0; i < LD.n; i++) {
      const v = this.V[i], pins = LD.F0[i] & ~this.ST.left, cnt = popcnt(pins), wasGone = v.mode === 'gone' || v.mode === 'fall';
      if (cnt === 0) { v.mode = 'gone'; v.vis = false; continue; }
      v.vis = true; if (wasGone) v.appear = 0;
      if (cnt >= 2) { v.mode = 'rigid'; v.ang = 0; v.w = 0; }
      else {
        const s = highBit(pins), r = LD.rest[i][s];
        if (!r) { v.mode = 'rigid'; v.ang = 0; v.w = 0; } else { this.setSwing(v, i, s, r); v.ang = r.ang; v.w = 0; v.settled = true; }
      }
    }
  }

  private startFall(i: number): void {
    const v = this.V[i], c = this.LD.cen[i];
    let fx = c.x, fy = c.y, fang = 0, w: number, vx = 0, vy = -90;
    if (v.mode === 'swing') {
      const cs = Math.cos(v.ang), sn = Math.sin(v.ang), rx = c.x - v.px, ry = c.y - v.py;
      fx = v.px + rx * cs - ry * sn; fy = v.py + rx * sn + ry * cs; fang = v.ang; w = v.w;
      vx = -w * (fy - v.py); vy = w * (fx - v.px);
    } else { w = (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 1.3); }
    v.mode = 'fall'; v.fx = fx; v.fy = fy; v.fang = fang; v.fw = w; v.vx = vx; v.vy = vy; v.vis = true;
    sfx.fall();
  }

  private transitionVisual(i: number, pins: number): void {
    const v = this.V[i], cnt = popcnt(pins);
    if (cnt === 0) { this.startFall(i); return; }
    if (cnt >= 2) return;
    const s = highBit(pins), r = this.LD.rest[i][s];
    if (!r) return;
    const startAng = v.mode === 'swing' ? v.ang : 0;
    this.setSwing(v, i, s, r); v.ang = startAng; v.w = Math.abs(Math.cos(startAng + r.alpha)) < 0.05 ? 0.6 : 0;
  }

  private busy(): boolean {
    for (const sc of this.screws) if (sc.anim) return true;
    for (const v of this.V) if (v.mode === 'swing' && !v.settled) return true;
    return false;
  }

  // ---------- livello ----------
  startLevel(id: number, keepAttempt = false): void {
    this.cancelJobs();
    if (!keepAttempt || id !== this.levelId) this.attempt = { retries: 0, aids: 0 };
    this.levelId = id; this.LV = LEVELS[id - 1]; this.LD = prepare(this.LV);
    this.patches = buildPatches(this.LD);
    this.screws = [];
    for (let s = 0; s < this.LD.S; s++) this.screws.push({ i: s, hole: s, moved: false, anim: null });
    this.V = this.LV.shapes.map((_, i) => ({
      i, mode: 'rigid', vis: true, ang: 0, w: 0, appear: 1, settled: true, px: 0, py: 0, alpha: 0, target: 0, k: 0, t0: 0,
      fx: 0, fy: 0, fang: 0, fw: 0, vx: 0, vy: 0
    }));
    this.selected = -1; this.drag = null; this.hintAnim = null; this.showRoute = false; this.errStreak = 0; this.idleStuck = false; this.lastAct = now();
    this.pendingMove = false; this.pendingHint = false; this.won = false; this.prevLen = null; this.deadDismissed = new Set(); this.rewindTarget = -1;
    this.timers = []; this.particles = []; this.pathCache.clear(); this.curSolve = null;
    this.buildSprites();
    this.refreshLogic(); this.states = [this.snapshot()];
    // la soluzione incorporata alimenta subito la cache dei suggerimenti
    let st = initialState(), ok = true;
    for (const [f, t] of this.LV.sol) { if (!isLegal(this.LD, st, f, t)) { ok = false; break; } st = apply(this.LD, st, f, t); }
    if (ok && isWin(this.LD, st.left)) this.addPath(initialState(), this.LV.sol);
    this.hideDead(); this.onStateChanged();
    this.prog.last = id; this.saveProg(); this.updateHUD();
    const tip = this.$('tipT');
    if (id === 1) { tip.textContent = "Sposta una vite in un foro libero. Una vite spostata resta bloccata: scegli l'ordine giusto."; tip.classList.add('show'); }
    else if (id === 2) { tip.textContent = 'Le viti sotto un altro pezzo si liberano solo quando quel pezzo cade.'; tip.classList.add('show'); }
    else if (this.LV.over && this.LV.over.length && !this.prog.best[id] && this.firstWeave() === id) {
      tip.textContent = 'Intreccio: ogni asse sta sopra una e sotto un\'altra. Guarda chi copre chi.'; tip.classList.add('show');
    } else tip.classList.remove('show');
  }

  private firstWeave(): number { const l = LEVELS.find((x) => x.over && x.over.length); return l ? l.id : -1; }

  private addPath(st: State, path: Move[]): void {
    let s = st;
    for (let j = 0; j <= path.length; j++) {
      const k = keyOf(s);
      if (!this.pathCache.has(k)) this.pathCache.set(k, path.slice(j));
      if (j < path.length) s = apply(this.LD, s, path[j][0], path[j][1]);
    }
  }

  // ---------- calcolo strada (backend se disponibile, altrimenti locale) ----------
  private async solveFrom(st: State, cap: number): Promise<SolveResult> {
    const id = this.levelId, LDref = this.LD;
    const rem = await this.remote.route(id, st);
    if (rem && LDref === this.LD && rem.status !== 'cap') return rem;
    return this.queue.submit(LDref, st, { w: 3, cap });
  }

  private cancelJobs(): void { this.queue.cancelAll(); }

  private onStateChanged(): void {
    this.showRoute = false; this.$('bHole').classList.remove('glow');
    this.cancelJobs(); this.solveTok++;
    const key = keyOf(this.ST);
    if (isWin(this.LD, this.ST.left)) { this.curSolve = { status: 'solved', path: [], key }; return; }
    const cached = this.pathCache.get(key);
    if (cached) { this.curSolve = { status: 'solved', path: cached, key }; this.solveDone(); return; }
    this.curSolve = { status: 'running', key, path: null };
    const tok = this.solveTok, st = this.ST, LDref = this.LD;
    void this.solveFrom(st, 70000).then((r) => {
      if (tok !== this.solveTok || r.status === 'cancelled' || LDref !== this.LD || this.destroyed) return;
      if (r.status === 'solved' && r.path) { this.addPath(st, r.path); this.curSolve = { status: 'solved', path: r.path, key }; }
      else this.curSolve = { status: r.status, path: null, key };
      this.solveDone();
    });
  }

  private solveDone(): void {
    const cs = this.curSolve as Solve;
    if (cs.status === 'solved' && cs.path) {
      if (this.pendingMove) {
        if (this.prevLen !== null && cs.path.length >= this.prevLen) { this.errStreak++; if (this.errStreak === 3) this.toast('Aiuto sbloccato: tocca la lampadina'); }
        else this.errStreak = 0;
      }
      this.pendingMove = false; this.hideDead();
      if (this.pendingHint) { this.pendingHint = false; this.useHint(); }
    } else if (cs.status !== 'running') {
      if (this.pendingMove) { this.errStreak++; if (this.errStreak >= 3) this.toast('Aiuto sbloccato: tocca la lampadina'); }
      this.pendingMove = false;
      if (!this.deadDismissed.has(cs.key)) this.showDead();
      if (this.pendingHint) { this.pendingHint = false; this.useHint(); }
    }
    this.updateHintUI();
  }

  // ---------- vicolo cieco / ritorno a un punto utile ----------
  private showDead(): void {
    this.$('dead').classList.add('show');
    const b = this.$('btnRewind') as HTMLButtonElement;
    b.disabled = true; b.textContent = 'Calcolo…';
    this.$('deadP').textContent = this.states.length > 1
      ? "Posso riportarti all'ultimo punto da cui il livello era ancora risolvibile, senza ricominciare da capo."
      : 'Prova a ricominciare il livello.';
    void this.computeRewind();
  }
  private hideDead(): void { this.$('dead').classList.remove('show'); this.rewindTok++; }

  private async computeRewind(): Promise<void> {
    const tok = ++this.rewindTok; this.rewindTarget = -1;
    const btn = this.$('btnRewind') as HTMLButtonElement;
    const n = this.states.length - 1;
    if (n < 1) { btn.textContent = 'Riavvia'; this.rewindTarget = 0; btn.disabled = false; return; }
    let a = 0;
    for (let j = n - 1; j >= 0; j--) { if (this.pathCache.has(keyOf(this.stateOfSnap(this.states[j])))) { a = j; break; } }
    let b = n;
    while (b - a > 1) {
      const mid = (a + b) >> 1, st = this.stateOfSnap(this.states[mid]);
      const r = await this.solveFrom(st, 60000);
      if (tok !== this.rewindTok || r.status === 'cancelled' || this.destroyed) return;
      if (r.status === 'solved' && r.path) { this.addPath(st, r.path); a = mid; } else b = mid;
    }
    if (tok !== this.rewindTok) return;
    this.rewindTarget = a;
    const back = n - a;
    btn.textContent = 'Torna indietro di ' + back + (back === 1 ? ' mossa' : ' mosse');
    btn.disabled = false;
  }

  private rewindNow = (): void => {
    if (this.rewindTarget < 0) return;
    this.attempt.retries++;
    if (this.rewindTarget === 0 && this.states.length <= 1) { this.startLevel(this.levelId, true); return; }
    this.states.length = this.rewindTarget + 1; this.restoreSnap(this.states[this.rewindTarget]);
    this.refreshLogic(); this.syncVisualsInstant(); this.timers = []; this.selected = -1; this.drag = null; this.hintAnim = null;
    this.errStreak = 0; this.idleStuck = false; this.pendingMove = false; this.hideDead(); this.deadDismissed = new Set();
    this.onStateChanged(); this.updateHUD(); sfx.hint(); this.toast('Tornato a un punto da cui si può proseguire');
  };

  // ---------- aiuto ----------
  private hintReady(): boolean {
    return this.errStreak >= 3 || this.idleStuck || (!!this.curSolve && this.curSolve.status !== 'solved' && this.curSolve.status !== 'running');
  }

  private updateHintUI(): void {
    const ready = this.hintReady(), b = this.$('bHint');
    b.classList.toggle('dis', !ready); b.classList.toggle('glow', ready);
    this.$('lockIc').style.display = ready ? 'none' : 'grid';
    this.$('pips').style.display = ready ? 'none' : 'flex';
    [...this.$('pips').children].forEach((p, i) => p.classList.toggle('on', i < Math.min(3, this.errStreak)));
  }

  private useHint(): void {
    if (this.won) return;
    if (!this.hintReady()) {
      this.toast("L'aiuto si sblocca dopo 3 errori consecutivi o se resti bloccato (" + Math.min(3, this.errStreak) + '/3)'); sfx.error(); return;
    }
    const cs = this.curSolve;
    if (cs && cs.status === 'solved' && cs.path && cs.path.length) {
      const [f, t] = cs.path[0];
      this.hintAnim = { f, t, t0: now() }; this.attempt.aids++;
      this.errStreak = 0; this.idleStuck = false; this.lastAct = now(); sfx.hint();
      this.toast('Sposta la vite evidenziata nel foro indicato'); this.updateHintUI(); return;
    }
    if (cs && cs.status === 'running') { this.pendingHint = true; this.toast('Cerco la mossa migliore…'); return; }
    this.showDead();
  }

  // ---------- mosse ----------
  private error(msg?: string): void {
    this.errStreak++; sfx.error(); vib(25); if (msg) this.toast(msg);
    if (this.errStreak === 3) this.toast('Aiuto sbloccato: tocca la lampadina');
    this.updateHintUI();
  }

  private doMove(from: number, to: number): void {
    const sc = this.screwAtHole(from); if (!sc) return;
    const p0 = this.holePos(from), p1 = this.holePos(to), oldLeft = this.ST.left;
    sc.moved = true; sc.hole = to;
    sc.anim = { t0: now(), dur: 440, x0: p0.x, y0: p0.y, x1: p1.x, y1: p1.y };
    this.selected = -1; this.drag = null; this.hintAnim = null; this.showRoute = false; this.$('bHole').classList.remove('glow');
    this.refreshLogic();
    const newLeft = this.ST.left, t = now();
    for (let i = 0; i < this.LD.n; i++) {
      const po = this.LD.F0[i] & ~oldLeft, pn = this.LD.F0[i] & ~newLeft;
      if (po !== pn) { const pins = pn; this.timers.push({ at: t + 140, fn: () => this.transitionVisual(i, pins) }); }
    }
    this.timers.push({ at: t + 330, fn: () => { sfx.place(); vib(10); } });
    sfx.unscrew();
    this.prevLen = this.curSolve && this.curSolve.status === 'solved' && this.curSolve.path ? this.curSolve.path.length : null;
    this.states.push(this.snapshot()); this.lastAct = t; this.idleStuck = false; this.pendingMove = true;
    this.$('tipT').classList.remove('show'); this.updateHUD();
    if (isWin(this.LD, this.ST.left)) {
      this.pendingMove = false; this.won = true; this.errStreak = 0; this.hideDead();
      this.timers.push({ at: t + 1500, fn: () => this.showWin() }); this.updateHintUI(); return;
    }
    this.onStateChanged();
    this.updateHintUI();
  }

  private undo(): void {
    if (this.busy()) return;
    if (this.states.length <= 1) { this.toast('Nessuna mossa da annullare'); return; }
    this.attempt.retries++;
    this.states.pop(); this.restoreSnap(this.states[this.states.length - 1]);
    this.refreshLogic(); this.syncVisualsInstant(); this.timers = []; this.selected = -1; this.drag = null; this.hintAnim = null; this.pendingMove = false; this.hideDead();
    this.onStateChanged(); this.updateHUD(); sfx.select(); this.lastAct = now();
  }

  // ---------- fisica visiva ----------
  private updateVisuals(dt: number, t: number): void {
    for (const v of this.V) {
      if (v.appear < 1) v.appear = Math.min(1, v.appear + dt * 4);
      if (v.mode === 'swing' && !v.settled) {
        const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
        for (let k = 0; k < n; k++) { const a = v.k * Math.cos(v.ang + v.alpha) - DAMP * v.w; v.w += a * h; v.ang += v.w * h; }
        const err = normAng(v.ang - v.target);
        if ((Math.abs(v.w) < 0.4 && Math.abs(err) < 0.07) || t - v.t0 > 1700) { v.ang = v.target; v.w = 0; v.settled = true; sfx.thud(); }
      } else if (v.mode === 'fall') {
        v.vy += G_PX * dt; v.fx += v.vx * dt; v.fy += v.vy * dt; v.fang += v.fw * dt;
        if (v.fy > BH + 900) { v.mode = 'gone'; v.vis = false; }
      }
    }
    for (let i = this.timers.length - 1; i >= 0; i--) if (t >= this.timers[i].at) { const f = this.timers[i].fn; this.timers.splice(i, 1); f(); }
    for (const sc of this.screws) if (sc.anim && t - sc.anim.t0 >= sc.anim.dur) sc.anim = null;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.life -= dt;
      if (p.life <= 0 || p.y > BH + 600) this.particles.splice(i, 1);
    }
  }

  // ---------- disegno ----------
  private drawHole(x: number, y: number): void {
    const ctx = this.ctx, R = HOLE_R;
    ctx.beginPath(); ctx.arc(x, y, R + 3.2, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, R + 1.4, 0, TAU); ctx.fillStyle = '#56606b'; ctx.fill();
    const g = ctx.createRadialGradient(x - 4, y - 5, 1, x, y, R); g.addColorStop(0, '#46525f'); g.addColorStop(1, '#10161d');
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, R - 1, Math.PI * 0.1, Math.PI * 0.9); ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 2; ctx.stroke();
  }

  private drawScrew(x: number, y: number, rot: number, sc: number, lift: number): void {
    const ctx = this.ctx, sp = this.screwSprite;
    ctx.save(); ctx.translate(x, y - lift);
    if (lift) { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, lift + 2, 15 * sc, 6 * sc, 0, 0, TAU); ctx.fill(); }
    ctx.rotate(rot); ctx.scale(sc, sc);
    ctx.drawImage(sp.c, -sp.half, -sp.half, sp.size, sp.size);
    ctx.restore();
  }

  private drawShape(i: number): void {
    const v = this.V[i];
    if (!v.vis || v.mode === 'gone') return;
    const ctx = this.ctx, sp = this.sprites[i], c = this.LD.cen[i];
    ctx.save();
    if (v.mode === 'fall') { ctx.translate(v.fx, v.fy); ctx.rotate(v.fang); }
    else if (v.mode === 'swing') { ctx.translate(v.px, v.py); ctx.rotate(v.ang); ctx.translate(c.x - v.px, c.y - v.py); }
    else ctx.translate(c.x, c.y);
    if (v.appear < 1) { ctx.globalAlpha = v.appear; const s = 0.86 + 0.14 * v.appear; ctx.scale(s, s); }
    ctx.drawImage(sp.c, -sp.ox, -sp.oy, sp.w, sp.h);
    ctx.restore();
  }

  /** toppe dell'intreccio: solo se entrambi i pezzi sono fermi al loro posto */
  private drawPatches(): void {
    const ctx = this.ctx;
    for (const p of this.patches) {
      const a = this.V[p.upper], b = this.V[p.lower];
      if (!a.vis || a.mode !== 'rigid' || !b.vis || b.mode !== 'rigid') continue;
      const sp = this.sprites[p.upper], c = this.LD.cen[p.upper];
      ctx.save();
      ctx.beginPath(); p.poly.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.clip();
      ctx.translate(c.x, c.y);
      ctx.drawImage(sp.c, -sp.ox, -sp.oy, sp.w, sp.h);
      ctx.restore();
      // le viti del pezzo che sta sopra tornano visibili sopra la toppa
      for (const sc of this.screws) {
        if (!sc.moved && this.LD.head[sc.i] === p.upper && !sc.anim && this.selected !== sc.i) {
          const h = this.holePos(sc.hole); this.drawScrew(h.x, h.y, sc.i * 1.3, 1, 0);
        }
      }
    }
  }

  private screwDrawState(sc: Screw, t: number): { x: number; y: number; rot: number; s: number; lift: number } {
    const p = this.holePos(sc.hole);
    if (sc.anim) {
      const a = sc.anim, u = (t - a.t0) / a.dur;
      let x: number, y: number, s: number, lift = 0;
      if (u < 0.26) { const k = ease(u / 0.26); x = a.x0; y = a.y0; s = 1 + 0.35 * k; lift = 8 * k; }
      else if (u < 0.76) { const k = ease((u - 0.26) / 0.5); x = a.x0 + (a.x1 - a.x0) * k; y = a.y0 + (a.y1 - a.y0) * k; s = 1.35; lift = 8 + Math.sin(k * Math.PI) * 26; }
      else { const k = ease((u - 0.76) / 0.24); x = a.x1; y = a.y1; s = 1.35 - 0.35 * k; lift = 8 * (1 - k); }
      return { x, y, rot: u * Math.PI * 5, s, lift };
    }
    if (this.selected === sc.i) {
      if (this.drag && this.drag.moved) return { x: this.drag.x, y: this.drag.y, rot: 0.4, s: 1.4, lift: 14 };
      return { x: p.x, y: p.y, rot: t / 700, s: 1.3, lift: 8 + Math.sin(t / 180) * 2 };
    }
    return { x: p.x, y: p.y, rot: sc.i * 1.3, s: 1, lift: 0 };
  }

  private drawHand(x: number, y: number, press: boolean): void {
    const ctx = this.ctx;
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.22); const s = press ? 0.9 : 1; ctx.scale(s, s);
    const parts: (() => void)[] = [
      () => { rrect(ctx, -7, -8, 14, 34, 7); },
      () => { rrect(ctx, -16, 12, 32, 30, 12); },
      () => { ctx.beginPath(); ctx.ellipse(-17, 26, 6, 11, 0.5, 0, TAU); }
    ];
    ctx.lineJoin = 'round'; ctx.strokeStyle = '#223a66'; ctx.lineWidth = 5.5;
    parts.forEach((p) => { p(); ctx.stroke(); });
    ctx.fillStyle = '#fff'; parts.forEach((p) => { p(); ctx.fill(); });
    ctx.restore();
  }

  private hintPoints(): { f: number; t: number; t0: number; loop: number } | null {
    if (this.hintAnim) return { f: this.hintAnim.f, t: this.hintAnim.t, t0: this.hintAnim.t0, loop: 2400 };
    const cs = this.curSolve;
    if (this.levelId <= 2 && this.states.length === 1 && !this.won && !this.busy() && cs && cs.status === 'solved' && cs.path && cs.path.length) {
      return { f: cs.path[0][0], t: cs.path[0][1], t0: 0, loop: 2600 };
    }
    return null;
  }

  private drawHintLayer(t: number): void {
    const hp = this.hintPoints(); if (!hp) return;
    const ctx = this.ctx, a = this.holePos(hp.f), b = this.holePos(hp.t);
    const pulse = 1 + 0.12 * Math.sin(t / 130);
    ctx.save(); ctx.lineWidth = 4; ctx.strokeStyle = '#ffe36a'; ctx.setLineDash([10, 9]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.globalAlpha = 0.75; ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(a.x, a.y, 25 * pulse, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(b.x, b.y, 25 * pulse, 0, TAU); ctx.fillStyle = 'rgba(255,227,106,.22)'; ctx.fill(); ctx.stroke();
    ctx.restore();
    const ph = ((t - hp.t0) % hp.loop) / hp.loop;
    let hx: number, hy: number, press = false, alpha = 1;
    if (ph < 0.2) { hx = a.x; hy = a.y; press = ph > 0.1; alpha = ease(ph / 0.12); }
    else if (ph < 0.7) { const k = ease((ph - 0.2) / 0.5); hx = a.x + (b.x - a.x) * k; hy = a.y + (b.y - a.y) * k; press = true; }
    else if (ph < 0.85) { hx = b.x; hy = b.y; press = ph < 0.78; }
    else { hx = b.x; hy = b.y; alpha = 1 - (ph - 0.85) / 0.15; }
    ctx.save(); ctx.globalAlpha = Math.max(0, alpha); this.drawHand(hx + 4, hy + 6, press); ctx.restore();
  }

  private toggleRoute(): void {
    if (this.showRoute) { this.showRoute = false; this.$('bHole').classList.remove('glow'); return; }
    if (this.won) return;
    const cs = this.curSolve;
    if (!cs || cs.status === 'running') { this.toast('Calcolo della strada in corso…'); return; }
    if (cs.status !== 'solved' || !cs.path || !cs.path.length) { this.toast("Da questa posizione non c'è una strada: torna indietro"); sfx.error(); return; }
    this.showRoute = true; this.attempt.aids++; this.$('bHole').classList.add('glow'); sfx.hint();
    this.toast("Strada: i numeri indicano l'ordine delle mosse. Tocca ancora il tasto per nasconderla.", 3200);
  }

  private drawRoute(): void {
    const path = this.curSolve && this.curSolve.path;
    if (!this.showRoute || !path) return;
    const ctx = this.ctx;
    ctx.save(); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(20,12,6,.8)'; ctx.fillStyle = 'rgba(20,12,6,.8)';
    path.forEach(([f, t]) => {
      const a = this.holePos(f), b = this.holePos(t), dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      const x1 = a.x + ux * 17, y1 = a.y + uy * 17, x2 = b.x - ux * 20, y2 = b.y - uy * 20;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x2 + ux * 8, y2 + uy * 8); ctx.lineTo(x2 - uy * 6, y2 + ux * 6); ctx.lineTo(x2 + uy * 6, y2 - ux * 6); ctx.closePath(); ctx.fill();
    });
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    path.forEach(([f], k) => {
      const a = this.holePos(f); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(a.x, a.y, 11, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillText(String(k + 1), a.x, a.y + 0.5);
    });
    ctx.restore();
  }

  private render(t: number): void {
    const ctx = this.ctx, LD = this.LD;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.clearRect(0, 0, this.W, this.H);
    ctx.save(); ctx.translate(this.ox, this.oy); ctx.scale(this.scale, this.scale);
    if (!this.LV) { ctx.restore(); return; }
    const bs = this.boardSprite;
    ctx.drawImage(bs.c, -bs.off, -bs.off, bs.w, bs.h);
    for (let h = 0; h < LD.holes.length; h++) this.drawHole(LD.holes[h].x, LD.holes[h].y);
    for (let i = 0; i < LD.n; i++) {
      this.drawShape(i);
      for (const sc of this.screws) {
        if (!sc.moved && LD.head[sc.i] === i && !sc.anim && this.selected !== sc.i) {
          const p = this.holePos(sc.hole); this.drawScrew(p.x, p.y, sc.i * 1.3, 1, 0);
        }
      }
    }
    this.drawPatches();
    // viti mosse, animate o selezionate (sopra a tutto)
    for (const sc of this.screws) {
      if (!(sc.moved || sc.anim || this.selected === sc.i)) continue;
      const d = this.screwDrawState(sc, t); this.drawScrew(d.x, d.y, d.rot, d.s, d.lift);
    }
    // fori di destinazione se una vite e' selezionata
    if (this.selected >= 0 && !this.busy()) {
      const pulse = 0.5 + 0.5 * Math.sin(t / 160);
      for (let h = 0; h < LD.holes.length; h++) if (this.holeFree(h)) {
        const p = LD.holes[h]; ctx.beginPath(); ctx.arc(p.x, p.y, 24 + pulse * 3, 0, TAU);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 + 0.35 * pulse) + ')'; ctx.lineWidth = 3; ctx.stroke();
      }
    }
    this.drawHintLayer(t);
    this.drawRoute();
    for (const p of this.particles) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s, -p.s * 0.5, p.s * 2, p.s); ctx.restore(); }
    ctx.restore();
  }

  // ---------- input ----------
  private hitScrew(x: number, y: number): Hit {
    let best: Hit = null, bd = 28;
    for (const sc of this.screws) {
      if (sc.anim) continue;
      const p = this.holePos(sc.hole), d = Math.hypot(p.x - x, p.y - y);
      if (d >= bd) continue;
      if (sc.moved) { best = { i: sc.i, blocked: true, moved: true }; bd = d; continue; }
      if (this.isBlockedScrew(sc)) {
        // visibile e toccabile solo se parzialmente scoperta
        covers(this.LD, this.ST.left);
        let partial = false;
        for (const T of this.LD.upper[this.LD.head[sc.i]]) {
          if ((this.LD.F0[T] & ~this.ST.left) === 0) continue;
          const poly = polyOf(this.LD, T, this.ST.left); if (!poly) continue;
          if (signedDist(p.x, p.y, poly) > -12) { partial = true; break; }
        }
        if (!partial) continue;
        best = { i: sc.i, blocked: true }; bd = d;
      } else { best = { i: sc.i, blocked: false }; bd = d; }
    }
    return best;
  }

  private nearestHole(x: number, y: number, maxD: number): number {
    let b = -1, bd = maxD;
    for (let h = 0; h < this.LD.holes.length; h++) {
      const d = Math.hypot(this.LD.holes[h].x - x, this.LD.holes[h].y - y);
      if (d < bd) { bd = d; b = h; }
    }
    return b;
  }

  private attemptDrop(q: number): boolean {
    const sc = this.screws[this.selected]; if (!sc) return false;
    if (this.holeFree(q)) { this.doMove(sc.hole, q); return true; }
    const covered = (this.LG.covAll >> q) & 1;
    this.error(covered ? 'Quel foro è coperto da un pezzo' : 'Quel foro è già occupato');
    return false;
  }

  private beginSelect(i: number, e: PointerEvent, p: { x: number; y: number }): void {
    this.selected = i; sfx.select(); vib(8);
    this.drag = { id: e.pointerId, sx: p.x, sy: p.y, x: p.x, y: p.y, moved: false };
    try { this.cv.setPointerCapture(e.pointerId); } catch { /* ignora */ }
  }

  private blockedMsg(hit: NonNullable<Hit>): string {
    return hit.moved ? 'Vite già spostata: resta bloccata nel suo foro' : 'Questa vite è bloccata da un altro pezzo';
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.LV || this.won || this.$('menu').classList.contains('show') || this.$('win').classList.contains('show')) return;
    ensureAudio(); if (this.busy()) return;
    e.preventDefault();
    const p = this.toLogical(e); this.lastAct = now();
    const hit = this.hitScrew(p.x, p.y);
    if (this.selected >= 0) {
      if (hit && hit.i === this.selected) { this.selected = -1; this.drag = null; return; }
      const q = this.nearestHole(p.x, p.y, 34);
      if (q >= 0) {
        if (hit && !hit.blocked && q === this.screws[hit.i].hole) { this.beginSelect(hit.i, e, p); return; }
        this.attemptDrop(q); return;
      }
      if (hit && !hit.blocked) { this.beginSelect(hit.i, e, p); return; }
      if (hit && hit.blocked) { this.error(this.blockedMsg(hit)); return; }
      this.selected = -1; return;
    }
    if (hit) {
      if (hit.blocked) { this.error(this.blockedMsg(hit)); return; }
      this.beginSelect(hit.i, e, p);
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    const p = this.toLogical(e); this.drag.x = p.x; this.drag.y = p.y;
    if (!this.drag.moved && Math.hypot(p.x - this.drag.sx, p.y - this.drag.sy) > 12) this.drag.moved = true;
  };

  private endDrag = (e: PointerEvent): void => {
    if (!this.drag || e.pointerId !== this.drag.id) return;
    const d = this.drag; this.drag = null;
    if (!d.moved) return;
    const q = this.nearestHole(d.x, d.y, 40);
    if (q >= 0) { if (!this.attemptDrop(q)) this.selected = -1; } else this.selected = -1;
  };

  // ---------- interfaccia ----------
  private toast(msg: string, ms = 2200): void {
    const el = this.$('toastT'); el.textContent = msg; el.classList.add('show');
    clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => el.classList.remove('show'), ms);
  }

  private updateHUD(): void {
    this.$('moves').textContent = String(this.states.length - 1);
    this.$('title').textContent = this.LV.name;
    this.$('tier').textContent = 'Livello ' + this.levelId + ' · ' + TIER_NAMES[this.LV.tier];
    this.$('bUndo').classList.toggle('dis', this.states.length <= 1);
    this.updateHintUI();
  }

  private static readonly SND_ON = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z" fill="#fff"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  private static readonly SND_OFF = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z" fill="#fff"/><path d="M16 9l5 6M21 9l-5 6" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>';
  private setSound(m: boolean): void { setMuted(m); this.$('btnSound').innerHTML = m ? GameController.SND_OFF : GameController.SND_ON; }

  private buildMenu(): void {
    const box = this.$('levels'); box.innerHTML = '';
    for (let t = 0; t < TIER_NAMES.length; t++) {
      const ids: number[] = [];
      LEVELS.forEach((l, k) => { if (l.tier === t) ids.push(k + 1); });
      if (!ids.length) continue;
      const h = document.createElement('div'); h.className = 'tierH';
      h.innerHTML = TIER_NAMES[t] + '<span>' + ids.length + (ids.length === 1 ? ' livello' : ' livelli') + '</span>';
      box.appendChild(h);
      const gd = document.createElement('div'); gd.className = 'grid';
      for (const id of ids) {
        const lv = LEVELS[id - 1], b = document.createElement('button'); b.className = 'lv';
        b.appendChild(makeThumb(lv.shapes, 150));
        const lab = document.createElement('div'); lab.className = 'lab'; lab.textContent = id + ' · ' + lv.name; b.appendChild(lab);
        const sm = document.createElement('small');
        const open = isUnlocked(id, this.prog.best), st = this.prog.stars?.[id];
        sm.textContent = !open ? 'Vinci il ' + (id - 1) + ' per sbloccare'
          : this.prog.best[id] !== undefined ? (st ? starText(st) + ' · ' : '') + this.prog.best[id] + ' mosse' : lv.shapes.length + ' pezzi';
        b.appendChild(sm);
        if (this.prog.best[id] !== undefined) b.classList.add('done');
        if (id === this.levelId) b.classList.add('cur');
        if (!open) { b.classList.add('locked'); b.disabled = true; b.setAttribute('aria-label', 'Livello ' + id + ' bloccato'); }
        else b.onclick = () => { this.closeMenu(); this.startLevel(id); };
        gd.appendChild(b);
      }
      box.appendChild(gd);
    }
  }

  private openMenu(): void { this.buildMenu(); this.$('menu').classList.add('show'); }
  private closeMenu(): void { this.$('menu').classList.remove('show'); }
  private nextLevelId(): number { for (let i = 1; i <= LEVELS.length; i++) if (this.prog.best[i] === undefined) return i; return this.levelId; }

  private showWin(): void {
    const mv = this.states.length - 1, old = this.prog.best[this.levelId];
    const rec = old === undefined || mv < old;
    if (rec) this.prog.best[this.levelId] = mv;
    const stars = starsFor(this.attempt);
    const prevStars = this.prog.stars?.[this.levelId] ?? 0;
    this.prog.stars = { ...(this.prog.stars ?? {}), [this.levelId]: Math.max(prevStars, stars) };
    this.saveProg();
    this.$('winStars').textContent = starText(stars);
    this.$('winStarsSub').textContent = stars === 3 ? 'Senza aiuti né correzioni' : stars === 2 ? 'Con qualche correzione' : this.attempt.aids > 0 ? 'Con aiuto' : 'Con molte correzioni';
    this.$('winMoves').textContent = String(mv); this.$('winTitle').textContent = 'Ben fatto!';
    this.$('winSub').textContent = old === undefined ? 'mosse · primo completamento' : rec ? 'mosse · nuovo record (prima ' + old + ')' : 'mosse · record ' + old;
    this.$('btnNext').textContent = this.levelId >= LEVELS.length ? 'Fine' : 'Avanti';
    this.$('win').classList.add('show'); sfx.win(); vib(40);
    const cols = ['#ffd24a', '#5cd3ff', '#ff7a6b', '#7be08a', '#c59bff'];
    for (let i = 0; i < 90; i++) {
      this.particles.push({
        x: BW / 2 + (Math.random() - 0.5) * 200, y: BH * 0.35, vx: (Math.random() - 0.5) * 900, vy: -Math.random() * 900 - 200,
        r: Math.random() * 6, vr: (Math.random() - 0.5) * 12, s: 4 + Math.random() * 5, c: cols[i % 5], life: 2.2 + Math.random()
      });
    }
  }

  private bindUI(): void {
    const click = (id: string, fn: () => void) => { this.$(id).onclick = fn; };
    click('btnMenu', () => { ensureAudio(); this.openMenu(); });
    click('btnSound', () => { ensureAudio(); this.setSound(!isMuted()); if (!isMuted()) sfx.select(); });
    click('btnPlay', () => {
      ensureAudio(); this.closeMenu();
      if (this.levelId !== this.nextLevelId() && this.prog.best[this.levelId] !== undefined) this.startLevel(this.nextLevelId());
    });
    click('btnResetProg', () => {
      const b = this.$('btnResetProg');
      if (!this.resetArm) {
        this.resetArm = 1; b.textContent = 'Tocca ancora per confermare';
        window.setTimeout(() => { this.resetArm = 0; b.textContent = 'Azzera progressi'; }, 3000);
        return;
      }
      this.resetArm = 0; b.textContent = 'Azzera progressi'; this.prog = { best: {}, last: 1, stars: {} }; this.saveProg(); this.buildMenu();
    });
    click('bRestart', () => { ensureAudio(); if (this.LV) { this.attempt.retries++; this.startLevel(this.levelId, true); } });
    click('bHole', () => { ensureAudio(); this.toggleRoute(); });
    click('bHint', () => { ensureAudio(); this.useHint(); });
    click('bUndo', () => { ensureAudio(); this.undo(); });
    click('btnRewind', this.rewindNow);
    click('btnKeep', () => { if (this.curSolve) this.deadDismissed.add(this.curSolve.key); this.hideDead(); });
    click('btnNext', () => { this.$('win').classList.remove('show'); if (this.levelId >= LEVELS.length) this.openMenu(); else this.startLevel(this.levelId + 1); });
    click('btnAgain', () => { this.$('win').classList.remove('show'); this.startLevel(this.levelId); });
    click('btnToMenu', () => { this.$('win').classList.remove('show'); this.openMenu(); });
    this.cv.addEventListener('pointerdown', this.onPointerDown);
    this.cv.addEventListener('pointermove', this.onPointerMove);
    this.cv.addEventListener('pointerup', this.endDrag);
    this.cv.addEventListener('pointercancel', this.endDrag);
    this.on(window, 'resize', this.layout);
    this.on(window, 'orientationchange', () => window.setTimeout(this.layout, 200));
  }

  // ---------- ciclo ----------
  private frame = (t: number): void => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
    if (this.LV) {
      this.updateVisuals(dt, t);
      if (!this.won && t - this.lastAct > 45000 && !this.idleStuck) { this.idleStuck = true; this.updateHintUI(); this.toast('Serve una mano? Tocca la lampadina'); }
    }
    this.render(t);
    this.raf = requestAnimationFrame(this.frame);
  };

  /** interfaccia di debug per i test end-to-end */
  debug() {
    return {
      st: () => this.ST, LD: () => this.LD, LV: () => this.LV, cur: () => this.curSolve,
      startLevel: (id: number) => this.startLevel(id), doMove: (f: number, t: number) => this.doMove(f, t),
      legal: () => this.LG, toScreen: (x: number, y: number) => ({ x: this.ox + x * this.scale, y: this.oy + y * this.scale }),
      states: () => this.states, busy: () => this.busy(), V: () => this.V, screws: () => this.screws, errs: () => this.errStreak,
      hintReady: () => this.hintReady(), patches: () => this.patches, levelCount: () => LEVELS.length
    };
  }
}
