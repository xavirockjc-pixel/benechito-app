-- Fondo para vender más: lo que deja cada pedido entregado y en qué se usa.
-- Solo AGREGA una tabla: no cambia ni borra nada de lo que ya existe.

-- CreateTable
CREATE TABLE "MovimientoFondo" (
    "id" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "monto" INTEGER NOT NULL,
    "concepto" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ventaId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MovimientoFondo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MovimientoFondo_ventaId_key" ON "MovimientoFondo"("ventaId");

-- CreateIndex
CREATE INDEX "MovimientoFondo_fecha_idx" ON "MovimientoFondo"("fecha");

-- AddForeignKey
ALTER TABLE "MovimientoFondo" ADD CONSTRAINT "MovimientoFondo_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
