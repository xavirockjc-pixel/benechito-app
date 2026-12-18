-- Socios que aceptan aparecer en la Red de negocios Benechito (página pública /red).
ALTER TABLE "Negocio" ADD COLUMN IF NOT EXISTS "mostrarEnRed" BOOLEAN NOT NULL DEFAULT false;
