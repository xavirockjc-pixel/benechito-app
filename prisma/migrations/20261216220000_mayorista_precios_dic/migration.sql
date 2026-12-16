-- Precios por mayor que dio Javier el 16 dic 2026 (mismos del catálogo mayorista de WhatsApp).
--   Tú y Yo (tradicional y surtido): bolsa de 50 a $300 c/u ($15.000) y baja $10 en 100, 200,
--     300 y 500 und; desde 1.000 und queda a $230. No hay más descuento sobre 1.000.
--   Paleta de leche: $220 desde 50 (bolsa $11.000), $210 desde 100, $200 desde 200,
--     $190 desde 500 y $160 desde 1.000.
--   Paleta de agua: $160 desde 50 (bolsa $8.000), $150 desde 100, $140 desde 200,
--     $130 desde 500 y $120 desde 1.000.
--   Postre 500 ml: $1.400 desde 10 und; pack de 16 a $1.300 c/u (con retiro);
--     $1.100 desde 50, $1.050 desde 100 y $1.000 desde 200.
--   Bacha 5 litros: $16.000; $14.000 desde 5 y $12.000 desde 10.
-- Solo toca las listas de la tienda (sala, web, negocio, sin zona), igual que las
-- migraciones anteriores de la tienda. Las listas de ruta por zona no se tocan. Idempotente.

CREATE TEMP TABLE _prod (grupo TEXT, id TEXT);
INSERT INTO _prod SELECT 'tuyyo', "id" FROM "Producto" WHERE "sku" IN ('HEL-tu-y-yo', 'HEL-tu-y-yo-surtido');
INSERT INTO _prod SELECT 'leche', "id" FROM "Producto" WHERE "sku" = 'HEL-paleta-de-leche';
INSERT INTO _prod SELECT 'agua', "id" FROM "Producto" WHERE "sku" = 'HEL-paleta-de-agua';
INSERT INTO _prod SELECT 'postre', "id" FROM "Producto"
  WHERE lower(btrim("nombre")) = 'postre 500 ml' OR "sku" = 'HEL-postre-500-ml';
INSERT INTO _prod SELECT 'bacha', "id" FROM "Producto" WHERE "id" = 'prod_ruta_balde5';

-- Reglas de venta en la tienda.
-- Postre: desde 10 und, de a 1 (el pack de 16 tiene su propio precio); reparto desde 16.
UPDATE "Producto" SET "minTienda" = 10, "pasoTienda" = 1, "minReparto" = 16,
  "descripcion" = 'Postre helado cremoso · 500 ml. Por mayor desde 10 und; pack de fábrica de 16 und.'
WHERE "id" IN (SELECT "id" FROM _prod WHERE grupo = 'postre');
-- Bacha: de a una.
UPDATE "Producto" SET "minTienda" = 1, "pasoTienda" = 1,
  "nombre" = 'Bacha 5 litros', "formato" = 'Bacha 5 L', "publicarTienda" = true, "activo" = true
WHERE "id" IN (SELECT "id" FROM _prod WHERE grupo = 'bacha');

CREATE TEMP TABLE _escala (grupo TEXT, cm INT, precio INT);
INSERT INTO _escala VALUES
  ('tuyyo', 50, 300), ('tuyyo', 100, 290), ('tuyyo', 200, 280), ('tuyyo', 300, 270), ('tuyyo', 500, 260), ('tuyyo', 1000, 230),
  ('leche', 50, 220), ('leche', 100, 210), ('leche', 200, 200), ('leche', 500, 190), ('leche', 1000, 160),
  ('agua', 50, 160), ('agua', 100, 150), ('agua', 200, 140), ('agua', 500, 130), ('agua', 1000, 120),
  ('postre', 10, 1400), ('postre', 16, 1300), ('postre', 50, 1100), ('postre', 100, 1050), ('postre', 200, 1000),
  ('bacha', 1, 16000), ('bacha', 5, 14000), ('bacha', 10, 12000);

CREATE TEMP TABLE _listas_tienda AS
  SELECT DISTINCT ON ("canal") "id", "canal"
  FROM "ListaPrecio"
  WHERE "activo" = true AND "canal" IN ('sala', 'web', 'negocio') AND "zona" IS NULL
  ORDER BY "canal", "createdAt" ASC;

-- Borra los tramos que ya no están en la escala nueva (de estos productos y listas).
DELETE FROM "PrecioProducto" pp
USING _listas_tienda l, _prod p
WHERE pp."listaId" = l."id" AND pp."productoId" = p."id"
  AND NOT EXISTS (SELECT 1 FROM _escala e WHERE e.grupo = p.grupo AND e.cm = pp."cantidadMinima");

INSERT INTO "PrecioProducto" ("id", "productoId", "listaId", "precio", "cantidadMinima")
SELECT 'pmd_' || p."id" || '_' || l."id" || '_' || e.cm::text, p."id", l."id", e.precio, e.cm
FROM _prod p JOIN _escala e ON e.grupo = p.grupo CROSS JOIN _listas_tienda l
ON CONFLICT ("productoId", "listaId", "cantidadMinima") DO UPDATE SET "precio" = EXCLUDED."precio";

DROP TABLE _listas_tienda;
DROP TABLE _escala;
DROP TABLE _prod;
