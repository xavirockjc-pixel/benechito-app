-- Caja del local: efectivo que se deja en el cajón al cerrar (fondo del día siguiente).
-- Idempotente: no hace nada si la columna ya existe. No cambia datos.
ALTER TABLE "SesionCaja" ADD COLUMN IF NOT EXISTS "efectivoQueda" DECIMAL(12,2);
