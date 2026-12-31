"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; icon: string; exact?: boolean; /** Cuántos hay por ver: sale en un globo sobre el dibujo. */ n?: number };

/**
 * Barra inferior tipo app, reutilizable en las apps de operario (bodega,
 * producción, etc.). Reparte el ancho en partes iguales (no se aprieta en
 * celulares angostos), marca la pestaña activa y respeta el área segura del
 * iPhone. El color de acento lo pone cada app.
 */
export default function BottomNav({ items, acento = "#0f766e", desktopHidden = false }: { items: NavItem[]; acento?: string; desktopHidden?: boolean }) {
  const pathname = usePathname();
  // Coincidencia exacta para los ítems marcados; por prefijo para el resto.
  const activoHref = items.reduce<string | null>((mejor, it) => {
    const coincide = it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + "/");
    if (!coincide) return mejor;
    // Se queda con la ruta más específica (más larga) que coincide.
    if (!mejor || it.href.length > mejor.length) return it.href;
    return mejor;
  }, null);

  // Con muchos destinos (p. ej. Vendedor) la barra se desliza en horizontal;
  // con pocos, reparte el ancho en partes iguales.
  const scroll = items.length > 5;

  return (
    <nav
      className={`fixed inset-x-0 bottom-0 z-20 mx-auto flex max-w-md items-stretch border-t border-slate-200 bg-white pb-[max(0.25rem,env(safe-area-inset-bottom))] text-[11px] ${
        scroll ? "gap-0.5 overflow-x-auto px-1" : "justify-around"
      } ${desktopHidden ? "md:hidden" : ""}`}
    >
      {items.map((it) => {
        const activo = it.href === activoHref;
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={activo ? "page" : undefined}
            className={`flex flex-col items-center gap-0.5 pt-2 pb-1 font-semibold transition active:scale-95 ${
              scroll ? "w-[4.25rem] shrink-0" : "min-w-0 flex-1"
            } ${activo ? "" : "text-slate-500"}`}
            style={activo ? { color: acento } : undefined}
          >
            <span className="relative text-xl leading-none">
              <span className={activo ? "" : "opacity-70"}>{it.icon}</span>
              {it.n ? <span className="absolute -right-3 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#f28a1e] px-1 text-xs font-extrabold text-[#2b1500]">{it.n}</span> : null}
            </span>
            <span className="w-full truncate px-0.5 text-center">{it.label}</span>
            <span className="mt-0.5 h-0.5 w-7 rounded-full" style={{ background: activo ? acento : "transparent" }} />
          </Link>
        );
      })}
    </nav>
  );
}
