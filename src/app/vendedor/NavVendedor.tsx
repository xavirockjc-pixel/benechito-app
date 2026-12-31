"use client";

import { useEffect, useState } from "react";
import BottomNav, { type NavItem } from "@/app/_shared/BottomNav";
import { EVENTO_PEDIDOS, type EstadoPedidos } from "./AlarmaPedidos";

/** La barra de abajo, con cuántos pedidos de la página faltan por confirmar. El sonido lo lleva AlarmaPedidos. */
export default function NavVendedor({ items, acento }: { items: NavItem[]; acento: string }) {
  const [porConfirmar, setPorConfirmar] = useState(0);
  useEffect(() => {
    const alLlegar = (ev: Event) => setPorConfirmar((ev as CustomEvent<EstadoPedidos>).detail.porConfirmar);
    window.addEventListener(EVENTO_PEDIDOS, alLlegar);
    return () => window.removeEventListener(EVENTO_PEDIDOS, alLlegar);
  }, []);
  return <BottomNav acento={acento} items={items.map((i) => (i.href === "/vendedor/pedidos-online" ? { ...i, n: porConfirmar } : i))} />;
}
