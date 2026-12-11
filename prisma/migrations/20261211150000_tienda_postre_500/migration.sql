-- Tienda: vuelve a publicar el Postre 500 ml con sus reglas y precios nuevos.
-- La migración anterior (tienda_packs_fabrica) buscaba el postre por su código
-- HEL-postre-500-ml, pero en producción el "Postre 500 ml" tiene otro código, así
-- que quedó despublicado. Aquí se busca por nombre. Idempotente.

CREATE TEMP TABLE _postre AS
  SELECT "id" FROM "Producto"
  WHERE lower(btrim("nombre")) = 'postre 500 ml'
     OR "sku" = 'HEL-postre-500-ml';

-- Postre 500 ml: por mayor desde 10 und. Reparto a negocios desde el pack de 16.
UPDATE "Producto" SET
  "publicarTienda" = true, "activo" = true,
  "minTienda" = 10, "pasoTienda" = 1, "minReparto" = 16,
  "descripcion" = 'Postre helado cremoso · 500 ml. Por mayor desde 10 und; pack de fábrica de 16 und.'
WHERE "id" IN (SELECT "id" FROM _postre);

CREATE TEMP TABLE _listas_tienda AS
  SELECT DISTINCT ON ("canal") "id", "canal"
  FROM "ListaPrecio"
  WHERE "activo" = true AND "canal" IN ('sala', 'web', 'negocio') AND "zona" IS NULL
  ORDER BY "canal", "createdAt" ASC;

-- Escala del postre: +$100 en cada tramo.
CREATE TEMP TABLE _escala (cm INT, precio INT);
INSERT INTO _escala VALUES (1, 1700), (10, 1500), (16, 1400), (100, 1200), (128, 1200), (200, 1150), (500, 1100);

DELETE FROM "PrecioProducto" pp
USING _listas_tienda l
WHERE pp."listaId" = l."id"
  AND pp."productoId" IN (SELECT "id" FROM _postre)
  AND pp."cantidadMinima" NOT IN (SELECT cm FROM _escala);

INSERT INTO "PrecioProducto" ("id", "productoId", "listaId", "precio", "cantidadMinima")
SELECT 'ptf_' || p."id" || '_' || l."id" || '_' || e.cm::text, p."id", l."id", e.precio, e.cm
FROM _postre p CROSS JOIN _listas_tienda l CROSS JOIN _escala e
ON CONFLICT ("productoId", "listaId", "cantidadMinima") DO UPDATE SET "precio" = EXCLUDED."precio";

DROP TABLE _escala;
DROP TABLE _listas_tienda;
DROP TABLE _postre;
