"use client";

import { useTransition } from "react";
import { SECCIONES_PRODUCTO } from "@/lib/dominio/secciones-local";
import { cambiarSeccionCaja } from "../actions";

/** En qué sección de Vender aparece el producto. Se guarda al elegir. */
export default function ElegirSeccion({ id, actual }: { id: string; actual: string }) {
  const [guardando, empezar] = useTransition();
  return (
    <select aria-label="Sección" value={actual} disabled={guardando} onChange={(e) => { const s = e.target.value; empezar(() => cambiarSeccionCaja(id, s)); }} className="l-in !min-h-[44px] !w-40">
      {SECCIONES_PRODUCTO.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
    </select>
  );
}
