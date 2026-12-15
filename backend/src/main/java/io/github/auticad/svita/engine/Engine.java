package io.github.auticad.svita.engine;

/** Regole del gioco (stesso comportamento del motore di riferimento JavaScript). */
public final class Engine {
    private Engine() { }

    static int pinsOf(LevelData ld, int i, int left) { return ld.pins0[i] & ~left; }

    static int covOf(LevelData ld, int i, int pins) {
        if (Integer.bitCount(pins) >= 2) return ld.covInit[i];
        int r = ld.restCov[i][31 - Integer.numberOfLeadingZeros(pins)];
        return r >= 0 ? r : ld.covInit[i];
    }

    public static boolean isWin(LevelData ld, int left) {
        for (int i = 0; i < ld.n; i++) if ((ld.pins0[i] & ~left) != 0) return false;
        return true;
    }

    public static Legal legal(LevelData ld, State st) {
        int[] covT = new int[ld.n];
        int all = 0;
        for (int i = 0; i < ld.n; i++) {
            int p = pinsOf(ld, i, st.left());
            if (p == 0) continue;
            covT[i] = covOf(ld, i, p);
            all |= covT[i];
        }
        int unmoved = ((1 << ld.screwCount) - 1) & ~st.left();
        int occupied = st.occ() | unmoved;
        int free = ld.holeMask & ~occupied & ~all;
        int[] src = new int[ld.screwCount + ld.holeCount];
        int k = 0;
        for (int s = 0; s < ld.screwCount; s++) {
            if (((unmoved >> s) & 1) == 0) continue;
            if (!isBlocked(ld, st.left(), covT, s)) src[k++] = s;
        }
        if (!ld.lock) for (int t = 0; t < ld.holeCount; t++) if (((st.occ() >> t) & 1) != 0) src[k++] = t;
        return new Legal(java.util.Arrays.copyOf(src, k), free, all);
    }

    private static boolean isBlocked(LevelData ld, int left, int[] covT, int s) {
        for (int t : ld.upper[ld.head[s]]) {
            if ((ld.pins0[t] & ~left) != 0 && ((covT[t] >> s) & 1) != 0) return true;
        }
        return false;
    }

    public static State apply(LevelData ld, State st, int from, int to) {
        if (from < ld.screwCount && ((st.left() >> from) & 1) == 0) return new State(st.left() | (1 << from), st.occ() | (1 << to));
        return new State(st.left(), (st.occ() & ~(1 << from)) | (1 << to));
    }

    public static boolean isLegal(LevelData ld, State st, int from, int to) {
        Legal l = legal(ld, st);
        boolean src = false;
        for (int s : l.sources()) if (s == from) { src = true; break; }
        return src && ((l.free() >> to) & 1) == 1;
    }

    /** Euristica ammissibile: viti non ancora spostate che tengono ancora un pezzo. */
    static int heuristic(LevelData ld, int left) {
        int u = 0;
        for (int i = 0; i < ld.n; i++) u |= (ld.pins0[i] & ~left);
        return Integer.bitCount(u);
    }
}
