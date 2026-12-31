import Link from "next/link";

const PESTANAS = [
  { id: "pagina", href: "/admin/pedidos-online", texto: "🛍️ Pedidos" },
  { id: "calendario", href: "/admin/pedidos-online/calendario", texto: "🗓️ Calendario" },
  { id: "pedidosya", href: "/admin/pedidos-online/pedidosya", texto: "🛵 PedidosYa" },
  { id: "fondo", href: "/admin/pedidos-online/fondo", texto: "📣 Fondo" },
  { id: "avisos", href: "/admin/pedidos-online/avisos", texto: "🔔 Avisos" },
  { id: "cuenta", href: "/admin/pedidos-online/cuenta", texto: "💳 Cuenta" },
] as const;

/** Pedidos online: los de la página propia, lo vendido en PedidosYa y el fondo que dejan. */
export default function Pestanas({ activa }: { activa: (typeof PESTANAS)[number]["id"] }) {
  return (
    <nav className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200 p-1 sm:flex">
      {PESTANAS.map((p) => (
        <Link key={p.id} href={p.href} aria-current={p.id === activa ? "page" : undefined}
          className={`flex-auto whitespace-nowrap rounded-lg px-1 py-2 text-center text-[13px] font-extrabold sm:text-sm ${p.id === activa ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>
          {p.texto}
        </Link>
      ))}
    </nav>
  );
}
