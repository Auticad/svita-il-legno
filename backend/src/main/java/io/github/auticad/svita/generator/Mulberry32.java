package io.github.auticad.svita.generator;

/** Generatore pseudo-casuale a 32 bit, bit-per-bit identico a quello usato dagli strumenti JavaScript. */
public final class Mulberry32 {
    private int a;

    public Mulberry32(long seed) { this.a = (int) seed; }

    /** Numero in [0, 1). */
    public double next() {
        a += 0x6D2B79F5;
        int t = (a ^ (a >>> 15)) * (1 | a);
        t = (t + (t ^ (t >>> 7)) * (61 | t)) ^ t;
        return ((t ^ (t >>> 14)) & 0xFFFFFFFFL) / 4294967296.0;
    }
}
