-- WhatsApp al dueño cuando nadie toma un pedido de la página. Solo AGREGA columnas.
ALTER TABLE "AjusteAvisos" ADD COLUMN "dueno" TEXT NOT NULL DEFAULT '',
ADD COLUMN "duenoDesde" TIMESTAMP(3);

ALTER TABLE "Pedido" ADD COLUMN "demoraEstado" TEXT,
ADD COLUMN "demoraDetalle" TEXT,
ADD COLUMN "demoraEn" TIMESTAMP(3),
ADD COLUMN "demoraIntentos" INTEGER NOT NULL DEFAULT 0;
