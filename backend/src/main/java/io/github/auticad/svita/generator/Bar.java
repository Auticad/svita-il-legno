package io.github.auticad.svita.generator;

/** Asse del generatore: lunghezza, angolo (rad), centro e numero di viti (2 o 3). */
public final class Bar {
    public double length, ang, cx, cy;
    public int k;

    public Bar(double length, double ang, double cx, double cy, int k) {
        this.length = length; this.ang = ang; this.cx = cx; this.cy = cy; this.k = k;
    }

    public Bar copy() { return new Bar(length, ang, cx, cy, k); }
}
