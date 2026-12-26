-- Sector del pedido, si quedó agendado, cómo paga el cliente y su comprobante. Solo AGREGA columnas.
ALTER TABLE "Pedido" ADD COLUMN "comuna" TEXT,
ADD COLUMN "agendado" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "diaAvisado" TIMESTAMP(3),
ADD COLUMN "medioPago" TEXT,
ADD COLUMN "datosPagoEn" TIMESTAMP(3),
ADD COLUMN "comprobanteEn" TIMESTAMP(3),
ADD COLUMN "comprobantePor" TEXT,
ADD COLUMN "pagadoEn" TIMESTAMP(3),
ADD COLUMN "pagadoPor" TEXT;

-- La cuenta a la que transfieren los clientes. La escribe el dueño en la app.
CREATE TABLE "CuentaTransferencia" (
    "id" TEXT NOT NULL DEFAULT 'unico',
    "titular" TEXT NOT NULL DEFAULT '',
    "rut" TEXT NOT NULL DEFAULT '',
    "banco" TEXT NOT NULL DEFAULT '',
    "tipo" TEXT NOT NULL DEFAULT '',
    "numero" TEXT NOT NULL DEFAULT '',
    "correo" TEXT NOT NULL DEFAULT '',
    "cambiadaPor" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CuentaTransferencia_pkey" PRIMARY KEY ("id")
);
