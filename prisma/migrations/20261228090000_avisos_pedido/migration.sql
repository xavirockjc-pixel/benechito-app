-- A qué números llega el aviso de un pedido nuevo de la página, y si salió.
CREATE TABLE "AjusteAvisos" (
    "id" TEXT NOT NULL DEFAULT 'unico',
    "local" TEXT NOT NULL DEFAULT '',
    "vendedor" TEXT NOT NULL DEFAULT '',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AjusteAvisos_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Pedido" ADD COLUMN "avisoEstado" TEXT,
ADD COLUMN "avisoDetalle" TEXT,
ADD COLUMN "avisoEn" TIMESTAMP(3);
