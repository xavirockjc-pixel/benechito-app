import { contarPedidosPendientes } from "../actions";
import { ALARMA_POS } from "./alarma";

const PANTALLAS = [
  { id: "vender", href: "/caja/pos", texto: "🛒 Vender" },
  { id: "pedidos", href: "/caja/pos/pedidos", texto: "📋 Pedidos" },
  { id: "ventas", href: "/caja/pos/ventas", texto: "🧾 Ventas del día" },
  { id: "pedidosya", href: "/caja/pos/pedidosya", texto: "🛵 PedidosYa" },
  { id: "nuevo", href: "/caja/pos/nuevo", texto: "➕ Producto" },
  { id: "vecina", href: "/caja/pos/vecina", texto: "🏧 Caja Vecina" },
] as const;

/**
 * Menú entre las pantallas del POS, con cuántos pedidos hay por preparar, y la alarma
 * de pedidos nuevos. `enPantalla` = pedidos que esta pantalla ya está mostrando.
 */
export default async function NavPOS({ activa, enPantalla }: { activa: (typeof PANTALLAS)[number]["id"]; enPantalla?: string[] }) {
  const n = await contarPedidosPendientes();
  return (
    <>
      <nav className="posx-nav">
        {PANTALLAS.map((p) => (
          <a key={p.id} href={p.href} className={p.id === activa ? "posx-nav-on" : undefined}>
            {p.texto}{p.id === "pedidos" && <b id="posx-nav-n" className="posx-nav-n" style={{ display: n > 0 ? "inline-block" : "none" }}>{n}</b>}
          </a>
        ))}
      </nav>
      {/* La llena el script: React no la toca. */}
      <div id="posx-alarma" className="posx-alarma" data-pedidos={activa === "pedidos" ? "1" : "0"} data-ids={enPantalla?.join(",")} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "" }} />
      <script dangerouslySetInnerHTML={{ __html: ALARMA_POS }} />
    </>
  );
}
