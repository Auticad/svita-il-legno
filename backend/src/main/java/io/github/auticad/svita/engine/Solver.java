package io.github.auticad.svita.engine;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;

/** Ricerca best-first pesata: f = g + w * euristica, a parita' vince il nodo piu' vecchio. */
public final class Solver {
    private record Node(int id, int left, int occ, int g, int parent, int move, int f) { }

    private Solver() { }

    public static SolveResult solve(LevelData ld, State start, int weight, int cap) {
        if (Engine.isWin(ld, start.left())) return new SolveResult("solved", List.of(), 0);
        List<Node> nodes = new ArrayList<>();
        PriorityQueue<Node> heap = new PriorityQueue<>((a, b) -> a.f() != b.f() ? Integer.compare(a.f(), b.f()) : Integer.compare(a.id(), b.id()));
        Map<Long, Integer> visited = new HashMap<>();
        Node root = new Node(0, start.left(), start.occ(), 0, -1, -1, weight * Engine.heuristic(ld, start.left()));
        nodes.add(root);
        visited.put(start.key(), 0);
        heap.add(root);
        int expanded = 0;
        while (!heap.isEmpty()) {
            if (expanded >= cap) return new SolveResult("cap", null, expanded);
            Node cur = heap.poll();
            expanded++;
            State st = new State(cur.left(), cur.occ());
            Legal info = Engine.legal(ld, st);
            for (int from : info.sources()) {
                for (int to = 0; to < ld.holeCount; to++) {
                    if (((info.free() >> to) & 1) == 0) continue;
                    State ns = Engine.apply(ld, st, from, to);
                    Integer pg = visited.get(ns.key());
                    if (pg != null && pg <= cur.g() + 1) continue;
                    visited.put(ns.key(), cur.g() + 1);
                    int id = nodes.size();
                    Node nn = new Node(id, ns.left(), ns.occ(), cur.g() + 1, cur.id(), from * 32 + to,
                            cur.g() + 1 + weight * Engine.heuristic(ld, ns.left()));
                    nodes.add(nn);
                    if (Engine.isWin(ld, ns.left())) return new SolveResult("solved", pathTo(nodes, nn), expanded);
                    heap.add(nn);
                }
            }
        }
        return new SolveResult("dead", null, expanded);
    }

    private static List<int[]> pathTo(List<Node> nodes, Node goal) {
        List<int[]> out = new ArrayList<>();
        Node n = goal;
        while (n.parent() >= 0) { out.add(new int[]{n.move() >> 5, n.move() & 31}); n = nodes.get(n.parent()); }
        Collections.reverse(out);
        return out;
    }
}
