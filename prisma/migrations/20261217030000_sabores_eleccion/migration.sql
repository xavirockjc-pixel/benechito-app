-- Sabores en la tienda (17 dic 2026): el cliente elige solo sabores disponibles
-- (bodega o el local marcan los agotados), "al azar" a precio normal y, si elige,
-- un recargo en pesos que define Javier (parte en 0, no cambia ningún precio).
-- Promos y box: qué productos traen y cuántos sabores se eligen de cada uno.
-- Paleta premium toma sus sabores del producto HEL-paleta-premium (si no tiene, queda al azar).

ALTER TABLE "Producto" ADD COLUMN IF NOT EXISTS "recargoSabor" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Producto" ADD COLUMN IF NOT EXISTS "componentesPromo" TEXT;

UPDATE "Producto" SET "componentesPromo" = '[{"sku": "HEL-postre-500-ml", "nombre": "Postre 500 ml", "und": 6, "sabores": 6}]' WHERE "id" = 'prod_promo_postres';
UPDATE "Producto" SET "componentesPromo" = '[{"sku": "HEL-tu-y-yo-surtido", "nombre": "Tú y Yo", "und": 15, "sabores": 2}, {"sku": "HEL-paleta-de-leche", "nombre": "Paleta de leche", "und": 20, "sabores": 2}]' WHERE "id" = 'prod_promo_tyy_leche';
UPDATE "Producto" SET "componentesPromo" = '[{"sku": "HEL-tu-y-yo-surtido", "nombre": "Tú y Yo", "und": 8, "sabores": 2}, {"sku": "HEL-paleta-de-leche", "nombre": "Paleta de leche", "und": 8, "sabores": 2}, {"sku": "HEL-paleta-de-agua", "nombre": "Paleta de agua", "und": 8, "sabores": 2}, {"sku": "HEL-postre-500-ml", "nombre": "Postre 500 ml", "und": 2, "sabores": 2}]' WHERE "id" = 'prod_promo_surtida';
UPDATE "Producto" SET "componentesPromo" = '[{"sku": "HEL-paleta-de-agua", "nombre": "Paleta de agua", "und": 20, "sabores": 2}, {"sku": "HEL-paleta-de-leche", "nombre": "Paleta de leche", "und": 15, "sabores": 2}, {"sku": "HEL-tu-y-yo-surtido", "nombre": "Tú y Yo", "und": 10, "sabores": 2}]' WHERE "id" = 'prod_promo_paletas';
UPDATE "Producto" SET "componentesPromo" = '[{"sku": "HEL-paleta-premium", "nombre": "Paleta premium", "und": 3, "sabores": 2}, {"sku": "HEL-postre-500-ml", "nombre": "Postre 500 ml", "und": 2, "sabores": 2}, {"sku": "HEL-paleta-de-leche", "nombre": "Paleta de leche", "und": 12, "sabores": 2}]' WHERE "id" = 'prod_promo_premium_postres';
UPDATE "Producto" SET "componentesPromo" = '[{"sku": "HEL-paleta-premium", "nombre": "Paleta premium", "und": 8, "sabores": 2}]' WHERE "id" = 'prod_promo_premium';
UPDATE "Producto" SET "componentesPromo" = '[{"sku": "HEL-tu-y-yo-surtido", "nombre": "Tú y Yo", "und": 30, "sabores": 2}]' WHERE "id" = 'prod_promo_tyy';
UPDATE "Producto" SET "componentesPromo" = '[{"sku": "HEL-tu-y-yo-surtido", "nombre": "Tú y Yo", "und": 20, "sabores": 2}, {"sku": "HEL-paleta-de-leche", "nombre": "Paleta de leche", "und": 20, "sabores": 2}, {"sku": "HEL-paleta-de-agua", "nombre": "Paleta de agua", "und": 10, "sabores": 2}]' WHERE "id" = 'prod_box_clasica';
UPDATE "Producto" SET "componentesPromo" = '[{"sku": "HEL-postre-500-ml", "nombre": "Postre 500 ml", "und": 4, "sabores": 2}, {"sku": "HEL-tu-y-yo-surtido", "nombre": "Tú y Yo", "und": 10, "sabores": 2}, {"sku": "HEL-paleta-de-leche", "nombre": "Paleta de leche", "und": 10, "sabores": 2}]' WHERE "id" = 'prod_box_postre_paleta';
UPDATE "Producto" SET "componentesPromo" = '[{"sku": "HEL-tu-y-yo-surtido", "nombre": "Tú y Yo", "und": 20, "sabores": 2}, {"sku": "HEL-paleta-de-leche", "nombre": "Paleta de leche", "und": 20, "sabores": 2}, {"sku": "HEL-paleta-de-agua", "nombre": "Paleta de agua", "und": 20, "sabores": 2}, {"sku": "HEL-postre-500-ml", "nombre": "Postre 500 ml", "und": 2, "sabores": 2}]' WHERE "id" = 'prod_box_fiesta';

-- Sabores de Javier (16 dic 2026) para la tienda, solo donde el producto aún no tiene
-- su lista propia (hoy la tienda muestra un solo sabor en todos). Bodega o el local
-- marcan después los agotados. "Al azar" queda disponible (precio normal).
UPDATE "Producto" SET "saboresTienda" = 'Vainilla chocolate'
  WHERE "sku" = 'HEL-tu-y-yo' AND COALESCE("saboresTienda", '') = '';
UPDATE "Producto" SET "saboresTienda" = 'Menta chocolate, Plátano chocolate, Frutilla vainilla, Pistacho maní, Coco manjar, Mora crema, Chirimoya naranja, Naranja chocolate'
  WHERE "sku" = 'HEL-tu-y-yo-surtido' AND COALESCE("saboresTienda", '') = '';
UPDATE "Producto" SET "saboresTienda" = 'Plátano, Manjar, Mora, Menta, Chocolate, Vainilla, Frutilla, Algodón, Chicle'
  WHERE "sku" = 'HEL-paleta-de-leche' AND COALESCE("saboresTienda", '') = '';
UPDATE "Producto" SET "saboresTienda" = 'Piña, Frutilla, Limón, Manzana, Naranja'
  WHERE "sku" = 'HEL-paleta-de-agua' AND COALESCE("saboresTienda", '') = '';
UPDATE "Producto" SET "saboresTienda" = 'Vainilla Oreo, Chocolate Kiss, Chocolate brownie, Manjar chocolate, Manjar nueces, Arroz con leche, Cheesecake frambuesa, Frutos rojos del bosque, Frutos negros del bosque, Crema mora, Pistacho maní, Yogur y frutos secos, Banana split, Menta chocolate, Lúcuma manjar, Piña colada, Coco chips, Turrón de maní, Bombón blanco, Capuchino o café mocha, Valentín (chocolate con frambuesa)'
  WHERE ("sku" = 'HEL-postre-500-ml' OR "id" = 'prod_ruta_balde5') AND COALESCE("saboresTienda", '') = '';
UPDATE "Producto" SET "permiteMixto" = true
  WHERE "sku" IN ('HEL-tu-y-yo-surtido', 'HEL-paleta-de-leche', 'HEL-paleta-de-agua', 'HEL-postre-500-ml');
