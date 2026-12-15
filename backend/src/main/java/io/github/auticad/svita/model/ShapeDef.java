package io.github.auticad.svita.model;

/** Pezzo: poligono, colore e decorazioni (la lista deco e' passata al frontend senza essere interpretata). */
public record ShapeDef(String name, String color, double[][] pts, Object deco) { }
