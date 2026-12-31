-- Tú y Yo de agua: precio nuevo (Javier, 31 dic): la bolsa de 50 a 11.000 pesos, igual que la paleta de leche.
--   Página (sala, web y negocio) por unidad: 220 desde 50, 210 desde 100, 200 desde 200, 180 desde 500, 170 desde 1.000.
--   Bajo 50 no cambia (300, 270 desde 10, 250 desde 25), ni el pago a producción (22).
--   App vendedor (todas las rutas): bolsa de 50 a 11.000; si la paleta de leche tiene más tramos en una ruta,
--   el de agua baja lo mismo desde ahí y ninguno queda más caro que el anterior.
-- Solo cambia los precios de estos dos productos (prod_tu_y_yo_agua y prod_ruta_tuyyo_agua). Se puede correr dos veces.

-- 1) Página: los tramos desde 50 en las listas sin zona de sala, web y negocio.
UPDATE "PrecioProducto" pp
SET "precio" = n.precio
FROM "ListaPrecio" l,
     (VALUES (50, 220), (100, 210), (200, 200), (500, 180), (1000, 170)) AS n(cm, precio)
WHERE pp."productoId" = 'prod_tu_y_yo_agua'
  AND l."id" = pp."listaId" AND l."canal" IN ('sala', 'web', 'negocio') AND l."zona" IS NULL
  AND pp."cantidadMinima" = n.cm;

-- 2) App vendedor: cada ruta, desde los precios de la paleta de leche de esa ruta.
UPDATE "PrecioProducto" pp
SET "precio" = LEAST(t.tope, le."precio" + (t.tope - b.p0))
FROM "PrecioProducto" le
JOIN (
  SELECT DISTINCT ON ("listaId") "listaId", "precio" AS p0
  FROM "PrecioProducto" WHERE "productoId" = 'prod_ruta_pal_leche'
  ORDER BY "listaId", "cantidadMinima"
) b ON b."listaId" = le."listaId"
CROSS JOIN LATERAL (SELECT CASE WHEN b.p0 >= 1000 THEN 11000 ELSE 220 END AS tope) t
WHERE pp."productoId" = 'prod_ruta_tuyyo_agua'
  AND le."productoId" = 'prod_ruta_pal_leche'
  AND le."listaId" = pp."listaId" AND le."cantidadMinima" = pp."cantidadMinima";
