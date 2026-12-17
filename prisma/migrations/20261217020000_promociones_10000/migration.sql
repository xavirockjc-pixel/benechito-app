-- Promociones y box surtidas de Javier (16 dic 2026), montos en pesos chilenos.
-- Promos a $10.000 con menos unidades que las antiguas de Facebook; box a $12.500,
-- $11.500 y $17.000. Todas incluyen $500 de comisión para quien prepara el pedido
-- (la tienda lo anota en el pedido). Se ven en la tienda solo en el perfil
-- "Promociones" (lista canal web, sin zona). Solo con retiro en local. Nombres y fotos iguales a las imágenes
-- de promociones. Idempotente.

-- "Pronto": se ve en la tienda pero no se puede pedir. Se prende y apaga desde
-- Bodega > Sabores tienda. Las box y las promos con paletas de leche o agua parten
-- en "Pronto" porque hoy no hay ese producto; no se pisa al volver a correr.
ALTER TABLE "Producto" ADD COLUMN IF NOT EXISTS "tiendaPronto" BOOLEAN NOT NULL DEFAULT false;

CREATE TEMP TABLE _promo (id TEXT, nombre TEXT, formato TEXT, foto TEXT, precio INT, descripcion TEXT);
INSERT INTO _promo VALUES
  ('prod_promo_postres', 'Promo Postres Coronel', 'Promo 6 und', '/productos/promos/postres-coronel.jpg', 10000,
   '6 postres de 500 ml. Sabores a elección según disponibilidad.'),
  ('prod_promo_tyy_leche', 'Promo 1', 'Promo 35 und', '/productos/promos/tyy-leche.jpg', 10000,
   '15 Tú y Yo + 20 paletas de leche. Sabores a elección según disponibilidad.'),
  ('prod_promo_surtida', 'Promo 2', 'Promo 26 und', '/productos/promos/surtida.jpg', 10000,
   '8 Tú y Yo + 8 paletas de leche + 8 paletas de agua + 2 postres de 500 ml. Sabores a elección según disponibilidad.'),
  ('prod_promo_paletas', 'Promo 3', 'Promo 45 und', '/productos/promos/paletas.jpg', 10000,
   '20 paletas de agua + 15 paletas de leche + 10 Tú y Yo. Sabores a elección según disponibilidad.'),
  ('prod_promo_premium_postres', 'Promo 4', 'Promo 17 und', '/productos/promos/premium-postres.jpg', 10000,
   '3 paletas premium + 2 postres de 500 ml + 12 paletas de leche. Sabores a elección según disponibilidad.'),
  ('prod_promo_premium', 'Promo 6', 'Promo 8 und', '/productos/promos/premium.jpg', 10000,
   '8 paletas premium. Sabores a elección según disponibilidad.'),
  ('prod_promo_tyy', 'Promo 7', 'Promo 30 und', '/productos/promos/tyy.jpg', 10000,
   '30 Tú y Yo. Sabores a elección según disponibilidad.'),
  ('prod_box_clasica', 'Box Clásica', 'Box surtida 50 und', '/productos/promos/box-clasica.jpg', 12500,
   '20 Tú y Yo + 20 paletas de leche + 10 paletas de agua. 2 sabores por producto, mitad y mitad, entre los disponibles del día: elígelos al pedir o déjalos al azar.'),
  ('prod_box_postre_paleta', 'Box Postre y Paleta', 'Box surtida 24 und', '/productos/promos/box-postre-y-paleta.jpg', 11500,
   '4 postres de 500 ml + 10 Tú y Yo + 10 paletas de leche. 2 sabores por producto, mitad y mitad, entre los disponibles del día: elígelos al pedir o déjalos al azar.'),
  ('prod_box_fiesta', 'Box Fiesta', 'Box surtida 62 und', '/productos/promos/box-fiesta.jpg', 17000,
   '20 Tú y Yo + 20 paletas de leche + 20 paletas de agua + 2 postres de 500 ml. 2 sabores por producto, mitad y mitad, entre los disponibles del día: elígelos al pedir o déjalos al azar.');

INSERT INTO "Producto" ("id", "linea", "nombre", "formato", "tipo", "seccion", "activo", "soloLocal",
  "publicarTienda", "minTienda", "pasoTienda", "descripcion", "fotoUrl", "tiendaPronto")
SELECT id, 'promo', nombre, formato, 'propio', 'promo', true, false, true, 1, 1, descripcion || ' Con retiro en local.', foto,
  id IN ('prod_box_clasica', 'prod_box_postre_paleta', 'prod_box_fiesta',
         'prod_promo_tyy_leche', 'prod_promo_surtida', 'prod_promo_paletas', 'prod_promo_premium_postres')
FROM _promo
ON CONFLICT ("id") DO UPDATE SET
  "nombre" = EXCLUDED."nombre", "formato" = EXCLUDED."formato", "descripcion" = EXCLUDED."descripcion",
  "fotoUrl" = EXCLUDED."fotoUrl", "seccion" = 'promo', "activo" = true, "publicarTienda" = true,
  "minTienda" = 1, "pasoTienda" = 1;

-- Precio de cada promo o box, solo en la lista de Promociones (canal web, sin zona).
INSERT INTO "PrecioProducto" ("id", "productoId", "listaId", "precio", "cantidadMinima")
SELECT 'ppromo_' || p.id || '_' || l."id", p.id, l."id", p.precio, 1
FROM _promo p
CROSS JOIN (
  SELECT "id" FROM "ListaPrecio"
  WHERE "activo" = true AND "canal" = 'web' AND "zona" IS NULL
  ORDER BY "createdAt" ASC LIMIT 1
) l
ON CONFLICT ("productoId", "listaId", "cantidadMinima") DO UPDATE SET "precio" = EXCLUDED."precio";

DROP TABLE _promo;
