-- Red de negocios Benechito (página pública /red) y Puntos de distribución.
-- mostrarEnRed: el negocio aceptó aparecer en la Red (nunca sin su permiso).
-- puntoDistribucion: Benechito lo marca como punto donde compran los negocios que llevan poco.
ALTER TABLE "Negocio" ADD COLUMN IF NOT EXISTS "mostrarEnRed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Negocio" ADD COLUMN IF NOT EXISTS "puntoDistribucion" BOOLEAN NOT NULL DEFAULT false;
