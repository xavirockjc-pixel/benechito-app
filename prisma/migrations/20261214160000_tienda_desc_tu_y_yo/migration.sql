-- Tienda: el Tú y Yo ya se vende solo por pack de 50, así que la descripción deja
-- de ofrecer "desde 10 und con retiro en local". Idempotente.
UPDATE "Producto" SET
  "descripcion" = 'Helado para compartir · 125 ml. Pack de fábrica de 50 und.'
WHERE "sku" IN ('HEL-tu-y-yo', 'HEL-tu-y-yo-surtido');
