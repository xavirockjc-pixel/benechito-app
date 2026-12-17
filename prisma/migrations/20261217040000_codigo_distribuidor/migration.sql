-- Código de distribuidor por negocio (lo entrega el dueño; con él la tienda muestra
-- los precios de distribución). Null = sin acceso.
ALTER TABLE "Negocio" ADD COLUMN IF NOT EXISTS "codigoDistribuidor" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Negocio_codigoDistribuidor_key" ON "Negocio"("codigoDistribuidor");
