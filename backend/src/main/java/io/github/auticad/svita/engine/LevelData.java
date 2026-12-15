package io.github.auticad.svita.engine;

import static io.github.auticad.svita.engine.Geometry.*;

import io.github.auticad.svita.model.Level;
import io.github.auticad.svita.model.ScrewDef;
import java.util.ArrayList;
import java.util.List;

/** Livello preparato per il motore: maschere di fissaggio, ordine per coppia, pose di riposo e coperture. */
public final class LevelData {
    public static final double PIN_DEPTH = 19, R_COV = 19;

    public final Level level;
    public final int n, screwCount, holeCount, holeMask;
    public final double[][] holes;
    public final double[][][] pts;
    public final int[] head;
    public final int[] pins0;        // viti che tengono ciascun pezzo
    public final int[] covInit;
    public final int[][] restCov;    // [pezzo][vite] -> copertura nella posa a riposo, -1 se non applicabile
    public final boolean[][] above;  // above[a][b] = a sta sopra b
    public final int[][] upper;      // per ogni pezzo: i pezzi che gli stanno sopra
    public final boolean lock;

    public LevelData(Level level) {
        this.level = level;
        n = level.shapes().size();
        screwCount = level.screws().size();
        holeCount = screwCount + level.free().size();
        holes = new double[holeCount][2];
        for (int s = 0; s < screwCount; s++) { holes[s][0] = level.screws().get(s).x(); holes[s][1] = level.screws().get(s).y(); }
        for (int f = 0; f < level.free().size(); f++) { holes[screwCount + f][0] = level.free().get(f).x(); holes[screwCount + f][1] = level.free().get(f).y(); }
        int hm = 0;
        for (int h = 0; h < holeCount; h++) hm |= (1 << h);
        holeMask = hm;
        lock = true;

        pts = new double[n][][];
        for (int i = 0; i < n; i++) pts[i] = level.shapes().get(i).pts();

        above = new boolean[n][n];
        for (int a = 0; a < n; a++) for (int b = 0; b < a; b++) above[a][b] = true;
        for (int[] p : level.overOrEmpty()) { above[p[0]][p[1]] = true; above[p[1]][p[0]] = false; }
        upper = new int[n][];
        for (int h = 0; h < n; h++) {
            List<Integer> up = new ArrayList<>();
            for (int t = 0; t < n; t++) if (t != h && above[t][h]) up.add(t);
            upper[h] = up.stream().mapToInt(Integer::intValue).toArray();
        }

        head = new int[screwCount];
        pins0 = new int[n];
        for (int s = 0; s < screwCount; s++) {
            ScrewDef sc = level.screws().get(s);
            head[s] = sc.own();
            for (int i = 0; i < n; i++) {
                if ((i == sc.own() || above[sc.own()][i]) && signedDist(sc.x(), sc.y(), pts[i]) <= -PIN_DEPTH) pins0[i] |= (1 << s);
            }
        }

        covInit = new int[n];
        restCov = new int[n][screwCount];
        for (int i = 0; i < n; i++) {
            covInit[i] = coverBits(pts[i]);
            double[] c = centroid(pts[i]);
            for (int s = 0; s < screwCount; s++) {
                restCov[i][s] = -1;
                if ((pins0[i] & (1 << s)) == 0) continue;
                double px = holes[s][0], py = holes[s][1];
                double rx = c[0] - px, ry = c[1] - py, d = Math.hypot(rx, ry);
                if (d < 8) continue;
                double alpha = Math.atan2(ry, rx);
                double ang = normAngle(Math.PI / 2 - alpha);
                restCov[i][s] = coverBits(rotate(pts[i], px, py, ang));
            }
        }
    }

    private int coverBits(double[][] poly) {
        int m = 0;
        for (int h = 0; h < holeCount; h++) if (signedDist(holes[h][0], holes[h][1], poly) < R_COV) m |= (1 << h);
        return m;
    }
}
