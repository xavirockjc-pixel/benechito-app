-- Javier, 25 dic 2026: paleta de leche desde 1.000 und a $170 c/u (antes $160).
-- Solo cambia las filas de ese producto que siguen en $160 desde 1.000 und: si el
-- precio ya se editó a mano, no se toca. Ningún otro precio cambia. Idempotente.
UPDATE "PrecioProducto" pp SET "precio" = 170
FROM "Producto" p
WHERE pp."productoId" = p."id"
  AND p."sku" = 'HEL-paleta-de-leche'
  AND pp."cantidadMinima" = 1000
  AND pp."precio" = 160;
