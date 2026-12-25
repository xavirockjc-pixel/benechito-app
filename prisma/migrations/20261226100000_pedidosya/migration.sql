-- PedidosYa: ventas hechas dentro de la plataforma, su comisión y sus pagos, y a cuánto
-- le compra el local cada producto a la fábrica. Solo AGREGA tablas: no cambia ni borra
-- nada de lo que ya existe. Las condiciones (porcentajes, fechas) se ponen en la app.

-- CreateTable
CREATE TABLE "VentaPedidosYa" (
    "id" TEXT NOT NULL,
    "ventaId" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "numero" TEXT,
    "pct" DECIMAL(5,2),
    "masIva" BOOLEAN NOT NULL DEFAULT false,
    "cobroFijo" INTEGER NOT NULL DEFAULT 0,
    "anotadoPor" TEXT,
    "pagoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VentaPedidosYa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PagoPedidosYa" (
    "id" TEXT NOT NULL,
    "desde" TIMESTAMP(3) NOT NULL,
    "hasta" TIMESTAMP(3) NOT NULL,
    "monto" INTEGER NOT NULL,
    "otrosCobros" INTEGER NOT NULL DEFAULT 0,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notas" TEXT,
    "gastoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PagoPedidosYa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AjustePedidosYa" (
    "id" TEXT NOT NULL DEFAULT 'unico',
    "inicio" TIMESTAMP(3),
    "pctInicial" DECIMAL(5,2),
    "meses" INTEGER,
    "pctDespues" DECIMAL(5,2),
    "masIva" BOOLEAN NOT NULL DEFAULT false,
    "cobroFijo" INTEGER NOT NULL DEFAULT 0,
    "fondoPedido" INTEGER NOT NULL DEFAULT 0,
    "frecuencia" TEXT NOT NULL DEFAULT 'semanal',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AjustePedidosYa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompraLocal" (
    "id" TEXT NOT NULL,
    "productoId" TEXT NOT NULL,
    "desde" INTEGER NOT NULL DEFAULT 1,
    "precio" DECIMAL(12,2) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompraLocal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VentaPedidosYa_ventaId_key" ON "VentaPedidosYa"("ventaId");

-- CreateIndex
CREATE UNIQUE INDEX "VentaPedidosYa_clave_key" ON "VentaPedidosYa"("clave");

-- CreateIndex
CREATE INDEX "VentaPedidosYa_pagoId_idx" ON "VentaPedidosYa"("pagoId");

-- CreateIndex
CREATE INDEX "VentaPedidosYa_numero_idx" ON "VentaPedidosYa"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "CompraLocal_productoId_desde_key" ON "CompraLocal"("productoId", "desde");

-- AddForeignKey
ALTER TABLE "VentaPedidosYa" ADD CONSTRAINT "VentaPedidosYa_ventaId_fkey" FOREIGN KEY ("ventaId") REFERENCES "Venta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VentaPedidosYa" ADD CONSTRAINT "VentaPedidosYa_pagoId_fkey" FOREIGN KEY ("pagoId") REFERENCES "PagoPedidosYa"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompraLocal" ADD CONSTRAINT "CompraLocal_productoId_fkey" FOREIGN KEY ("productoId") REFERENCES "Producto"("id") ON DELETE CASCADE ON UPDATE CASCADE;
