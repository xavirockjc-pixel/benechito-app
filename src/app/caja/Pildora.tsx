"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Pestaña de la app del local. `exact` para la raíz, así no queda marcada en las demás. */
export default function Pildora({ href, exact = false, children }: { href: string; exact?: boolean; children: React.ReactNode }) {
  const ruta = usePathname();
  const activa = exact ? ruta === href : ruta === href || ruta.startsWith(href + "/");
  const ref = useRef<HTMLAnchorElement>(null);
  // Si la pestaña queda fuera de la pantalla, el menú se corre hasta mostrarla.
  useEffect(() => {
    const el = ref.current, menu = el?.parentElement;
    if (!activa || !el || !menu) return;
    const izq = el.offsetLeft - menu.offsetLeft;
    if (izq < menu.scrollLeft || izq + el.clientWidth > menu.scrollLeft + menu.clientWidth) menu.scrollLeft = izq - (menu.clientWidth - el.clientWidth) / 2;
  }, [activa]);
  return <Link ref={ref} href={href} aria-current={activa ? "page" : undefined} className="l-pil">{children}</Link>;
}
