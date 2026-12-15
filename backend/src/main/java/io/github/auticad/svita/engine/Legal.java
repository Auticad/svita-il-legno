package io.github.auticad.svita.engine;

/** Mosse possibili: viti prelevabili, fori di destinazione liberi (bitmask) e fori coperti. */
public record Legal(int[] sources, int free, int covAll) { }
