package io.github.auticad.svita.generator;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.auticad.svita.model.Level;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Riga di comando del generatore: {@code GeneratorCli <assi> <seme> <iterazioni> <file.json> [Fmax] [cicliMin]}.
 * Scrive un livello "Maestro" (con soluzione incorporata) pronto da aggiungere a levels/levels.json.
 */
public final class GeneratorCli {
    private GeneratorCli() { }

    public static void main(String[] a) throws Exception {
        int n = a.length > 0 ? Integer.parseInt(a[0]) : 7;
        long seed = a.length > 1 ? Long.parseLong(a[1]) : 1;
        int iterations = a.length > 2 ? Integer.parseInt(a[2]) : 3000;
        Path out = Path.of(a.length > 3 ? a[3] : "livello-generato.json");
        int fmax = a.length > 4 ? Integer.parseInt(a[4]) : 3;
        int mincyc = a.length > 5 ? Integer.parseInt(a[5]) : 1;
        long t0 = System.currentTimeMillis();
        WeaveGenerator.Eval e = new WeaveGenerator(n, seed, fmax, mincyc).search(iterations);
        if (e == null) {
            System.out.println("nessun livello valido trovato: aumenta le iterazioni o cambia seme");
            System.exit(2);
        }
        Level lv = WeaveGenerator.toLevel(e, 0, "Generato");
        new ObjectMapper().writerWithDefaultPrettyPrinter().writeValue(Files.newOutputStream(out), lv);
        System.out.printf("assi=%d viti=%d fori liberi=%d cicli=%d mosse=%d obbligate=%d/%d punteggio=%.1f tempo=%d ms -> %s%n",
                n, e.screws().size(), e.freeCount(), e.cycles(), e.analysis().moves(), e.analysis().forced(),
                e.analysis().moves(), e.score(), System.currentTimeMillis() - t0, out);
    }
}
