# Pedidos de WhatsApp con "lo agendo"

Cuando Javier responde a un cliente en el WhatsApp de Benechito con una frase que dice
**"lo agendo"** (por ejemplo "Listo, lo agendo para el jueves"), el pedido queda anotado solo
en la app (Pedidos online, como pendiente de reparto). No se le responde nada al cliente.

## Cómo funciona
1. Evolution (instancia `benechito`) manda cada mensaje al webhook de n8n `whatsapp-agenda`
   (evento MESSAGES_UPSERT; incluye los mensajes que Javier envía desde su teléfono, `fromMe`).
2. El flujo **"Benechito · Pedidos de WhatsApp con "lo agendo""** guarda en su memoria los últimos
   15 mensajes de cada chat (7 días, sin guardar ejecuciones). Cuando Javier escribe la palabra
   clave, manda ese chat a la app: `POST https://benechito.com/api/reparto/whatsapp`.
3. La app (`src/app/api/reparto/whatsapp/route.ts` + `src/lib/dominio/reparto-whatsapp.ts`) saca
   sector/ruta, cantidades (1 bolsa = 50), fecha ("hoy", "mañana", "el jueves", "24/12"; si no hay,
   el próximo día fijo de esa ruta) y ubicación, cruza el número con los clientes de la app
   (Negocio y ClienteParticular) y crea un `PedidoReparto` pendiente. Si el mismo número ya tiene
   uno de las últimas 24 h, lo actualiza (no duplica).
4. El flujo guarda una copia en Supabase `panal` → tabla `benechito_pedidos_whatsapp`
   (para planificar rutas). El flujo **"Copiar estado de pedidos WhatsApp (cada noche)"** actualiza
   esa copia a las 23:00 con el estado de la app (entregado, en ruta, cancelado, fecha).

## Para dejarlo andando (una vez)
1. EasyPanel → servicio **web** → Entorno: agregar `REPARTO_TOKEN` (clave larga al azar) e Implementar.
2. n8n → importar `workflow-whatsapp-lo-agendo.json` y `workflow-sync-pedidos-whatsapp.json`.
   - En los nodos HTTP a la app, reemplazar `REEMPLAZAR_REPARTO_TOKEN` por la misma clave
     (o mejor, una credencial "Header Auth" con nombre `x-token`).
   - En los nodos de Supabase, elegir la credencial Supabase del proyecto **panal** que ya existe.
   - Activar ambos flujos.
3. Evolution → instancia `benechito` → Webhook: URL de producción del webhook `whatsapp-agenda`,
   evento `MESSAGES_UPSERT`. **Ojo:** Evolution tiene un solo webhook por instancia. Si hoy apunta a
   otro flujo ACTIVO (por ej. `whatsapp-entrante`), no cambiar la URL: agregar este flujo como rama
   de ese otro, o reenviar el evento.
4. Probar: escribir desde otro teléfono al WhatsApp de Benechito "quiero 50 tú y yo para Coronel",
   responder "lo agendo" y ver que aparece en Pedidos online.

Para cambiar la palabra clave: constante `PALABRA` en el nodo "Memoria del chat y palabra clave".
