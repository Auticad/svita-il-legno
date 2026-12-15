package io.github.auticad.svita.web;

import io.github.auticad.svita.engine.LevelData;
import io.github.auticad.svita.engine.State;
import io.github.auticad.svita.model.Level;
import io.github.auticad.svita.service.GameService;
import io.github.auticad.svita.service.LevelCatalog;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class LevelController {
    private final LevelCatalog catalog;
    private final GameService game;

    public LevelController(LevelCatalog catalog, GameService game) {
        this.catalog = catalog;
        this.game = game;
    }

    @GetMapping("/health")
    public Dto.HealthResponse health() { return new Dto.HealthResponse("ok", catalog.all().size()); }

    @GetMapping("/levels")
    public List<Dto.LevelSummary> levels() {
        return catalog.all().stream().map(l -> new Dto.LevelSummary(l.id(), l.name(), l.tier(), l.shapes().size(),
                l.screws().size(), l.sol() == null ? 0 : l.sol().size(), l.kmin())).toList();
    }

    @GetMapping("/levels/{id}")
    public Level level(@PathVariable int id) {
        return catalog.find(id).orElseThrow(() -> notFound(id));
    }

    @PostMapping("/levels/{id}/validate")
    public Dto.ValidateResponse validate(@PathVariable int id, @RequestBody Dto.ValidateRequest req) {
        return game.validate(data(id), req.moves() == null ? List.of() : req.moves());
    }

    @PostMapping("/levels/{id}/legal")
    public Dto.LegalResponse legal(@PathVariable int id, @RequestBody Dto.StateRequest st) {
        return game.legal(data(id), new State(st.left(), st.occ()));
    }

    @PostMapping("/levels/{id}/hint")
    public int[] hint(@PathVariable int id, @RequestBody Dto.StateRequest st) {
        int[] m = game.hint(data(id), new State(st.left(), st.occ()));
        if (m == null) throw new ResponseStatusException(HttpStatus.CONFLICT, "nessuna via d'uscita da questo stato");
        return m;
    }

    @PostMapping("/levels/{id}/route")
    public Dto.RouteResponse route(@PathVariable int id, @RequestBody Dto.StateRequest st) {
        return game.route(data(id), new State(st.left(), st.occ()));
    }

    private LevelData data(int id) { return catalog.prepared(id).orElseThrow(() -> notFound(id)); }

    private static ResponseStatusException notFound(int id) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "livello " + id + " inesistente");
    }
}
