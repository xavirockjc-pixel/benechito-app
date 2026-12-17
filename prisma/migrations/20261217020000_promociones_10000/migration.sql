-- Promociones de Javier (16 dic 2026): todas a $10.000 (pesos chilenos), con menos
-- unidades que las promos antiguas de Facebook. Incluyen $500 de comisión para quien
-- prepara el pedido (la tienda lo anota en el pedido). Se ven en la tienda solo en el
-- perfil "Promociones" (lista canal web, sin zona). Idempotente.

INSERT INTO "Producto" ("id", "linea", "nombre", "formato", "tipo", "seccion", "activo", "soloLocal",
  "publicarTienda", "minTienda", "pasoTienda", "descripcion")
VALUES
  ('prod_promo_postres', 'promo', 'Promo Postres Coronel', 'Promo 6 und', 'propio', 'promo', true, false, true, 1, 1,
   '6 postres de 500 ml. Sabores surtidos según disponibilidad.'),
  ('prod_promo_tyy_leche', 'promo', 'Promo Tú y Yo + Paletas de leche', 'Promo 35 und', 'propio', 'promo', true, false, true, 1, 1,
   '15 Tú y Yo + 20 paletas de leche. Sabores surtidos según disponibilidad.'),
  ('prod_promo_surtida', 'promo', 'Promo Surtida', 'Promo 26 und', 'propio', 'promo', true, false, true, 1, 1,
   '8 Tú y Yo + 8 paletas de leche + 8 paletas de agua + 2 postres de 500 ml. Sabores surtidos según disponibilidad.'),
  ('prod_promo_paletas', 'promo', 'Promo Paletas', 'Promo 45 und', 'propio', 'promo', true, false, true, 1, 1,
   '20 paletas de agua + 15 paletas de leche + 10 Tú y Yo. Sabores surtidos según disponibilidad.'),
  ('prod_promo_premium_postres', 'promo', 'Promo Premium + Postres', 'Promo 17 und', 'propio', 'promo', true, false, true, 1, 1,
   '3 paletas premium + 2 postres de 500 ml + 12 paletas de leche. Sabores surtidos según disponibilidad.'),
  ('prod_promo_premium', 'promo', 'Promo 8 Paletas Premium', 'Promo 8 und', 'propio', 'promo', true, false, true, 1, 1,
   '8 paletas premium. Sabores surtidos según disponibilidad.'),
  ('prod_promo_tyy', 'promo', 'Promo 30 Tú y Yo', 'Promo 30 und', 'propio', 'promo', true, false, true, 1, 1,
   '30 Tú y Yo. Sabores surtidos según disponibilidad.')
ON CONFLICT ("id") DO UPDATE SET
  "nombre" = EXCLUDED."nombre", "formato" = EXCLUDED."formato", "descripcion" = EXCLUDED."descripcion",
  "seccion" = 'promo', "activo" = true, "publicarTienda" = true, "minTienda" = 1, "pasoTienda" = 1;

-- Precio $10.000 por promo, solo en la lista de Promociones (canal web, sin zona).
INSERT INTO "PrecioProducto" ("id", "productoId", "listaId", "precio", "cantidadMinima")
SELECT 'ppromo_' || p.id || '_' || l."id", p.id, l."id", 10000, 1
FROM (VALUES ('prod_promo_postres'), ('prod_promo_tyy_leche'), ('prod_promo_surtida'), ('prod_promo_paletas'),
             ('prod_promo_premium_postres'), ('prod_promo_premium'), ('prod_promo_tyy')) AS p(id)
CROSS JOIN (
  SELECT "id" FROM "ListaPrecio"
  WHERE "activo" = true AND "canal" = 'web' AND "zona" IS NULL
  ORDER BY "createdAt" ASC LIMIT 1
) l
ON CONFLICT ("productoId", "listaId", "cantidadMinima") DO UPDATE SET "precio" = EXCLUDED."precio";
