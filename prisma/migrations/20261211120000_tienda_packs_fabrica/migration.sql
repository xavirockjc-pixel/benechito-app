-- Tienda online: solo packs de fábrica y ventas por mayor, con precios nuevos.
-- (Pedido de Javier, 11-dic-2026.) Idempotente: se puede volver a correr.
--
-- Qué hace:
--   1) Agrega dos reglas por producto: pasoTienda (de a cuánto se suma en la tienda)
--      y minReparto (desde cuántas unidades hay reparto, solo para negocios).
--   2) Saca de la tienda todo lo que no sea: Tú y Yo (tradicional y surtido),
--      Paleta de Leche, Paleta de Agua, Postre 500 ml y la Bacha de 5 litros.
--      Solo se despublica (publicarTienda = false): nada se borra y se puede volver
--      a publicar desde Catálogo → Fotos tienda.
--   3) Deja las reglas de cada producto que queda (mínimos, pasos, reparto).
--   4) Carga los precios nuevos en las listas sala (local), web y negocio.
--      NO toca las listas de ruta (canal reparto: Coronel–Lota, Metropolitano,
--      Los Ángeles), ni sus productos de ruta, ni la lista de distribuidor.

-- 1) Columnas nuevas ---------------------------------------------------------
ALTER TABLE "Producto" ADD COLUMN IF NOT EXISTS "pasoTienda" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Producto" ADD COLUMN IF NOT EXISTS "minReparto" INTEGER NOT NULL DEFAULT 0;

-- 2) Despublicar lo que ya no va en la tienda --------------------------------
-- (trufas, granizado, paleta premium, postre 1 litro, los productos "pack"
--  repetidos creados a mano, etc.)
UPDATE "Producto" SET "publicarTienda" = false
WHERE "publicarTienda" = true
  AND "id" <> 'prod_ruta_balde5'
  AND ("sku" IS NULL OR "sku" NOT IN ('HEL-tu-y-yo', 'HEL-tu-y-yo-surtido', 'HEL-paleta-de-leche', 'HEL-paleta-de-agua', 'HEL-postre-500-ml'));

-- 3) Reglas de los productos que quedan --------------------------------------
-- Tú y Yo: desde 10 und (menos de 50 = solo retiro). Reparto a negocios desde 50.
UPDATE "Producto" SET
  "publicarTienda" = true, "activo" = true,
  "minTienda" = 10, "pasoTienda" = 1, "minReparto" = 50,
  "descripcion" = 'Helado para compartir · 125 ml. Pack de fábrica de 50 und. Desde 10 und con retiro en local; reparto a negocios desde 50 und.'
WHERE "sku" IN ('HEL-tu-y-yo', 'HEL-tu-y-yo-surtido');

-- Paletas: solo por pack de fábrica de 50 und.
UPDATE "Producto" SET
  "publicarTienda" = true, "activo" = true,
  "minTienda" = 50, "pasoTienda" = 50, "minReparto" = 50,
  "descripcion" = CASE "sku"
    WHEN 'HEL-paleta-de-leche' THEN 'Paleta cremosa de leche · 80 ml. Pack de fábrica de 50 und.'
    ELSE 'Paleta refrescante y frutal · 80 ml. Pack de fábrica de 50 und.'
  END
WHERE "sku" IN ('HEL-paleta-de-leche', 'HEL-paleta-de-agua');

-- Postre 500 ml: por mayor desde 10 und. Reparto a negocios desde el pack de 16.
UPDATE "Producto" SET
  "publicarTienda" = true, "activo" = true,
  "minTienda" = 10, "pasoTienda" = 1, "minReparto" = 16,
  "descripcion" = 'Postre helado cremoso · 500 ml. Por mayor desde 10 und; pack de fábrica de 16 und.'
WHERE "sku" = 'HEL-postre-500-ml';

-- Bacha 5 litros (ya existía como "Balde 5 litros" solo para la ruta).
UPDATE "Producto" SET
  "nombre" = 'Bacha 5 litros', "formato" = 'Bacha 5 L',
  "publicarTienda" = true, "activo" = true,
  "minTienda" = 1, "pasoTienda" = 1, "minReparto" = 0,
  "descripcion" = COALESCE(NULLIF("descripcion", ''), 'Bacha de helado artesanal de 5 litros.')
WHERE "id" = 'prod_ruta_balde5';

-- 4) Precios nuevos ------------------------------------------------------------
-- Listas: una activa por canal (la más antigua), igual que las migraciones anteriores.
CREATE TEMP TABLE _listas_tienda AS
  SELECT DISTINCT ON ("canal") "id", "canal"
  FROM "ListaPrecio"
  WHERE "activo" = true AND "canal" IN ('sala', 'web', 'negocio') AND "zona" IS NULL
  ORDER BY "canal", "createdAt" ASC;

CREATE TEMP TABLE _precios_nuevos (sku TEXT, prod_id TEXT, cm INT, precio INT);
INSERT INTO _precios_nuevos (sku, prod_id, cm, precio) VALUES
  -- Tú y Yo (los dos): und $400 · 10 $350 · 25 $320 · 50 $300 (bolsa $15.000) ·
  -- 100 $280 · 300 $270 · 500 $250 · 1000 $230
  ('HEL-tu-y-yo', NULL, 1, 400), ('HEL-tu-y-yo', NULL, 10, 350), ('HEL-tu-y-yo', NULL, 25, 320),
  ('HEL-tu-y-yo', NULL, 50, 300), ('HEL-tu-y-yo', NULL, 100, 280), ('HEL-tu-y-yo', NULL, 300, 270),
  ('HEL-tu-y-yo', NULL, 500, 250), ('HEL-tu-y-yo', NULL, 1000, 230),
  ('HEL-tu-y-yo-surtido', NULL, 1, 400), ('HEL-tu-y-yo-surtido', NULL, 10, 350), ('HEL-tu-y-yo-surtido', NULL, 25, 320),
  ('HEL-tu-y-yo-surtido', NULL, 50, 300), ('HEL-tu-y-yo-surtido', NULL, 100, 280), ('HEL-tu-y-yo-surtido', NULL, 300, 270),
  ('HEL-tu-y-yo-surtido', NULL, 500, 250), ('HEL-tu-y-yo-surtido', NULL, 1000, 230),
  -- Paleta de Leche: bolsa de 50 a $11.000 ($220 c/u) y baja $10 por tramo.
  ('HEL-paleta-de-leche', NULL, 50, 220), ('HEL-paleta-de-leche', NULL, 100, 210), ('HEL-paleta-de-leche', NULL, 300, 200),
  ('HEL-paleta-de-leche', NULL, 500, 190), ('HEL-paleta-de-leche', NULL, 1000, 180),
  -- Paleta de Agua: misma subida de $20 (bolsa de 50 de $7.500 a $8.500) y baja $10 por tramo.
  -- ⚠ A CONFIRMAR con Javier: solo dio el valor de la paleta de leche.
  ('HEL-paleta-de-agua', NULL, 50, 170), ('HEL-paleta-de-agua', NULL, 100, 160), ('HEL-paleta-de-agua', NULL, 300, 150),
  ('HEL-paleta-de-agua', NULL, 500, 140), ('HEL-paleta-de-agua', NULL, 1000, 130),
  -- Postre 500 ml: +$100 en cada tramo.
  ('HEL-postre-500-ml', NULL, 1, 1700), ('HEL-postre-500-ml', NULL, 10, 1500), ('HEL-postre-500-ml', NULL, 16, 1400),
  ('HEL-postre-500-ml', NULL, 100, 1200), ('HEL-postre-500-ml', NULL, 128, 1200), ('HEL-postre-500-ml', NULL, 200, 1150),
  ('HEL-postre-500-ml', NULL, 500, 1100),
  -- Bacha 5 litros: mismo precio que en la ruta.
  (NULL, 'prod_ruta_balde5', 1, 13000);

-- Producto de cada fila.
CREATE TEMP TABLE _precios_prod AS
  SELECT p."id" AS producto_id, n.cm, n.precio, n.sku
  FROM _precios_nuevos n
  JOIN "Producto" p ON (n.sku IS NOT NULL AND p."sku" = n.sku) OR (n.prod_id IS NOT NULL AND p."id" = n.prod_id);

-- Quita tramos viejos que ya no existen en la escala nueva.
-- Tú y Yo, postre y bacha: se reemplaza la escala completa.
-- Paletas: solo se reemplazan los tramos desde 50 und (los de 1/10/25 del local quedan igual).
DELETE FROM "PrecioProducto" pp
USING _listas_tienda l
WHERE pp."listaId" = l."id"
  AND pp."productoId" IN (SELECT DISTINCT producto_id FROM _precios_prod)
  AND NOT EXISTS (
    SELECT 1 FROM _precios_prod x WHERE x.producto_id = pp."productoId" AND x.cm = pp."cantidadMinima"
  )
  AND NOT (
    pp."productoId" IN (SELECT p."id" FROM "Producto" p WHERE p."sku" IN ('HEL-paleta-de-leche', 'HEL-paleta-de-agua'))
    AND pp."cantidadMinima" < 50
  );

-- Carga (o actualiza) los precios nuevos en cada lista.
INSERT INTO "PrecioProducto" ("id", "productoId", "listaId", "precio", "cantidadMinima")
SELECT 'ptf_' || x.producto_id || '_' || l."id" || '_' || x.cm::text, x.producto_id, l."id", x.precio, x.cm
FROM _precios_prod x
CROSS JOIN _listas_tienda l
ON CONFLICT ("productoId", "listaId", "cantidadMinima") DO UPDATE SET "precio" = EXCLUDED."precio";

DROP TABLE _precios_prod;
DROP TABLE _precios_nuevos;
DROP TABLE _listas_tienda;
