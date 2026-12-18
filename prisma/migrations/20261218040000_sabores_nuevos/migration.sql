-- Sabores nuevos (18 dic 2026, Javier): paleta de leche suma Naranja y Pistacho
-- (póster de 10 sabores, junto con Algodón); Tú y Yo surtido suma Pasas al ron y vino,
-- Algodón chicle y Valentín. Solo agrega lo que falta; no borra sabores que ya estén.
UPDATE "Producto" SET "saboresTienda" = CONCAT_WS(', ', NULLIF("saboresTienda", ''), 'Naranja')
  WHERE "sku" = 'HEL-paleta-de-leche' AND COALESCE("saboresTienda", '') NOT ILIKE '%naranja%';
UPDATE "Producto" SET "saboresTienda" = CONCAT_WS(', ', NULLIF("saboresTienda", ''), 'Pistacho')
  WHERE "sku" = 'HEL-paleta-de-leche' AND COALESCE("saboresTienda", '') NOT ILIKE '%pistacho%';
UPDATE "Producto" SET "saboresTienda" = CONCAT_WS(', ', NULLIF("saboresTienda", ''), 'Algodón')
  WHERE "sku" = 'HEL-paleta-de-leche' AND COALESCE("saboresTienda", '') NOT ILIKE '%algod%';
UPDATE "Producto" SET "saboresTienda" = CONCAT_WS(', ', NULLIF("saboresTienda", ''), 'Pasas al ron y vino')
  WHERE "sku" = 'HEL-tu-y-yo-surtido' AND COALESCE("saboresTienda", '') NOT ILIKE '%pasas%';
UPDATE "Producto" SET "saboresTienda" = CONCAT_WS(', ', NULLIF("saboresTienda", ''), 'Algodón chicle')
  WHERE "sku" = 'HEL-tu-y-yo-surtido' AND COALESCE("saboresTienda", '') NOT ILIKE '%algod%';
UPDATE "Producto" SET "saboresTienda" = CONCAT_WS(', ', NULLIF("saboresTienda", ''), 'Valentín')
  WHERE "sku" = 'HEL-tu-y-yo-surtido' AND COALESCE("saboresTienda", '') NOT ILIKE '%valent%';
