-- Stock del local: documentos de compra, primer conteo y traspasos desde la fábrica.
-- Solo AGREGA tablas y columnas: no cambia ni borra nada de lo que ya existe.

-- AlterTable
ALTER TABLE "Stock" ADD COLUMN     "contadoEn" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Gasto" ADD COLUMN     "documentoCompraId" TEXT;

-- AlterTable
ALTER TABLE "SalidaBodega" ADD COLUMN     "cantidadRecibida" INTEGER,
ADD COLUMN     "paraLocal" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "recibidoEn" TIMESTAMP(3),
ADD COLUMN     "recibidoPor" TEXT;

-- CreateTable
CREATE TABLE "DocumentoCompra" (
    "id" TEXT NOT NULL,
    "proveedor" TEXT NOT NULL,
    "proveedorClave" TEXT NOT NULL,
    "rut" TEXT,
    "tipo" TEXT NOT NULL,
    "numero" TEXT,
    "fecha" TIMESTAMP(3) NOT NULL,
    "total" INTEGER NOT NULL,
    "iva" INTEGER NOT NULL DEFAULT 0,
    "medio" TEXT NOT NULL,
    "pagadoEn" TIMESTAMP(3),
    "movimientoCajaId" TEXT,
    "origen" TEXT NOT NULL DEFAULT 'mano',
    "foto" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'vigente',
    "clave" TEXT,
    "usuarioId" TEXT,
    "recibidoPor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentoCompra_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentoCompraLinea" (
    "id" TEXT NOT NULL,
    "documentoId" TEXT NOT NULL,
    "texto" TEXT NOT NULL,
    "destino" TEXT NOT NULL,
    "productoId" TEXT,
    "materiaPrimaId" TEXT,
    "nombre" TEXT NOT NULL,
    "cajas" DOUBLE PRECISION NOT NULL,
    "porCaja" DOUBLE PRECISION NOT NULL,
    "unidades" DOUBLE PRECISION NOT NULL,
    "total" INTEGER NOT NULL,
    "costoUnidad" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "DocumentoCompraLinea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AliasCompra" (
    "id" TEXT NOT NULL,
    "proveedorClave" TEXT NOT NULL,
    "textoClave" TEXT NOT NULL,
    "destino" TEXT NOT NULL,
    "productoId" TEXT,
    "materiaPrimaId" TEXT,
    "porCaja" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AliasCompra_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DocumentoCompra_clave_key" ON "DocumentoCompra"("clave");

-- CreateIndex
CREATE INDEX "DocumentoCompra_fecha_idx" ON "DocumentoCompra"("fecha");

-- CreateIndex
CREATE INDEX "DocumentoCompra_proveedorClave_idx" ON "DocumentoCompra"("proveedorClave");

-- CreateIndex
CREATE INDEX "DocumentoCompraLinea_documentoId_idx" ON "DocumentoCompraLinea"("documentoId");

-- CreateIndex
CREATE INDEX "DocumentoCompraLinea_productoId_idx" ON "DocumentoCompraLinea"("productoId");

-- CreateIndex
CREATE UNIQUE INDEX "AliasCompra_proveedorClave_textoClave_key" ON "AliasCompra"("proveedorClave", "textoClave");

-- AddForeignKey
ALTER TABLE "DocumentoCompraLinea" ADD CONSTRAINT "DocumentoCompraLinea_documentoId_fkey" FOREIGN KEY ("documentoId") REFERENCES "DocumentoCompra"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoCompraLinea" ADD CONSTRAINT "DocumentoCompraLinea_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoCompraLinea" ADD CONSTRAINT "DocumentoCompraLinea_materiaPrimaId_fkey" FOREIGN KEY ("materiaPrimaId") REFERENCES "MateriaPrima"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Gasto" ADD CONSTRAINT "Gasto_documentoCompraId_fkey" FOREIGN KEY ("documentoCompraId") REFERENCES "DocumentoCompra"("id") ON DELETE SET NULL ON UPDATE CASCADE;

