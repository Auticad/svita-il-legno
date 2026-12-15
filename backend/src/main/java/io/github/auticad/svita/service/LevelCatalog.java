package io.github.auticad.svita.service;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.auticad.svita.engine.LevelData;
import io.github.auticad.svita.model.Level;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Optional;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/** Catalogo dei livelli, letto una volta sola da classpath:levels/levels.json (nessun database). */
@Component
public class LevelCatalog {
    private final List<Level> levels;
    private final List<LevelData> prepared;

    public LevelCatalog() throws IOException {
        ObjectMapper om = new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
        try (InputStream in = new ClassPathResource("levels/levels.json").getInputStream()) {
            levels = List.of(om.readValue(in, Level[].class));
        }
        prepared = levels.stream().map(LevelData::new).toList();
    }

    public List<Level> all() { return levels; }

    public Optional<Level> find(int id) { return levels.stream().filter(l -> l.id() == id).findFirst(); }

    public Optional<LevelData> prepared(int id) {
        for (int i = 0; i < levels.size(); i++) if (levels.get(i).id() == id) return Optional.of(prepared.get(i));
        return Optional.empty();
    }
}
