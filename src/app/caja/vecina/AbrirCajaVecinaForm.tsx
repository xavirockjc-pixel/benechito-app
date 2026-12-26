"use client";

import { useState } from "react";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { abrirCajaVecina } from "./actions";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const num = (s: string) => Number((s || "").replace(/[^\d]/g, "")) || 0;
const puntos = (s: string) => (s.replace(/\D/g, "") ? num(s).toLocaleString("es-CL") : "");

type Quedo = { efectivo: number | null; cupo: number | null; fecha: string; sinContar: boolean } | null;

/**
 * Abrir la Caja Vecina: el efectivo que hay y el cupo que muestra la máquina. Viene
 * escrito lo que quedó la última vez; se confirma o se corrige, y la diferencia se ve.
 */
export default function AbrirCajaVecinaForm({ quedo = null }: { quedo?: Quedo }) {
  const [efectivo, setEfectivo] = useState(quedo?.efectivo != null ? puntos(String(quedo.efectivo)) : "");
  const [maquina, setMaquina] = useState(quedo?.cupo != null ? puntos(String(quedo.cupo)) : "");
  const total = num(efectivo) + num(maquina);
  const dif = quedo?.efectivo != null && quedo.cupo != null ? total - quedo.efectivo - quedo.cupo : null;

  return (
    <form action={abrirCajaVecina} className="mt-1">
      <p className="text-slate-500">
        {!quedo ? "Escribe lo que hay ahora." : quedo.sinContar ? `Nadie la contó el ${quedo.fecha}. Esto es lo registrado: corrígelo si hay otra cosa.` : `Así quedó el ${quedo.fecha}. Corrígelo si hay otra cosa.`}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <label className="text-sm font-bold">Efectivo
          <input name="efectivo" value={efectivo} onChange={(e) => setEfectivo(puntos(e.target.value))} inputMode="numeric" placeholder="0" required className="l-in l-num mt-1" />
        </label>
        <label className="text-sm font-bold">Cupo de la máquina
          <input name="saldoMaquina" value={maquina} onChange={(e) => setMaquina(puntos(e.target.value))} inputMode="numeric" placeholder="0" required className="l-in l-num mt-1" />
        </label>
      </div>
      <p className="mt-2.5 flex flex-wrap justify-between gap-x-3" aria-live="polite">
        <span>Total <b className="l-num">{CLP(total)}</b></span>
        {dif != null && (dif === 0 ? <b className="text-green-700">Igual a lo que quedó</b> : <b className="text-[#8a4a00] dark:text-[#ffc27a]">{CLP(Math.abs(dif))} {dif > 0 ? "más" : "menos"} que lo que quedó</b>)}
      </p>
      <BotonEnviar className="l-b mt-3" enviando="Abriendo…">Abrir Caja Vecina</BotonEnviar>
    </form>
  );
}
