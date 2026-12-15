package io.github.auticad.svita.engine;

import java.util.List;

/** Esito: solved | dead (dimostrato senza uscita) | cap (limite di nodi raggiunto, sconosciuto). */
public record SolveResult(String status, List<int[]> path, int expanded) { }
