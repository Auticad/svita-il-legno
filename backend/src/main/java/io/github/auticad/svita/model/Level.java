package io.github.auticad.svita.model;

import java.util.List;

/**
 * Livello. {@code over} elenca coppie [sopra, sotto] che rovesciano l'ordine di base (indice piu' alto = sopra):
 * e' cio' che permette l'intreccio vero (A sopra B, B sopra C, C sopra A).
 */
public record Level(int id, String name, int tier, int kmin, int ref,
                    List<ShapeDef> shapes, List<ScrewDef> screws, List<Pt> free,
                    List<int[]> over, List<int[]> sol) {
    public List<int[]> overOrEmpty() { return over == null ? List.of() : over; }
}
