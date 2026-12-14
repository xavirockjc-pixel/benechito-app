-- Pago por lo fabricado: valores por unidad que dio Javier (14 dic 2026).
-- Idempotente: se puede correr varias veces con el mismo resultado.
--  - Tarifas de trato (registros de producción por sabor, por tipo de helado).
--  - Precio de pago de cada helado (lista "Helados producidos").
-- Vasitos: todavía sin valor (no se tocan).

-- Nombre "normalizado" igual que en la app: minúsculas, sin tildes ni espacios.
CREATE OR REPLACE FUNCTION pg_temp.norm_nombre(t TEXT) RETURNS TEXT AS $$
  SELECT regexp_replace(translate(lower(t), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g')
$$ LANGUAGE SQL IMMUTABLE;

-- 1) Tarifas de trato por tipo ---------------------------------------------
UPDATE "TarifaTrato" SET "valorUnit" = 25, "activo" = true
  WHERE pg_temp.norm_nombre("nombre") IN ('tuyyo', 'tuyoyo', 'tuyo', 'tuyyos');
INSERT INTO "TarifaTrato" ("id", "nombre", "valorUnit", "activo")
  SELECT 'tarifa_tuyyo', 'Tú y yo', 25, true
  WHERE NOT EXISTS (SELECT 1 FROM "TarifaTrato" WHERE pg_temp.norm_nombre("nombre") IN ('tuyyo', 'tuyoyo', 'tuyo', 'tuyyos'));

UPDATE "TarifaTrato" SET "valorUnit" = 22, "activo" = true
  WHERE pg_temp.norm_nombre("nombre") IN ('paleta', 'paletas', 'paletadeleche', 'paletasdeleche');
INSERT INTO "TarifaTrato" ("id", "nombre", "valorUnit", "activo")
  SELECT 'tarifa_paleta', 'Paleta', 22, true
  WHERE NOT EXISTS (SELECT 1 FROM "TarifaTrato" WHERE pg_temp.norm_nombre("nombre") IN ('paleta', 'paletas'));

UPDATE "TarifaTrato" SET "valorUnit" = 22, "activo" = true
  WHERE pg_temp.norm_nombre("nombre") IN ('paletadeagua', 'paletasdeagua', 'paletaagua');
INSERT INTO "TarifaTrato" ("id", "nombre", "valorUnit", "activo")
  SELECT 'tarifa_paleta_agua', 'Paleta de agua', 22, true
  WHERE NOT EXISTS (SELECT 1 FROM "TarifaTrato" WHERE pg_temp.norm_nombre("nombre") IN ('paletadeagua', 'paletasdeagua', 'paletaagua'));

UPDATE "TarifaTrato" SET "valorUnit" = 80, "activo" = true
  WHERE pg_temp.norm_nombre("nombre") IN ('postre', 'postres', 'postre500', 'postres500', 'postre500ml', 'postres500ml');
INSERT INTO "TarifaTrato" ("id", "nombre", "valorUnit", "activo")
  SELECT 'tarifa_postre', 'Postre', 80, true
  WHERE NOT EXISTS (SELECT 1 FROM "TarifaTrato" WHERE pg_temp.norm_nombre("nombre") IN ('postre', 'postres', 'postre500', 'postres500', 'postre500ml', 'postres500ml'));

UPDATE "TarifaTrato" SET "valorUnit" = 55, "activo" = true
  WHERE pg_temp.norm_nombre("nombre") IN ('paletapremium', 'paletaspremium');
INSERT INTO "TarifaTrato" ("id", "nombre", "valorUnit", "activo")
  SELECT 'tarifa_paleta_premium', 'Paleta premium', 55, true
  WHERE NOT EXISTS (SELECT 1 FROM "TarifaTrato" WHERE pg_temp.norm_nombre("nombre") IN ('paletapremium', 'paletaspremium'));

UPDATE "TarifaTrato" SET "valorUnit" = 800, "activo" = true
  WHERE pg_temp.norm_nombre("nombre") LIKE ANY (ARRAY['balde5%', 'bacha5%', 'baldede5%', 'bachade5%']);

-- 2) Precio de pago de cada helado fabricado ---------------------------------
-- Tú y Yo de agua: $22. Tú y Yo (los demás): $25.
UPDATE "Producto" SET "precioTrato" = 22
  WHERE pg_temp.norm_nombre("nombre") LIKE ANY (ARRAY['tuyyo%', 'tuyoyo%']) AND pg_temp.norm_nombre("nombre") LIKE '%agua%';
UPDATE "Producto" SET "precioTrato" = 25
  WHERE pg_temp.norm_nombre("nombre") LIKE ANY (ARRAY['tuyyo%', 'tuyoyo%']) AND pg_temp.norm_nombre("nombre") NOT LIKE '%agua%';
-- Paletas de leche y de agua: $22.
UPDATE "Producto" SET "precioTrato" = 22
  WHERE pg_temp.norm_nombre("nombre") LIKE ANY (ARRAY['paleta%leche%', 'paleta%agua%', 'paletas%leche%', 'paletas%agua%']);
-- Postres de 300 ml y de 500 ml: $80.
UPDATE "Producto" SET "precioTrato" = 80
  WHERE pg_temp.norm_nombre("nombre") LIKE ANY (ARRAY['postre%300%', 'postres%300%']);
UPDATE "Producto" SET "precioTrato" = 80
  WHERE pg_temp.norm_nombre("nombre") LIKE ANY (ARRAY['postre%500%', 'postres%500%']);
-- Bacha / balde de 5 litros: $800.
UPDATE "Producto" SET "precioTrato" = 800
  WHERE pg_temp.norm_nombre("nombre") LIKE ANY (ARRAY['balde%5%', 'bacha%5%']);
-- Paleta premium: $55 (va al final para que gane si el nombre dice también leche o agua).
UPDATE "Producto" SET "precioTrato" = 55
  WHERE pg_temp.norm_nombre("nombre") LIKE ANY (ARRAY['paleta%premium%', 'paletas%premium%']);
