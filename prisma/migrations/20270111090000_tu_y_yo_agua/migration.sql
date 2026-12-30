-- Tú y Yo de agua, sabor limón manzana (Javier, 29 dic 2026). Producto nuevo para la tienda y
-- para la app vendedor. Un solo alta para todas las aplicaciones: la tienda, la Caja del local,
-- Producción y Bodega leen este mismo producto (no hay que crearlo en otra parte).
--
-- PRECIOS (Javier, 29 dic 18:35: "A 190 el mínimo y a 300 el unitario"): $20 sobre la paleta de
-- leche, y la unidad en el local a $300. Para cambiarlos, basta cambiar las filas de _escala_tya.
--   Caja del local: $300 la unidad, $270 desde 10, $250 desde 25.
--   Página (sala, web y negocio), bolsa de 50: $240 desde 50, $230 desde 100, $220 desde 200,
--     $200 desde 500 y $190 desde 1.000.
--   App vendedor (por zona de ruta): lo mismo que "Paletas de leche surtidas" en cada zona,
--     más $20 por unidad (o $1.000 si ese precio es por bolsa de 50).
-- Pago a producción por unidad: $22, el valor que Javier dio el 14 dic para el Tú y Yo de agua
-- (migración 20261214200000). Se cambia en Producción > Pagos.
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

INSERT INTO "PrecioProducto" ("id", "productoId", "listaId", "precio", "cantidadMinima", "descuento")
SELECT 'prta_' || pp."listaId" || '_' || pp."cantidadMinima"::text, 'prod_ruta_tuyyo_agua', pp."listaId",
  pp."precio" + CASE WHEN pp."precio" >= 1000 THEN 1000 ELSE 20 END, pp."cantidadMinima", pp."descuento"
FROM "PrecioProducto" pp
WHERE pp."productoId" = 'prod_ruta_pal_leche'
  AND EXISTS (SELECT 1 FROM "Producto" WHERE "id" = 'prod_ruta_tuyyo_agua')
ON CONFLICT ("productoId", "listaId", "cantidadMinima") DO NOTHING;
