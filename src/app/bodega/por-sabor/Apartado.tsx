"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BOLSA, enTexto } from "@/lib/dominio/bodega-familias";
import type { Monton, SaborBodega } from "@/lib/dominio/bodega-datos";
import { mover } from "../acciones";

/** Un sabor apartado: cuánto hay sellado y cuánto de reserva, y qué hacer con una bolsa. */
export default function Apartado({ s }: { s: SaborBodega }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState("");
  const [guardando, empezar] = useTransition();
  const pasar = (de: Monton, a: Monton) => empezar(async () => { setError(""); const r = await mover(s.id, de, a, 1); if (r.ok) router.refresh(); else setError(r.error); });
  const boton = (texto: string, de: Monton, a: Monton) => <button key={texto} type="button" disabled={guardando} onClick={() => pasar(de, a)} className="l-op text-[15px]">{texto}</button>;
  return (
    <li className="py-3">
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto((x) => !x)} className="flex w-full items-center justify-between gap-3 text-left">
        <b className="min-w-0">{s.nombre}</b>
        <span className="text-right leading-tight">
          {s.cantidad !== 0 && <b className="block">{enTexto(s.cantidad)} {s.cantidad === BOLSA ? "sellada" : "selladas"}</b>}
          {s.reserva !== 0 && <span className="block text-slate-500">{enTexto(s.reserva)} de reserva</span>}
        </span>
      </button>
      {abierto && (
        <div className="mt-3 flex flex-wrap gap-2">
          {s.reserva >= BOLSA && [boton("Sellar una bolsa", "reserva", "sellada"), boton("Surtir una de reserva", "reserva", "orden")]}
          {s.cantidad >= BOLSA && [boton("Abrir una para surtir", "sellada", "orden"), boton("Dejar una de reserva", "sellada", "reserva")]}
          {s.reserva < BOLSA && s.cantidad < BOLSA && <span className="text-slate-500">Queda menos de una bolsa.</span>}
        </div>
      )}
      {error && <p className="mt-2 font-bold text-red-700 dark:text-red-300">{error}</p>}
    </li>
  );
}
