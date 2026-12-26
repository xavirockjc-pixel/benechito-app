-- Lo que se quita de la Caja y la foto que se pone desde ahí valen solo en el local. Solo AGREGA columnas.
ALTER TABLE "Producto" ADD COLUMN "ocultoCaja" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "fotoCaja" TEXT;
