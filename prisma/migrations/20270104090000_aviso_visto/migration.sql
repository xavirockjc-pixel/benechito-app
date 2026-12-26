-- Avisos de cambios dentro de cada app: quién tocó OK y cuándo. Solo AGREGA una tabla. Idempotente.
CREATE TABLE IF NOT EXISTS "AvisoVisto" (
    "id" TEXT NOT NULL,
    "avisoId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL DEFAULT '',
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AvisoVisto_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "AvisoVisto_avisoId_usuarioId_key" ON "AvisoVisto"("avisoId", "usuarioId");
