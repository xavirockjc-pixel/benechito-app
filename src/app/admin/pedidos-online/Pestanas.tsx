import Link from "next/link";

/** Los dos lados de Pedidos online: los de la página propia y lo vendido en PedidosYa. */
export default function Pestanas({ activa }: { activa: "pagina" | "pedidosya" }) {
  const cls = (on: boolean) => `flex-1 rounded-lg py-2 text-center text-sm font-extrabold ${on ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`;
  return (
    <nav className="flex gap-1 rounded-xl bg-slate-200 p-1">
      <Link href="/admin/pedidos-online" aria-current={activa === "pagina" ? "page" : undefined} className={cls(activa === "pagina")}>🛍️ Tu página</Link>
      <Link href="/admin/pedidos-online/pedidosya" aria-current={activa === "pedidosya" ? "page" : undefined} className={cls(activa === "pedidosya")}>🛵 PedidosYa</Link>
    </nav>
  );
}
