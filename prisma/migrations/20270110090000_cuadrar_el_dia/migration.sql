-- Cuadrar el día en la Caja: lo apuntado al vuelo y los pagos marcados para corregir.
-- Solo AGREGA dos tablas. Idempotente. No toca ventas, pagos ni stock.
CREATE TABLE IF NOT EXISTS "ApunteCaja" (
  "id" TEXT NOT NULL,
  "tipo" TEXT NOT NULL,
  "productoId" TEXT,
  "texto" TEXT,
  "hora" TIMESTAMP(3) NOT NULL,
  "estado" TEXT NOT NULL DEFAULT 'pendiente',
  "ventaId" TEXT,
  "noEs" TEXT NOT NULL DEFAULT '',
  "usuarioId" TEXT,
  "nombre" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resueltoEn" TIMESTAMP(3),
  CONSTRAINT "ApunteCaja_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "ApunteCaja_estado_hora_idx" ON "ApunteCaja"("estado", "hora");
CREATE INDEX IF NOT EXISTS "ApunteCaja_ventaId_idx" ON "ApunteCaja"("ventaId");
CREATE TABLE IF NOT EXISTS "CambioPago" (
  "id" TEXT NOT NULL,
  "ventaId" TEXT NOT NULL,
  "medio" TEXT NOT NULL,
  "usuarioId" TEXT,
  "nombre" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CambioPago_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CambioPago_ventaId_key" ON "CambioPago"("ventaId");
