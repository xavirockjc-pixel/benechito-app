"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EVENTO_PEDIDOS, type EstadoPedidos } from "./AlarmaPedidos";

/** Botón Pedidos del menú, con cuántos hay por preparar. El sonido lo lleva AlarmaPedidos. */
export default function AvisoPedidos() {
  const [e, setE] = useState<EstadoPedidos>({ n: 0, nuevo: false });
  useEffect(() => {
    const alLlegar = (ev: Event) => setE((ev as CustomEvent<EstadoPedidos>).detail);
    window.addEventListener(EVENTO_PEDIDOS, alLlegar);
    return () => window.removeEventListener(EVENTO_PEDIDOS, alLlegar);
  }, []);
  return (
    <Link href="/caja/pedidos" className={`relative shrink-0 rounded-lg px-3 py-1.5 font-bold ${e.nuevo ? "bg-amber-400 text-amber-950" : "text-slate-700"}`}>
      📋 Pedidos
      {e.n > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-extrabold text-white">{e.n}</span>}
    </Link>
  );
}
