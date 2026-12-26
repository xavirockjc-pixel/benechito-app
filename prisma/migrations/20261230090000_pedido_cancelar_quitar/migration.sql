-- Cancelar o quitar un pedido sin borrarlo, y saber si el aviso al cliente salió. Solo AGREGA columnas.
ALTER TABLE "Pedido" ADD COLUMN "cierreMotivo" TEXT,
ADD COLUMN "cierrePor" TEXT,
ADD COLUMN "cierreEn" TIMESTAMP(3),
ADD COLUMN "cierreAntes" TEXT,
ADD COLUMN "clienteAviso" TEXT,
ADD COLUMN "clienteAvisoDetalle" TEXT,
ADD COLUMN "clienteAvisoEn" TIMESTAMP(3);

-- Se le preguntó algo al cliente (fuera de zona o falta un producto) y se espera su respuesta.
ALTER TABLE "Pedido" ADD COLUMN "esperaMotivo" TEXT,
ADD COLUMN "esperaEn" TIMESTAMP(3);
