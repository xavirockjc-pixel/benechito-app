-- Facturas (Javier, 26 dic 2026): se piden en la venta, el dueño las hace a mano y las sube, y la app
-- las manda al cliente y saca la cuenta del mes. Solo agrega: nada de lo que hay cambia. Idempotente.

ALTER TABLE "DocumentoVenta"
  ADD COLUMN IF NOT EXISTS "correoEnvio" TEXT,
  ADD COLUMN IF NOT EXISTS "telefonoEnvio" TEXT,
  ADD COLUMN IF NOT EXISTS "pedidaPor" TEXT,
  ADD COLUMN IF NOT EXISTS "rutCalza" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "avisoEstado" TEXT,
  ADD COLUMN IF NOT EXISTS "avisoDetalle" TEXT,
  ADD COLUMN IF NOT EXISTS "avisoEn" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "envioEstado" TEXT,
  ADD COLUMN IF NOT EXISTS "envioDetalle" TEXT,
  ADD COLUMN IF NOT EXISTS "envioEn" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "FacturaArchivo" (
  "id" TEXT NOT NULL,
  "documentoId" TEXT NOT NULL,
  "nombre" TEXT NOT NULL,
  "tipo" TEXT NOT NULL,
  "datos" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FacturaArchivo_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FacturaArchivo_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "DocumentoVenta"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "FacturaArchivo_documentoId_key" ON "FacturaArchivo"("documentoId");

CREATE TABLE IF NOT EXISTS "BoletasMes" (
  "mes" TEXT NOT NULL,
  "total" INTEGER NOT NULL,
  "cantidad" INTEGER,
  "anotadoPor" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BoletasMes_pkey" PRIMARY KEY ("mes")
);
