package io.github.auticad.svita.generator;

import static io.github.auticad.svita.engine.Geometry.area;
import static io.github.auticad.svita.engine.Geometry.signedDist;

import io.github.auticad.svita.engine.Engine;
import io.github.auticad.svita.engine.Legal;
import io.github.auticad.svita.engine.LevelData;
import io.github.auticad.svita.engine.State;
import io.github.auticad.svita.model.Level;
import io.github.auticad.svita.model.Pt;
import io.github.auticad.svita.model.ScrewDef;
import io.github.auticad.svita.model.ShapeDef;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Generatore di livelli con intreccio vero (porting di tools/gen8.js): ricerca locale con raffreddamento
 * simulato su disposizioni di assi, ordine di sovrapposizione per coppia e cicli A sopra B sopra C sopra A.
 * La ricerca dura un numero fisso di iterazioni, quindi a parita' di seme il risultato e' riproducibile.
 */
public final class WeaveGenerator {
    public static final double BW = 600, BH = 760, CLEAR = 22;
    static final double[][] PARK = {{48, 300}, {48, 460}, {552, 300}, {552, 460}, {200, 48}, {400, 48}};
    private static final String[] COLORS = {"#c98b4a", "#a8693a", "#d9a65e", "#8f5b34", "#e0b574", "#b57a42", "#9c6a3d", "#d19a56", "#7e5230"};

    /** Disposizione: assi e coppie con ordine rovesciato (chiave "i,j" con i &lt; j). */
    public record Layout(List<Bar> bars, Set<String> flip) {
        Layout copy() {
            List<Bar> b = new ArrayList<>();
            for (Bar x : bars) b.add(x.copy());
            return new Layout(b, new HashSet<>(flip));
        }
    }

    public record Geom(double[][][] shapes, double[][] ov) { }

    public record Built(double[][][] shapes, List<ScrewDef> screws, List<Pt> cand) { }

    public record Analysis(int extra, int trap, int forced, int moves, List<int[]> path, List<int[]> steps) { }

    public record Eval(double score, Analysis analysis, int freeCount, int cycles, Layout layout,
                       double[][][] shapes, List<ScrewDef> screws, List<Pt> free, List<int[]> over) { }

    private final int n, fmax, mincyc;
    private final Mulberry32 rnd;

    public WeaveGenerator(int n, long seed, int fmax, int mincyc) {
        this.n = n; this.fmax = fmax; this.mincyc = mincyc;
        this.rnd = new Mulberry32(seed * 7919 + n);
    }

    // ---------------------------------------------------------------- geometria

    static double r1(double v) { return Math.floor(v * 10 + 0.5) / 10; }

    static double[][] roundRect(double len, double t, double r) {
        double[][] pts = {{-len / 2, -t / 2}, {len / 2, -t / 2}, {len / 2, t / 2}, {-len / 2, t / 2}};
        List<double[]> out = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            double[] p = pts[i], a = pts[(i + 3) % 4], b = pts[(i + 1) % 4];
            double d1 = Math.hypot(a[0] - p[0], a[1] - p[1]), d2 = Math.hypot(b[0] - p[0], b[1] - p[1]);
            double[] pa = {p[0] + (a[0] - p[0]) / d1 * r, p[1] + (a[1] - p[1]) / d1 * r};
            double[] pb = {p[0] + (b[0] - p[0]) / d2 * r, p[1] + (b[1] - p[1]) / d2 * r};
            for (int k = 0; k <= 5; k++) {
                double tt = k / 5.0, u = 1 - tt;
                out.add(new double[]{u * u * pa[0] + 2 * u * tt * p[0] + tt * tt * pb[0], u * u * pa[1] + 2 * u * tt * p[1] + tt * tt * pb[1]});
            }
        }
        return out.toArray(new double[0][]);
    }

    public static double[][] placeBar(Bar b) {
        double cs = StrictMath.cos(b.ang), sn = StrictMath.sin(b.ang);
        double[][] rr = roundRect(b.length, 54, 12);
        double[][] out = new double[rr.length][2];
        for (int i = 0; i < rr.length; i++) {
            out[i][0] = r1(b.cx + rr[i][0] * cs - rr[i][1] * sn);
            out[i][1] = r1(b.cy + rr[i][0] * sn + rr[i][1] * cs);
        }
        return out;
    }

    /** Ritaglio di Sutherland-Hodgman contro un poligono convesso. */
    public static double[][] clip(double[][] subj, double[][] cp) {
        boolean ccw = area(cp) > 0;
        List<double[]> out = new ArrayList<>();
        for (double[] p : subj) out.add(p.clone());
        for (int i = 0; i < cp.length && !out.isEmpty(); i++) {
            double[] a = cp[i], b = cp[(i + 1) % cp.length];
            List<double[]> inp = out;
            out = new ArrayList<>();
            for (int k = 0; k < inp.size(); k++) {
                double[] pp = inp.get(k), qq = inp.get((k + 1) % inp.size());
                double sp = side(a, b, pp), sq = side(a, b, qq);
                boolean ip = ccw ? sp >= 0 : sp <= 0, iq = ccw ? sq >= 0 : sq <= 0;
                if (ip) out.add(pp);
                if (ip != iq) {
                    double t = sp / (sp - sq);
                    out.add(new double[]{pp[0] + (qq[0] - pp[0]) * t, pp[1] + (qq[1] - pp[1]) * t});
                }
            }
        }
        return out.toArray(new double[0][]);
    }

    private static double side(double[] a, double[] b, double[] p) {
        return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    }

    static double ar(double[][] p) { return p.length < 3 ? 0 : Math.abs(area(p)); }

    public static Geom geom(List<Bar> bars) {
        int nn = bars.size();
        double[][][] shapes = new double[nn][][];
        for (int i = 0; i < nn; i++) shapes[i] = placeBar(bars.get(i));
        double[][] ov = new double[nn][nn];
        for (int i = 0; i < nn; i++) for (int j = i + 1; j < nn; j++) ov[i][j] = ov[j][i] = ar(clip(shapes[i], shapes[j]));
        return new Geom(shapes, ov);
    }

    static List<int[]> overList(Layout l) {
        List<int[]> o = new ArrayList<>();
        for (String k : sortedFlip(l)) {
            String[] s = k.split(",");
            o.add(new int[]{Integer.parseInt(s[0]), Integer.parseInt(s[1])});
        }
        return o;
    }

    private static List<String> sortedFlip(Layout l) {
        List<String> keys = new ArrayList<>(l.flip());
        keys.sort((x, y) -> {
            String[] a = x.split(","), b = y.split(",");
            int c = Integer.compare(Integer.parseInt(a[0]), Integer.parseInt(b[0]));
            return c != 0 ? c : Integer.compare(Integer.parseInt(a[1]), Integer.parseInt(b[1]));
        });
        return keys;
    }

    private static boolean above(Layout l, int a, int b) {
        return a > b ? !l.flip().contains(b + "," + a) : l.flip().contains(a + "," + b);
    }

    /** Conta i cicli di tre assi: {veri (senza intersezione comune), falsi}. */
    public static int[] cycles(Layout l, Geom g) {
        int nn = l.bars().size(), good = 0, bad = 0;
        for (int a = 0; a < nn; a++) for (int b = a + 1; b < nn; b++) {
            if (g.ov()[a][b] < 30) continue;
            for (int c = b + 1; c < nn; c++) {
                if (g.ov()[a][c] < 30 || g.ov()[b][c] < 30) continue;
                boolean cyc = (above(l, a, b) && above(l, b, c) && above(l, c, a)) || (above(l, b, a) && above(l, c, b) && above(l, a, c));
                if (!cyc) continue;
                double common = ar(clip(clip(g.shapes()[a], g.shapes()[b]), g.shapes()[c]));
                if (common > 4) bad++; else good++;
            }
        }
        return new int[]{good, bad};
    }

    // ---------------------------------------------------------------- costruzione del livello

    public static Built build(List<Bar> bars, Geom g) {
        double[][][] shapes = g.shapes();
        for (double[][] sh : shapes) {
            for (double[] p : sh) if (!(p[0] > 24 && p[0] < BW - 24 && p[1] > 24 && p[1] < BH - 24)) return null;
        }
        List<ScrewDef> screws = new ArrayList<>();
        for (int i = 0; i < bars.size(); i++) {
            Bar b = bars.get(i);
            int[] offs = b.k == 3 ? new int[]{-1, 0, 1} : new int[]{-1, 1};
            for (int sgn : offs) {
                ScrewDef ok = null;
                double[] trial = sgn == 0 ? new double[]{0, 14, -14, 24, -24} : new double[]{36, 44, 52, 60, 68, 76, 30};
                for (double off : trial) {
                    double t = sgn == 0 ? off : sgn * (b.length / 2 - off);
                    double x = r1(b.cx + t * StrictMath.cos(b.ang)), y = r1(b.cy + t * StrictMath.sin(b.ang));
                    if (x < 36 || x > BW - 36 || y < 36 || y > BH - 36) continue;
                    boolean good = true;
                    for (int j = 0; j < bars.size() && good; j++) if (j != i) {
                        double d = signedDist(x, y, shapes[j]);
                        if (d > -LevelData.PIN_DEPTH && d < CLEAR) good = false;
                    }
                    for (ScrewDef s : screws) if (good && Math.hypot(s.x() - x, s.y() - y) < 50) good = false;
                    if (good) { ok = new ScrewDef(x, y, i); break; }
                }
                if (ok == null) return null;
                screws.add(ok);
            }
        }
        if (screws.size() > 23) return null;
        List<Pt> cand = new ArrayList<>();
        for (double[] pk : PARK) {
            boolean free = true;
            for (double[][] sh : shapes) if (signedDist(pk[0], pk[1], sh) < LevelData.R_COV + 8) { free = false; break; }
            for (ScrewDef s : screws) if (free && Math.hypot(s.x() - pk[0], s.y() - pk[1]) < 54) free = false;
            if (free) cand.add(new Pt(pk[0], pk[1]));
        }
        if (cand.size() < 2) return null;
        return new Built(shapes, screws, cand);
    }

    // ---------------------------------------------------------------- analisi

    private static final class Search {
        final LevelData ld;
        final int cap;
        final Map<Long, Boolean> memo = new HashMap<>();
        int nodes;
        boolean over;

        Search(LevelData ld, int cap) { this.ld = ld; this.cap = cap; }

        boolean win(State st) {
            if (Engine.isWin(ld, st.left())) return true;
            Boolean m = memo.get(st.key());
            if (m != null) return m;
            if (++nodes > cap) { over = true; return false; }
            Legal info = Engine.legal(ld, st);
            boolean r = false;
            for (int f : info.sources()) {
                for (int t = 0; t < ld.holeCount && !r; t++) {
                    if (((info.free() >> t) & 1) != 0 && win(Engine.apply(ld, st, f, t))) r = true;
                }
                if (r) break;
            }
            memo.put(st.key(), r);
            return r;
        }
    }

    /** Analisi esatta: numero di mosse vincenti per passo lungo un percorso vincente; null se irrisolvibile o oltre il limite. */
    public static Analysis analyze(LevelData ld, int cap) {
        Search s = new Search(ld, cap);
        State st = State.initial();
        if (!s.win(st) || s.over) return null;
        int extra = 0, trap = 0, forced = 0, moves = 0;
        List<int[]> path = new ArrayList<>(), steps = new ArrayList<>();
        while (!Engine.isWin(ld, st.left())) {
            Legal info = Engine.legal(ld, st);
            List<int[]> ms = new ArrayList<>(), good = new ArrayList<>();
            for (int f : info.sources()) for (int t = 0; t < ld.holeCount; t++) if (((info.free() >> t) & 1) != 0) ms.add(new int[]{f, t});
            for (int[] mv : ms) if (s.win(Engine.apply(ld, st, mv[0], mv[1]))) good.add(mv);
            if (s.over) return null;
            if (good.isEmpty()) return null;
            steps.add(new int[]{ms.size(), good.size()});
            extra += good.size() - 1;
            trap += ms.size() - good.size();
            if (good.size() == 1) forced++;
            moves++;
            path.add(good.get(0));
            st = Engine.apply(ld, st, good.get(0)[0], good.get(0)[1]);
        }
        return new Analysis(extra, trap, forced, moves, path, steps);
    }

    private static Level plain(Built b, List<Pt> free, List<int[]> over) {
        List<ShapeDef> sh = new ArrayList<>();
        for (double[][] p : b.shapes()) sh.add(new ShapeDef("asse", "#c98b4a", p, null));
        return new Level(0, "", 4, free.size(), 0, sh, b.screws(), free, over, List.of());
    }

    public Eval evalBars(Layout l) {
        Geom g = geom(l.bars());
        int[] cy = cycles(l, g);
        if (cy[1] > 0 || cy[0] < mincyc) return null;
        Built base = build(l.bars(), g);
        if (base == null) return null;
        Eval res = null;
        List<int[]> over = overList(l);
        for (int f = 2; f <= Math.min(fmax, base.cand().size()); f++) {
            List<Pt> free = new ArrayList<>(base.cand().subList(0, f));
            LevelData ld;
            try { ld = new LevelData(plain(base, free, over)); } catch (RuntimeException e) { continue; }
            Analysis a = analyze(ld, 120000);
            if (a == null) continue;
            double score = a.extra() * 1.5 - a.forced() * 2.5 - a.moves() * 0.5 + (f - 2) * 8;
            if (res == null || score < res.score()) res = new Eval(score, a, f, cy[0], l, base.shapes(), base.screws(), free, over);
        }
        return res;
    }

    // ---------------------------------------------------------------- ricerca

    Layout random() {
        List<Bar> bars = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            double len = 230 + Math.floor(rnd.next() * 5) * 25;
            double ang = Math.floor(rnd.next() * 12) * 15 * Math.PI / 180;
            double cx = 170 + rnd.next() * 260;
            double cy = 210 + rnd.next() * 340;
            int k = rnd.next() < 0.35 ? 3 : 2;
            bars.add(new Bar(len, ang, cx, cy, k));
        }
        Layout l = new Layout(bars, new HashSet<>());
        Geom g = geom(bars);
        for (int i = 0; i < n; i++) for (int j = i + 1; j < n; j++) if (g.ov()[i][j] > 30 && rnd.next() < 0.5) l.flip().add(i + "," + j);
        return l;
    }

    Layout mutate(Layout l) {
        Layout nb = l.copy();
        double t = rnd.next();
        int i = (int) Math.floor(rnd.next() * n);
        Bar b = nb.bars().get(i);
        if (t < 0.35) { b.cx += (rnd.next() - .5) * 110; b.cy += (rnd.next() - .5) * 110; }
        else if (t < 0.5) b.ang += (Math.floor(rnd.next() * 5) - 2) * 15 * Math.PI / 180;
        else if (t < 0.6) b.length = 230 + Math.floor(rnd.next() * 5) * 25;
        else if (t < 0.68) b.k = b.k == 3 ? 2 : 3;
        else {
            Geom g = geom(nb.bars());
            List<String> pairs = new ArrayList<>();
            for (int a = 0; a < n; a++) for (int c = a + 1; c < n; c++) if (g.ov()[a][c] > 30) pairs.add(a + "," + c);
            if (!pairs.isEmpty()) {
                String k = pairs.get((int) Math.floor(rnd.next() * pairs.size()));
                if (!nb.flip().remove(k)) nb.flip().add(k);
            }
        }
        return nb;
    }

    /** Ricerca con un numero fisso di iterazioni; restituisce il migliore trovato oppure null. */
    public Eval search(int iterations) {
        Eval cur = null, best = null;
        Layout curL = null;
        for (int it = 0; it < iterations; it++) {
            Layout l = cur != null && rnd.next() < 0.93 ? mutate(curL) : random();
            Eval e = evalBars(l);
            if (e == null) continue;
            double temp = Math.max(0.5, 6 * (1 - (double) it / iterations));
            if (cur == null || e.score() < cur.score() || rnd.next() < StrictMath.exp((cur.score() - e.score()) / temp)) { cur = e; curL = l; }
            if (best == null || e.score() < best.score()) best = e;
        }
        return best;
    }

    // ---------------------------------------------------------------- conversione in livello di gioco

    public static Level toLevel(Eval e, int id, String name) {
        List<ShapeDef> shapes = new ArrayList<>();
        List<Bar> bars = e.layout().bars();
        for (int i = 0; i < bars.size(); i++) {
            Bar b = bars.get(i);
            double c = StrictMath.cos(b.ang), s = StrictMath.sin(b.ang), h = b.length / 2 - 6;
            List<Object> deco = new ArrayList<>();
            deco.add(line(b, c, s, h, -11, 3, "rgba(60,30,10,.22)"));
            deco.add(line(b, c, s, h, 4, 2, "rgba(255,235,200,.25)"));
            deco.add(line(b, c, s, h, 13, 3, "rgba(60,30,10,.18)"));
            shapes.add(new ShapeDef("asse", COLORS[(i + 3) % COLORS.length], e.shapes()[i], deco));
        }
        List<int[]> sol = new ArrayList<>();
        for (int[] m : e.analysis().path()) sol.add(m.clone());
        return new Level(id, name, 4, e.freeCount(), e.analysis().moves(), shapes, e.screws(), e.free(), e.over(), sol);
    }

    private static List<Object> line(Bar b, double c, double s, double h, double off, int width, String color) {
        List<Object> p1 = Arrays.asList(r1(b.cx - h * c - off * s), r1(b.cy - h * s + off * c));
        List<Object> p2 = Arrays.asList(r1(b.cx + h * c - off * s), r1(b.cy + h * s + off * c));
        return Arrays.asList("l", Arrays.asList(p1, p2), width, color);
    }
}
