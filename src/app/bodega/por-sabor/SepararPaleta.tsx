"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { separar } from "../acciones";
import { n0 } from "../Piezas";

/** Una paleta anotada sin decir si es de leche o de agua: se elige una vez. */
export default function SepararPaleta({ id, nombre, cantidad }: { id: string; nombre: string; cantidad: number }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [guardando, empezar] = useTransition();
  const elegir = (f: "leche" | "agua") => empezar(async () => { const r = await separar(id, f); if (r.ok) router.refresh(); else setError(r.error); });
  return (
    <li className="flex items-center gap-2 py-3">
      <span className="min-w-0 flex-1 leading-tight"><b>{nombre}</b><br /><span className="text-sm text-slate-500">{error || `${n0(cantidad)} helados`}</span></span>
      <button type="button" disabled={guardando} onClick={() => elegir("leche")} className="l-op">Leche</button>
      <button type="button" disabled={guardando} onClick={() => elegir("agua")} className="l-op">Agua</button>
    </li>
  );
}
