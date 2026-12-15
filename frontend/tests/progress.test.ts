import { describe, expect, it } from 'vitest';
import { FREE_UP_TO, isUnlocked, starText, starsFor } from '../src/progress';

describe('sblocco progressivo', () => {
  it('Facile e Medio (1-6) sono sempre aperti', () => {
    for (let id = 1; id <= FREE_UP_TO; id++) expect(isUnlocked(id, {})).toBe(true);
    expect(FREE_UP_TO).toBe(6);
  });
  it('dal livello 7 serve aver vinto il precedente', () => {
    expect(isUnlocked(7, {})).toBe(false);
    expect(isUnlocked(7, { 6: 14 })).toBe(true);
    expect(isUnlocked(8, { 6: 14 })).toBe(false);
    expect(isUnlocked(20, { 19: 22 })).toBe(true);
  });
  it('vincere un livello avanti non apre quelli intermedi', () => {
    expect(isUnlocked(9, { 8: 18 })).toBe(true);
    expect(isUnlocked(8, { 8: 18 })).toBe(false);
  });
});

describe('stelle', () => {
  it('3 stelle senza aiuti né correzioni', () => { expect(starsFor({ retries: 0, aids: 0 })).toBe(3); });
  it('2 stelle con 1-3 correzioni e nessun aiuto', () => {
    expect(starsFor({ retries: 1, aids: 0 })).toBe(2);
    expect(starsFor({ retries: 3, aids: 0 })).toBe(2);
  });
  it('1 stella con più di 3 correzioni o con qualsiasi aiuto', () => {
    expect(starsFor({ retries: 4, aids: 0 })).toBe(1);
    expect(starsFor({ retries: 0, aids: 1 })).toBe(1);
  });
  it('testo con stelle piene e vuote', () => {
    expect(starText(3)).toBe('★★★');
    expect(starText(2)).toBe('★★☆');
    expect(starText(1)).toBe('★☆☆');
  });
});
