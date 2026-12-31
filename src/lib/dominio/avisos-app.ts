/*
 * Avisos de cambios para el equipo. Salen solos arriba de su app hasta que cada usuario toca OK.
 *
 * Para avisar otro cambio: agregar uno a la lista, con un id nuevo. Para usarlo en otra app, poner
 * <AvisoCambios app="caja" /> en su layout. Textos cortos: un título y hasta tres puntos.
 */

export type AppConAviso = "bodega" | "produccion" | "caja" | "vendedor";
export type AvisoApp = {
  /** No se repite ni se cambia: con él se sabe quién ya lo vio. */
  id: string;
  app: AppConAviso;
  /** Día en que empieza a salir (AAAA-MM-DD). Deja de salir solo a los 60 días. */
  desde: string;
  /** Código de un producto: el aviso espera hasta que ese producto esté en venta. */
  cuandoHaya?: string;
  titulo: string;
  puntos: { titulo: string; texto: string }[];
};

export const AVISOS: AvisoApp[] = [
  {
    id: "bodega-2026-12-ordenar", app: "bodega", desde: "2026-12-26", titulo: "Bodega cambió",
    puntos: [
      { titulo: "Primero", texto: "entra a Control y toca Hacer inventario." },
      { titulo: "Llegó", texto: "cuenta las bolsas que manda Producción." },
      { titulo: "Por sabor", texto: "deja aparte las de cada sabor. El resto queda surtido." },
    ],
  },
  {
    id: "produccion-2026-12-total", app: "produccion", desde: "2026-12-26", titulo: "Ahora es más corto anotar",
    puntos: [
      { titulo: "Tú y Yo y paletas", texto: "anota el total: bolsas de 50 y sueltos." },
      { titulo: "Sabores", texto: "marca cuáles hiciste, sin decir cuántos de cada uno." },
      { titulo: "El pago", texto: "se calcula igual que antes." },
    ],
  },
  {
    id: "produccion-2026-12-tuyyo-agua", app: "produccion", desde: "2026-12-29", cuandoHaya: "HEL-tu-y-yo-agua", titulo: "Llegó el Tú y Yo de agua",
    puntos: [
      { titulo: "Tú y Yo de agua", texto: "tiene su propio botón, en verde. No lo anotes en Tú y Yo." },
      { titulo: "Cómo se anota", texto: "bolsas de 50 y sueltos. Es solo limón manzana." },
      { titulo: "Paletas de agua", texto: "siguen igual: entra a Paletas y toca De agua." },
    ],
  },
  {
    id: "bodega-2026-12-tuyyo-agua", app: "bodega", desde: "2026-12-29", cuandoHaya: "HEL-tu-y-yo-agua", titulo: "Llegó el Tú y Yo de agua",
    puntos: [
      { titulo: "Llegó", texto: "aparece solo cuando Producción lo anota. Cuenta las bolsas." },
      { titulo: "Un solo sabor", texto: "no hay que ordenarlo. Queda listo en Tú y Yo de agua." },
      { titulo: "Paletas de agua", texto: "siguen igual, y se ordenan en Por sabor." },
    ],
  },
  {
    id: "caja-2026-12-faltantes-promos", app: "caja", desde: "2026-12-26", titulo: "Cambios en la Caja",
    puntos: [
      { titulo: "Agregar lo que faltó", texto: "si no alcanzaste a anotar una venta, está abajo, en Vendido hoy." },
      { titulo: "Promos", texto: "las del local se crean y se apagan ahí." },
    ],
  },
  {
    id: "caja-2026-12-un-toque", app: "caja", desde: "2026-12-28", titulo: "Ahora se cobra con un toque",
    puntos: [
      { titulo: "Toca cómo paga", texto: "y la venta queda guardada. Ya no hay que confirmar." },
      { titulo: "Aviso verde", texto: "sale con el monto. Si no sale, no se guardó." },
    ],
  },
  {
    id: "caja-2026-12-varios", app: "caja", desde: "2026-12-29", titulo: "Varios productos en una venta",
    puntos: [
      { titulo: "Dicta seguido", texto: "un producto, una pausa y el que sigue. Al final toca Listo." },
      { titulo: "Busca otro", texto: "lo que ya elegiste queda, y abajo se va sumando." },
      { titulo: "Cobrar", texto: "cuando esté todo, y tocas cómo paga." },
    ],
  },
  {
    id: "caja-2026-12-un-tuyyo", app: "caja", desde: "2026-12-29", titulo: "Ahora hay un solo Tú y Yo",
    puntos: [
      { titulo: "Surtido o tradicional", texto: "es el mismo botón y el mismo precio." },
      { titulo: "Toca el producto", texto: "se abren 1, 10, 25, 50 y más. Al lado sumas los que falten." },
      { titulo: "Marca todo lo que llevan", texto: "el precio baja solo: 60 salen al precio de 50." },
    ],
  },
  {
    id: "caja-2026-12-tuyyo-agua", app: "caja", desde: "2026-12-29", cuandoHaya: "HEL-tu-y-yo-agua", titulo: "Llegó el Tú y Yo de agua",
    puntos: [
      { titulo: "Es aparte", texto: "es de limón manzana y tiene su propio precio." },
      { titulo: "Al dictar", texto: "di tú y yo de agua. Solo tú y yo es el de siempre." },
    ],
  },
  {
    id: "caja-2026-12-cuadrar-simple", app: "caja", desde: "2026-12-30", titulo: "Cuadrar ahora es más simple",
    puntos: [
      { titulo: "Mucha gente", texto: "tacha lo que vendes. Después tocas cómo pagaron y queda en las ventas." },
      { titulo: "Cuadrar", texto: "escribe cuánta plata hay y te dice qué puede faltar." },
    ],
  },
  {
    id: "caja-2026-12-pedidos-dia", app: "caja", desde: "2026-12-31", titulo: "Pedidos muestra todo junto",
    puntos: [
      { titulo: "Solo retiros", texto: "los de reparto los ve el vendedor." },
      { titulo: "En cada pedido", texto: "cuándo llegó, si hay stock, su teléfono y qué día viene." },
      { titulo: "Elegir día", texto: "lo pones tú o lo elige el cliente, y le llega el aviso." },
    ],
  },
  {
    id: "vendedor-2026-12-pedidos-reparto", app: "vendedor", desde: "2026-12-31", titulo: "Pedidos online cambió",
    puntos: [
      { titulo: "Cada pedido", texto: "dice cuándo llegó, si hay stock, su teléfono y su mapa." },
      { titulo: "Confirmar y elegir día", texto: "lo pones tú o lo elige el cliente, y le llega el aviso." },
      { titulo: "Suena en todas las pantallas", texto: "cuando entra uno nuevo, con la app abierta." },
    ],
  },
];

export const APPS_AVISO: Record<AppConAviso, { nombre: string; roles: string[] }> = {
  bodega: { nombre: "Bodega", roles: ["bodega"] },
  produccion: { nombre: "Producción", roles: ["produccion"] },
  caja: { nombre: "Caja", roles: ["caja"] },
  vendedor: { nombre: "Vendedor", roles: ["vendedor", "chofer"] },
};

const DIAS = 60;
/** Los de una app que están saliendo, del más antiguo al más nuevo. */
export function avisosVigentes(app: AppConAviso, hoy: Date = new Date()): AvisoApp[] {
  return AVISOS.filter((a) => {
    const dias = (hoy.getTime() - new Date(`${a.desde}T00:00:00-03:00`).getTime()) / 86_400_000;
    return a.app === app && dias >= 0 && dias < DIAS;
  }).sort((a, b) => a.desde.localeCompare(b.desde));
}
