-- Precios por cantidad de la Caja del local (Javier, 26 dic 2026).
-- La página vende por pack; en el local se vende además de a 1, 10 y 25. Esos precios van en
-- una lista propia de la Caja, para no cambiar lo que muestra la página ni el catálogo. Desde la
-- cantidad que no esté aquí sigue valiendo la lista de siempre ("sala"). Solo agrega. Idempotente.

INSERT INTO "ListaPrecio" ("id", "nombre", "canal", "activo")
SELECT 'lista_caja_local', 'Caja del local', 'caja', true
WHERE NOT EXISTS (SELECT 1 FROM "ListaPrecio" WHERE "canal" = 'caja');

CREATE TEMP TABLE _escala_caja (grupo TEXT, cm INT, precio INT);
INSERT INTO _escala_caja VALUES
  ('tuyyo', 1, 400), ('tuyyo', 10, 350), ('tuyyo', 25, 320),
  ('leche', 1, 250), ('leche', 10, 230), ('leche', 25, 220),
  ('agua', 1, 200), ('agua', 10, 180), ('agua', 25, 170),
  ('postre', 1, 1700), ('postre', 10, 1400),
  -- Un "Tuyo" creado aparte en la Caja también es Tú y Yo: lleva la escala completa, porque no tiene la de la página.
  ('tuyo', 1, 400), ('tuyo', 10, 350), ('tuyo', 25, 320), ('tuyo', 50, 300), ('tuyo', 100, 290), ('tuyo', 200, 280),
  ('tuyo', 300, 270), ('tuyo', 500, 260), ('tuyo', 1000, 230);

CREATE TEMP TABLE _prod_caja AS
SELECT "id", grupo FROM (
  SELECT "id", CASE
    WHEN propio THEN CASE WHEN n IN ('tuyo', 'tuyos', 'tu yo', 'tu y yo', 'tu y yos') THEN 'tuyo' END
    WHEN "sku" IN ('HEL-tu-y-yo', 'HEL-tu-y-yo-surtido') OR n IN ('tu y yo tradicional', 'tu y yo surtido') THEN 'tuyyo'
    WHEN "sku" = 'HEL-paleta-de-leche' OR n = 'paleta de leche' THEN 'leche'
    WHEN "sku" = 'HEL-paleta-de-agua' OR n = 'paleta de agua' THEN 'agua'
    WHEN "sku" = 'HEL-postre-500-ml' OR n = 'postre 500 ml' THEN 'postre'
  END AS grupo
  FROM (SELECT "id", "sku", translate(lower(btrim("nombre")), 'áéíóúü', 'aeiouu') AS n, "soloLocal" AS propio
        FROM "Producto" WHERE "seccion" NOT IN ('ruta', 'promo')) p
) x WHERE grupo IS NOT NULL;

INSERT INTO "PrecioProducto" ("id", "productoId", "listaId", "precio", "cantidadMinima")
SELECT 'pcj_' || p."id" || '_' || e.cm::text, p."id", l."id", e.precio, e.cm
FROM _prod_caja p JOIN _escala_caja e ON e.grupo = p.grupo
CROSS JOIN (SELECT "id" FROM "ListaPrecio" WHERE "canal" = 'caja' ORDER BY "createdAt" LIMIT 1) l
ON CONFLICT ("productoId", "listaId", "cantidadMinima") DO NOTHING;

DROP TABLE _prod_caja;
DROP TABLE _escala_caja;
