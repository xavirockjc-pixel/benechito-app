-- Tienda: se vende solo por pack de fábrica y con la escala de precios nueva.
--   Tú y Yo (tradicional y surtido): bolsa de 50 a $300 c/u ($15.000) y baja $10
--     en 100, 200, 300, 500 y 1000 und. Ya no se vende de a 10 o 25.
--   Paleta de leche: la misma escala, desde la bolsa de 50.
--   Paleta de agua: bolsa de 50 a $160 c/u; $150 desde 100, $140 desde 300, $130 desde 1000.
--   Postre 500 ml: pack de 16 a $1.400 c/u ($22.400); desde 100 a $1.100 y desde 200 a $1.050.
-- Solo toca las listas de la tienda (sala, web, negocio, sin zona). Idempotente.

CREATE TEMP TABLE _prod (grupo TEXT, id TEXT);
INSERT INTO _prod
  SELECT 'tuyyo', "id" FROM "Producto" WHERE "sku" IN ('HEL-tu-y-yo', 'HEL-tu-y-yo-surtido');
INSERT INTO _prod
  SELECT 'leche', "id" FROM "Producto" WHERE "sku" = 'HEL-paleta-de-leche';
INSERT INTO _prod
  SELECT 'agua', "id" FROM "Producto" WHERE "sku" = 'HEL-paleta-de-agua';
INSERT INTO _prod
  SELECT 'postre', "id" FROM "Producto"
  WHERE lower(btrim("nombre")) = 'postre 500 ml' OR "sku" = 'HEL-postre-500-ml';

-- Reglas de venta: de a pack.
UPDATE "Producto" SET "minTienda" = 50, "pasoTienda" = 50, "minReparto" = 50
WHERE "id" IN (SELECT "id" FROM _prod WHERE grupo IN ('tuyyo', 'leche', 'agua'));
UPDATE "Producto" SET "minTienda" = 16, "pasoTienda" = 16, "minReparto" = 16,
  "descripcion" = 'Postre helado cremoso · 500 ml. Pack de fábrica de 16 und.'
WHERE "id" IN (SELECT "id" FROM _prod WHERE grupo = 'postre');

CREATE TEMP TABLE _escala (grupo TEXT, cm INT, precio INT);
INSERT INTO _escala VALUES
  ('tuyyo', 50, 300), ('tuyyo', 100, 290), ('tuyyo', 200, 280), ('tuyyo', 300, 270), ('tuyyo', 500, 260), ('tuyyo', 1000, 250),
  ('leche', 50, 220), ('leche', 100, 210), ('leche', 200, 200), ('leche', 300, 190), ('leche', 500, 180), ('leche', 1000, 170),
  -- Paleta de agua: bolsa de 50 a $8.000; sobre 100 $7.500, sobre 300 $7.000, sobre 1000 $6.500 la bolsa.
  ('agua', 50, 160), ('agua', 100, 150), ('agua', 300, 140), ('agua', 1000, 130),
  ('postre', 16, 1400), ('postre', 100, 1100), ('postre', 200, 1050);

CREATE TEMP TABLE _listas_tienda AS
  SELECT DISTINCT ON ("canal") "id", "canal"
  FROM "ListaPrecio"
  WHERE "activo" = true AND "canal" IN ('sala', 'web', 'negocio') AND "zona" IS NULL
  ORDER BY "canal", "createdAt" ASC;

-- Borra los tramos viejos (por unidad, de a 10, 25, 128, etc.) de estos productos.
DELETE FROM "PrecioProducto" pp
USING _listas_tienda l, _prod p
WHERE pp."listaId" = l."id" AND pp."productoId" = p."id"
  AND NOT EXISTS (SELECT 1 FROM _escala e WHERE e.grupo = p.grupo AND e.cm = pp."cantidadMinima");

INSERT INTO "PrecioProducto" ("id", "productoId", "listaId", "precio", "cantidadMinima")
SELECT 'ptf_' || p."id" || '_' || l."id" || '_' || e.cm::text, p."id", l."id", e.precio, e.cm
FROM _prod p JOIN _escala e ON e.grupo = p.grupo CROSS JOIN _listas_tienda l
ON CONFLICT ("productoId", "listaId", "cantidadMinima") DO UPDATE SET "precio" = EXCLUDED."precio";

DROP TABLE _listas_tienda;
DROP TABLE _escala;
DROP TABLE _prod;
