import Link from "next/link";

const PESTANAS = [
  { id: "pagina", href: "/admin/pedidos-online", texto: "🛍️ Tu página" },
  { id: "pedidosya", href: "/admin/pedidos-online/pedidosya", texto: "🛵 PedidosYa" },
  { id: "fondo", href: "/admin/pedidos-online/fondo", texto: "📣 Fondo" },
] as const;

/** Pedidos online: los de la página propia, lo vendido en PedidosYa y el fondo que dejan. */
export default function Pestanas({ activa }: { activa: (typeof PESTANAS)[number]["id"] }) {
  return (
    <nav className="flex gap-1 rounded-xl bg-slate-200 p-1">
      {PESTANAS.map((p) => (
        <Link key={p.id} href={p.href} aria-current={p.id === activa ? "page" : undefined}
          className={`flex-1 rounded-lg py-2 text-center text-sm font-extrabold ${p.id === activa ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>
          {p.texto}
        </Link>
      ))}
    </nav>
  );
}
