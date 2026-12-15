package io.github.auticad.svita.engine;

/** Stato logico: viti gia' spostate (bitmask) e fori occupati da viti spostate (bitmask). */
public record State(int left, int occ) {
    public static State initial() { return new State(0, 0); }
    public long key() { return ((long) left << 30) + occ; }
}
