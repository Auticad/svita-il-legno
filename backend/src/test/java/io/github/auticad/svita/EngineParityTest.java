package io.github.auticad.svita;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.auticad.svita.engine.*;
import io.github.auticad.svita.model.Level;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** Il motore Java deve dare gli stessi risultati del motore JavaScript di riferimento (levels/parity.json). */
class EngineParityTest {
    private static final ObjectMapper OM = new ObjectMapper();

    private static JsonNode read(String path) throws Exception {
        try (InputStream in = new ClassPathResource(path).getInputStream()) { return OM.readTree(in); }
    }

    private static int[] ints(JsonNode a) {
        int[] r = new int[a.size()];
        for (int i = 0; i < r.length; i++) r[i] = a.get(i).asInt();
        return r;
    }

    @Test
    void movesLegaliIdenticheAlJavaScript() throws Exception {
        Level[] levels = OM.readValue(new ClassPathResource("levels/levels.json").getInputStream(), Level[].class);
        JsonNode parity = read("levels/parity.json");
        assertEquals(levels.length, parity.size());
        for (int k = 0; k < levels.length; k++) {
            LevelData ld = new LevelData(levels[k]);
            JsonNode steps = parity.get(k).get("steps");
            for (int i = 0; i < steps.size(); i++) {
                JsonNode s = steps.get(i);
                Legal l = Engine.legal(ld, new State(s.get("left").asInt(), s.get("occ").asInt()));
                String tag = "livello " + levels[k].id() + " passo " + i;
                assertArrayEquals(ints(s.get("sources")), l.sources(), tag + " sorgenti");
                assertEquals(s.get("free").asInt(), l.free(), tag + " fori liberi");
                assertEquals(s.get("covAll").asInt(), l.covAll(), tag + " coperti");
            }
        }
    }

    @Test
    void soluzioneIncorporataValida() throws Exception {
        Level[] levels = OM.readValue(new ClassPathResource("levels/levels.json").getInputStream(), Level[].class);
        for (Level lv : levels) {
            LevelData ld = new LevelData(lv);
            State st = State.initial();
            for (int[] m : lv.sol()) {
                assertTrue(Engine.isLegal(ld, st, m[0], m[1]), "livello " + lv.id() + " mossa illegale");
                st = Engine.apply(ld, st, m[0], m[1]);
            }
            assertTrue(Engine.isWin(ld, st.left()), "livello " + lv.id() + " non vinto");
        }
    }

    @Test
    void solverCoincideConQuelloJavaScript() throws Exception {
        Level[] levels = OM.readValue(new ClassPathResource("levels/levels.json").getInputStream(), Level[].class);
        JsonNode parity = read("levels/parity.json");
        for (int k = 0; k < levels.length; k++) {
            LevelData ld = new LevelData(levels[k]);
            JsonNode js = parity.get(k).get("solver");
            SolveResult r = Solver.solve(ld, State.initial(), 3, 200_000);
            assertEquals(js.get("status").asText(), r.status(), "livello " + levels[k].id());
            assertEquals(js.get("expanded").asInt(), r.expanded(), "nodi espansi, livello " + levels[k].id());
            List<int[]> jsPath = new ArrayList<>();
            for (JsonNode m : js.get("path")) jsPath.add(ints(m));
            assertEquals(jsPath.size(), r.path().size());
            for (int i = 0; i < jsPath.size(); i++) assertArrayEquals(jsPath.get(i), r.path().get(i));
        }
    }
}
