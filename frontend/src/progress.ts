/** Regole di avanzamento: sblocco progressivo e stelle. Funzioni pure, provate in tests/progress.test.ts. */

/** I livelli fino a questo numero (Facile e Medio) sono sempre aperti; dal successivo (Difficile) serve aver vinto il precedente. */
export const FREE_UP_TO = 6;

export interface Progress {
  best: Record<number, number>;
  last: number;
  stars?: Record<number, number>;
}

export function isUnlocked(id: number, best: Record<number, number>): boolean {
  return id <= FREE_UP_TO || best[id - 1] !== undefined;
}

/** Tentativo in corso: annullamenti, ritorni e riavvii (retries) e aiuti usati (Strada o lampadina). */
export interface Attempt { retries: number; aids: number }

/**
 * 3 stelle: nessun aiuto e nessun annullamento, ritorno o riavvio.
 * 2 stelle: nessun aiuto e al massimo 3 annullamenti, ritorni o riavvii.
 * 1 stella: negli altri casi (aiuto usato oppure più di 3 correzioni).
 */
export function starsFor(a: Attempt): 1 | 2 | 3 {
  if (a.aids > 0) return 1;
  if (a.retries === 0) return 3;
  return a.retries <= 3 ? 2 : 1;
}

export function starText(n: number): string {
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}
