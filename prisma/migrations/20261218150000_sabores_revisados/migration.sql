-- Revisión diaria de sabores: cuándo y quién la hizo.
ALTER TABLE "Empresa" ADD COLUMN IF NOT EXISTS "saboresRevisadosEn" TIMESTAMP(3);
ALTER TABLE "Empresa" ADD COLUMN IF NOT EXISTS "saboresRevisadosPor" TEXT;
