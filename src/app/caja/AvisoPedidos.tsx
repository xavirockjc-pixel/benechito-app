"use client";

import { useEffect, useState } from "react";
import Pildora from "./Pildora";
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
    <Pildora href="/caja/pedidos">
      Pedidos{e.n > 0 && <span className={`ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-extrabold ${e.nuevo ? "bg-amber-400 text-amber-950" : "bg-red-600 text-white"}`}>{e.n}</span>}
    </Pildora>
  );
}
