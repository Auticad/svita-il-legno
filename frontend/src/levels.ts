import data from '../../levels/levels.json';
import type { Level } from './engine/types';

/** Catalogo livelli: stessa fonte (levels/levels.json) usata dal backend. */
export const LEVELS = data as unknown as Level[];

export const TIER_NAMES = ['Facile', 'Medio', 'Difficile', 'Esperto', 'Maestro'];
