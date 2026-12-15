package io.github.auticad.svita;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.auticad.svita.engine.Engine;
import io.github.auticad.svita.engine.LevelData;
import io.github.auticad.svita.engine.State;
import io.github.auticad.svita.generator.Bar;
import io.github.auticad.svita.generator.Mulberry32;
import io.github.auticad.svita.generator.WeaveGenerator;
import io.github.auticad.svita.generator.WeaveGenerator.Eval;
import io.github.auticad.svita.generator.WeaveGenerator.Geom;
import io.github.auticad.svita.generator.WeaveGenerator.Layout;
import io.github.auticad.svita.model.Level;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** Il generatore Java deve riprodurre i valori del generatore JavaScript (levels/generator-parity.json). */
class GeneratorParityTest {
    private static final ObjectMapper OM = new ObjectMapper();

    private static JsonNode parity() throws Exception {
        try (InputStream in = new ClassPathResource("levels/generator-parity.json").getInputStream()) { return OM.readTree(in); }
    }

    private static Layout layout(JsonNode n) {
        List<Bar> bars = new ArrayList<>();
        for (JsonNode b : n.get("bars")) bars.add(new Bar(b.get("L").asDouble(), b.get("ang").asDouble(), b.get("c").get(0).asDouble(), b.get("c").get(1).asDouble(), b.get("k").asInt()));
        HashSet<String> flip = new HashSet<>();
        for (JsonNode f : n.get("flip")) flip.add(f.asText());
        return new Layout(bars, flip);
    }

    @Test
    void mulberry32IdenticoAlJavaScript() throws Exception {
        for (JsonNode r : parity().get("rng")) {
            Mulberry32 g = new Mulberry32(r.get("seed").asLong());
            for (JsonNode v : r.get("values")) assertEquals(v.asDouble(), g.next(), 0.0, "seme " + r.get("seed"));
        }
    }

    @Test
    void geometriaECicliIdentici() throws Exception {
        for (JsonNode n : parity().get("layouts")) {
            Layout l = layout(n);
            Geom g = WeaveGenerator.geom(l.bars());
            for (int i = 0; i < l.bars().size(); i++) for (int j = 0; j < l.bars().size(); j++) {
                assertEquals(n.get("ov").get(i).get(j).asDouble(), g.ov()[i][j], 0.002, n.get("file").asText() + " area " + i + "," + j);
            }
            int[] cy = WeaveGenerator.cycles(l, g);
            assertEquals(n.get("cycles").get("good").asInt(), cy[0], "cicli veri");
            assertEquals(n.get("cycles").get("bad").asInt(), cy[1], "cicli falsi");
        }
    }

    @Test
    void analisiEsattaIdenticaAlJavaScript() throws Exception {
        for (JsonNode n : parity().get("layouts")) {
            JsonNode exp = n.get("result");
            Eval e = new WeaveGenerator(6, 1, 3, 1).evalBars(layout(n));
            String tag = n.get("file").asText();
            assertNotNull(e, tag);
            assertEquals(exp.get("F").asInt(), e.freeCount(), tag + " fori liberi");
            assertEquals(exp.get("score").asDouble(), e.score(), 1e-9, tag + " punteggio");
            assertEquals(exp.get("moves").asInt(), e.analysis().moves(), tag + " mosse");
            assertEquals(exp.get("forced").asInt(), e.analysis().forced(), tag + " obbligate");
            assertEquals(exp.get("extra").asInt(), e.analysis().extra(), tag + " extra");
            assertEquals(exp.get("trap").asInt(), e.analysis().trap(), tag + " vicoli");
            assertEquals(exp.get("screws").size(), e.screws().size(), tag + " viti");
            for (int i = 0; i < e.screws().size(); i++) {
                assertEquals(exp.get("screws").get(i).get("x").asDouble(), e.screws().get(i).x(), 1e-9, tag + " x vite " + i);
                assertEquals(exp.get("screws").get(i).get("y").asDouble(), e.screws().get(i).y(), 1e-9, tag + " y vite " + i);
            }
            JsonNode path = exp.get("path");
            assertEquals(path.size(), e.analysis().path().size(), tag + " lunghezza percorso");
            for (int i = 0; i < path.size(); i++) {
                assertEquals(path.get(i).get(0).asInt(), e.analysis().path().get(i)[0], tag + " mossa " + i);
                assertEquals(path.get(i).get(1).asInt(), e.analysis().path().get(i)[1], tag + " destinazione " + i);
            }
        }
    }

    @Test
    void ricercaDeterministicaEProduceUnLivelloValido() {
        Eval a = new WeaveGenerator(6, 1, 3, 1).search(3000);
        Eval b = new WeaveGenerator(6, 1, 3, 1).search(3000);
        assertNotNull(a, "con 3000 iterazioni e seme 1 deve trovare un livello");
        assertNotNull(b);
        assertEquals(a.score(), b.score(), 0.0, "stesso seme, stesso risultato");
        assertEquals(a.analysis().path().size(), b.analysis().path().size());

        Level lv = WeaveGenerator.toLevel(a, 99, "Prova");
        assertTrue(lv.screws().size() <= 23);
        assertTrue(a.cycles() >= 1);
        LevelData ld = new LevelData(lv);
        State st = State.initial();
        for (int[] m : lv.sol()) {
            assertTrue(Engine.isLegal(ld, st, m[0], m[1]), "mossa illegale nella soluzione generata");
            st = Engine.apply(ld, st, m[0], m[1]);
        }
        assertTrue(Engine.isWin(ld, st.left()), "la soluzione generata deve vincere");
    }
}
