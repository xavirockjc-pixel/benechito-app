import { contarPedidosPendientes } from "../actions";

const PANTALLAS = [
  { id: "vender", href: "/caja/pos", texto: "🛒 Vender" },
  { id: "pedidos", href: "/caja/pos/pedidos", texto: "📋 Pedidos" },
  { id: "ventas", href: "/caja/pos/ventas", texto: "🧾 Ventas del día" },
  { id: "pedidosya", href: "/caja/pos/pedidosya", texto: "🛵 PedidosYa" },
  { id: "nuevo", href: "/caja/pos/nuevo", texto: "➕ Producto" },
  { id: "vecina", href: "/caja/pos/vecina", texto: "🏧 Caja Vecina" },
] as const;

/** Menú entre las pantallas del POS, con cuántos pedidos hay por preparar. */
export default async function NavPOS({ activa }: { activa: (typeof PANTALLAS)[number]["id"] }) {
  const n = await contarPedidosPendientes();
  return (
    <nav className="posx-nav">
      {PANTALLAS.map((p) => (
        <a key={p.id} href={p.href} className={p.id === activa ? "posx-nav-on" : undefined}>
          {p.texto}{p.id === "pedidos" && n > 0 && <b className="posx-nav-n">{n}</b>}
        </a>
      ))}
    </nav>
  );
}
