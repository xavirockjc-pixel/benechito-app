-- Tú y Yo de agua, sabor limón manzana (Javier, 29 dic 2026). Producto nuevo para la tienda y
-- para la app vendedor. Un solo alta para todas las aplicaciones: la tienda, la Caja del local,
-- Producción y Bodega leen este mismo producto (no hay que crearlo en otra parte).
--
-- PRECIOS (Javier, 29 dic 18:35: "A 190 el mínimo y a 300 el unitario"): $20 sobre la paleta de
-- leche, y la unidad en el local a $300. Para cambiarlos, basta cambiar las filas de _escala_tya.
--   Caja del local: $300 la unidad, $270 desde 10, $250 desde 25.
--   Página (sala, web y negocio), bolsa de 50: $240 desde 50, $230 desde 100, $220 desde 200,
--     $200 desde 500 y $190 desde 1.000.
--   App vendedor (por zona de ruta): bolsa de 50 a $12.000 en todas las zonas (Javier, 29 dic);
--     los tramos que tenga la paleta de leche en la zona bajan igual desde ahí.
-- Pago a producción por unidad: $22 (Javier, confirmado el 29 dic). Se cambia en Producción > Pagos.
--
-- Solo agrega: si el producto o un precio ya existen, no se tocan. Idempotente.

-- 1) Producto de la tienda (y de la Caja, Producción y Bodega).
INSERT INTO "Producto" (
  "id", "linea", "nombre", "formato", "sku", "categoria", "tipo", "seccion", "activo",
  "publicarTienda", "descripcion", "saboresTienda", "permiteMixto",
  "minTienda", "pasoTienda", "minReparto", "unidadesPack", "fotoUrl", "precioTrato"
)
SELECT 'prod_tu_y_yo_agua', 'helado', 'Tú y Yo de Agua', 'unidad (pack 50)', 'HEL-tu-y-yo-agua', 'Helados', 'propio', 'propio', true,
  true, 'Helado de agua para compartir, sabor limón y manzana. Pack de fábrica de 50 und.', 'Limón manzana', false,
  50, 50, 50, 50, '/productos/tu-y-yo-agua.jpg', 22
WHERE NOT EXISTS (SELECT 1 FROM "Producto" WHERE "sku" = 'HEL-tu-y-yo-agua');

CREATE TEMP TABLE _escala_tya (canal TEXT, cm INT, precio INT);
INSERT INTO _escala_tya VALUES
  ('caja', 1, 300), ('caja', 10, 270), ('caja', 25, 250),
  ('sala', 50, 240), ('sala', 100, 230), ('sala', 200, 220), ('sala', 500, 200), ('sala', 1000, 190),
  ('web', 50, 240), ('web', 100, 230), ('web', 200, 220), ('web', 500, 200), ('web', 1000, 190),
  ('negocio', 50, 240), ('negocio', 100, 230), ('negocio', 200, 220), ('negocio', 500, 200), ('negocio', 1000, 190);

-- Una lista por canal (la más antigua activa, sin zona), igual que las migraciones de precios anteriores.
CREATE TEMP TABLE _listas_tya AS
  SELECT DISTINCT ON ("canal") "id", "canal"
  FROM "ListaPrecio"
  WHERE "activo" = true AND "canal" IN ('caja', 'sala', 'web', 'negocio') AND "zona" IS NULL
  ORDER BY "canal", "createdAt" ASC;

INSERT INTO "PrecioProducto" ("id", "productoId", "listaId", "precio", "cantidadMinima")
SELECT 'ptya_' || l."id" || '_' || e.cm::text, p."id", l."id", e.precio, e.cm
FROM (SELECT "id" FROM "Producto" WHERE "sku" = 'HEL-tu-y-yo-agua') p
CROSS JOIN _escala_tya e
JOIN _listas_tya l ON l."canal" = e.canal
ON CONFLICT ("productoId", "listaId", "cantidadMinima") DO NOTHING;

DROP TABLE _listas_tya;
DROP TABLE _escala_tya;

-- 2) App vendedor: vende por bolsa con precio por zona de ruta (productos de sección "ruta").
INSERT INTO "Producto" ("id", "linea", "nombre", "formato", "tipo", "seccion", "activo", "soloLocal", "publicarTienda", "unidadesPack", "precioTrato")
VALUES ('prod_ruta_tuyyo_agua', 'helado', 'Tú y Yo de agua', 'Bolsa 50', 'propio', 'ruta', true, false, false, 50, 22)
ON CONFLICT ("id") DO NOTHING;

-- Precio (Javier, 29 dic): la bolsa de 50 a 12.000 pesos en todas las zonas, igual que en la tienda
-- (240 por unidad). Si en una zona la paleta de leche tiene más tramos, el de agua baja lo mismo que ella
-- desde ese primer precio, y ningún tramo queda más caro que el anterior. Si la lista guarda el precio por
-- unidad (menos de 1.000), el primero es 240.
INSERT INTO "PrecioProducto" ("id", "productoId", "listaId", "precio", "cantidadMinima", "descuento")
SELECT 'prta_' || pp."listaId" || '_' || pp."cantidadMinima"::text, 'prod_ruta_tuyyo_agua', pp."listaId",
  LEAST(t.tope, pp."precio" + (t.tope - b.p0)), pp."cantidadMinima", pp."descuento"
FROM "PrecioProducto" pp
JOIN (
  SELECT DISTINCT ON ("listaId") "listaId", "precio" AS p0
  FROM "PrecioProducto" WHERE "productoId" = 'prod_ruta_pal_leche'
  ORDER BY "listaId", "cantidadMinima"
) b ON b."listaId" = pp."listaId"
CROSS JOIN LATERAL (SELECT CASE WHEN b.p0 >= 1000 THEN 12000 ELSE 240 END AS tope) t
WHERE pp."productoId" = 'prod_ruta_pal_leche'
  AND EXISTS (SELECT 1 FROM "Producto" WHERE "id" = 'prod_ruta_tuyyo_agua')
ON CONFLICT ("productoId", "listaId", "cantidadMinima") DO NOTHING;
