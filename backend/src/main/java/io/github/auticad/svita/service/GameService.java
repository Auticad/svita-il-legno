package io.github.auticad.svita.service;

import io.github.auticad.svita.engine.Engine;
import io.github.auticad.svita.engine.Legal;
import io.github.auticad.svita.engine.LevelData;
import io.github.auticad.svita.engine.SolveResult;
import io.github.auticad.svita.engine.Solver;
import io.github.auticad.svita.engine.State;
import io.github.auticad.svita.web.Dto;
import java.util.ArrayList;
import java.util.List;
import org.springframework.stereotype.Service;

/** Operazioni di gioco sul motore: validazione di una partita, mosse legali, suggerimento e strada completa. */
@Service
public class GameService {
    static final int SOLVER_WEIGHT = 3;
    static final int SOLVER_CAP = 200_000;

    public Dto.ValidateResponse validate(LevelData ld, List<int[]> moves) {
        State st = State.initial();
        int i = 0;
        for (int[] m : moves) {
            if (m == null || m.length != 2 || m[0] < 0 || m[1] < 0 || m[1] >= ld.holeCount || m[0] >= ld.holeCount)
                return new Dto.ValidateResponse(false, false, i, i, "mossa non valida");
            if (!Engine.isLegal(ld, st, m[0], m[1])) return new Dto.ValidateResponse(false, false, i, i, "mossa non legale");
            st = Engine.apply(ld, st, m[0], m[1]);
            i++;
        }
        return new Dto.ValidateResponse(true, Engine.isWin(ld, st.left()), i, -1, null);
    }

    public Dto.LegalResponse legal(LevelData ld, State st) {
        Legal l = Engine.legal(ld, st);
        return new Dto.LegalResponse(l.sources(), l.free(), l.covAll());
    }

    /** Percorso dallo stato dato fino alla vittoria. */
    public SolveResult solve(LevelData ld, State st) {
        return Solver.solve(ld, st, SOLVER_WEIGHT, SOLVER_CAP);
    }

    /** Prima mossa utile dallo stato dato (null se non c'e' via d'uscita). */
    public int[] hint(LevelData ld, State st) {
        SolveResult r = solve(ld, st);
        return "solved".equals(r.status()) && !r.path().isEmpty() ? r.path().get(0) : null;
    }

    /** Strada completa con gli stati intermedi, per il tasto "Strada". */
    public Dto.RouteResponse route(LevelData ld, State st) {
        SolveResult r = solve(ld, st);
        List<Dto.StateDto> states = new ArrayList<>();
        if ("solved".equals(r.status())) {
            State cur = st;
            for (int[] m : r.path()) {
                cur = Engine.apply(ld, cur, m[0], m[1]);
                states.add(new Dto.StateDto(cur.left(), cur.occ()));
            }
        }
        return new Dto.RouteResponse(r.status(), r.path(), states);
    }
}
