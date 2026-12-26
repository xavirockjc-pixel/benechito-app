-- Descuentos del local: un motivo y cuánto se rebaja, creados desde la Caja. Y por qué se rebajó cada venta.
-- Solo AGREGA. Idempotente. Sin montos: los escribe quien atiende.
CREATE TABLE IF NOT EXISTS "DescuentoLocal" (
  "id" TEXT NOT NULL,
  "motivo" TEXT NOT NULL,
  "monto" INTEGER NOT NULL,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DescuentoLocal_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "Venta" ADD COLUMN IF NOT EXISTS "motivoDescuento" TEXT;
