package io.github.auticad.svita.web;

import java.util.List;

/** Contratto JSON dell'API. Le mosse sono coppie [da, a] di indici di foro. */
public final class Dto {
    private Dto() { }

    public record LevelSummary(int id, String name, int tier, int pieces, int screws, int moves, int kmin) { }

    public record MoveRequest(int left, int occ, int from, int to) { }

    public record StateRequest(int left, int occ) { }

    public record ValidateRequest(List<int[]> moves) { }

    public record ValidateResponse(boolean valid, boolean won, int appliedMoves, int failedAt, String reason) { }

    public record LegalResponse(int[] sources, int free, int covered) { }

    public record SolveResponse(String status, List<int[]> path, int expanded) { }

    public record StateDto(int left, int occ) { }

    public record RouteResponse(String status, List<int[]> path, List<StateDto> states) { }

    public record HealthResponse(String status, int levels) { }
}
