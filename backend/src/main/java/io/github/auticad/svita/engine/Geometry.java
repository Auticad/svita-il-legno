package io.github.auticad.svita.engine;

/** Geometria piana: tutte le funzioni sono identiche a quelle del motore JavaScript di riferimento. */
public final class Geometry {
    private Geometry() { }

    public static double area(double[][] p) {
        double a = 0;
        for (int i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
        return a / 2;
    }

    /** Baricentro e area (area sempre positiva): {x, y, area}. */
    public static double[] centroid(double[][] p) {
        double a = 0, cx = 0, cy = 0;
        for (int i = 0, j = p.length - 1; i < p.length; j = i++) {
            double c = p[j][0] * p[i][1] - p[i][0] * p[j][1];
            a += c;
            cx += (p[j][0] + p[i][0]) * c;
            cy += (p[j][1] + p[i][1]) * c;
        }
        a /= 2;
        return new double[]{cx / (6 * a), cy / (6 * a), Math.abs(a)};
    }

    /** Distanza con segno dal bordo: negativa dentro il poligono. */
    public static double signedDist(double px, double py, double[][] pts) {
        boolean inside = false;
        double minD = Double.POSITIVE_INFINITY;
        for (int i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            double xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
            if (((yi > py) != (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
            double dx = xj - xi, dy = yj - yi;
            double den = dx * dx + dy * dy;
            double t = ((px - xi) * dx + (py - yi) * dy) / (den == 0 ? 1 : den);
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            double qx = xi + t * dx - px, qy = yi + t * dy - py;
            double d = qx * qx + qy * qy;
            if (d < minD) minD = d;
        }
        double d = Math.sqrt(minD);
        return inside ? -d : d;
    }

    public static double[][] rotate(double[][] pts, double cx, double cy, double ang) {
        double c = Math.cos(ang), s = Math.sin(ang);
        double[][] out = new double[pts.length][2];
        for (int i = 0; i < pts.length; i++) {
            double x = pts[i][0] - cx, y = pts[i][1] - cy;
            out[i][0] = cx + x * c - y * s;
            out[i][1] = cy + x * s + y * c;
        }
        return out;
    }

    public static double normAngle(double a) {
        while (a > Math.PI) a -= 2 * Math.PI;
        while (a <= -Math.PI) a += 2 * Math.PI;
        return a;
    }
}
