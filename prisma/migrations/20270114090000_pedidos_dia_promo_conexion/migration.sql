-- Pedidos: enlace para que el cliente elija el día, recordatorio del día antes, promo armada en el local
-- y la clave para leer los pedidos abiertos. Solo agrega: no cambia ni borra nada de lo que hay.
ALTER TABLE "Pedido" ADD COLUMN "eligeToken" TEXT;
ALTER TABLE "Pedido" ADD COLUMN "recordadoDia" TIMESTAMP(3);
ALTER TABLE "Pedido" ADD COLUMN "promoArmadaEn" TIMESTAMP(3);
ALTER TABLE "Pedido" ADD COLUMN "promoArmadaPor" TEXT;
CREATE UNIQUE INDEX "Pedido_eligeToken_key" ON "Pedido"("eligeToken");

CREATE TABLE "ConexionPedidos" (
    "id" TEXT NOT NULL DEFAULT 'unico',
    "huella" TEXT NOT NULL,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadaPor" TEXT,
    "leidaEn" TIMESTAMP(3),
    CONSTRAINT "ConexionPedidos_pkey" PRIMARY KEY ("id")
);
