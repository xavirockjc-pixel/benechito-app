-- Javier, 16 dic 2026 22:26: paleta de leche desde 500 und a $180 c/u (antes $190).
-- Solo las listas de la tienda (sala, web, negocio, sin zona). Idempotente.
UPDATE "PrecioProducto" pp SET "precio" = 180
FROM "Producto" p, "ListaPrecio" l
WHERE pp."productoId" = p."id" AND pp."listaId" = l."id"
  AND p."sku" = 'HEL-paleta-de-leche' AND pp."cantidadMinima" = 500
  AND l."activo" = true AND l."canal" IN ('sala', 'web', 'negocio') AND l."zona" IS NULL;
