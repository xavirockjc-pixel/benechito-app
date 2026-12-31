"use client";

import { useState } from "react";
import BotonEnviar from "./BotonEnviar";
import { guardarDia } from "./elegir-dia";
import { fechaEnPalabras, mensajeDia } from "@/lib/dominio/reparto-zona";
import { abreEl, mensajeRetiro } from "@/lib/dominio/dias-pedido";

type Props = { pedidoId: string; reparto: boolean; opciones: string[]; nombre: string; sector: string; lugar: string; tel: boolean; volver: string; titulo?: string; confirma?: boolean };

/** Poner el día de un pedido: se toca el día, se ve lo que le llega al cliente y recién ahí se manda. O que lo elija el cliente. */
export default function ElegirDia({ pedidoId, reparto, opciones, nombre, sector, lugar, tel, volver, titulo = "Elegir día", confirma = false }: Props) {
  const [fecha, setFecha] = useState(""), [hora, setHora] = useState("12:00");
  const abre = fecha ? abreEl(fecha) : null, sirve = fecha !== "" && (reparto || Boolean(abre && hora >= abre.desde && hora <= abre.hasta));
  const dia = (on: boolean) => `min-h-12 rounded-2xl border-2 px-3.5 text-left font-bold ${on ? "border-[#1479c4] bg-[#e2f1fc] text-[#0d4f84]" : "border-slate-300 bg-white text-slate-900"}`;
  return (
    <details className="dia-pedido group">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center rounded-2xl border-2 border-[#1479c4] bg-white px-3 text-center font-extrabold text-[#0f5f9c] dark:text-[#8ccbf5] group-open:mb-3 [&::-webkit-details-marker]:hidden">{titulo}</summary>
      <form action={guardarDia}>
        <input type="hidden" name="pedidoId" value={pedidoId} /><input type="hidden" name="volver" value={volver} /><input type="hidden" name="fecha" value={fecha} />
        <p className="mb-2 font-bold">{reparto ? "¿Qué día se lo llevan?" : "¿Qué día viene?"}</p>
        <div className="grid gap-2" role="group" aria-label="Qué día">
          {opciones.map((f) => <button key={f} type="button" aria-pressed={fecha === f} onClick={() => setFecha(f)} className={dia(fecha === f)}><span className="inline-block first-letter:uppercase">{fechaEnPalabras(f)}</span></button>)}
          <label className={`${dia(fecha !== "" && !opciones.includes(fecha))} flex items-center justify-between gap-3`}>{opciones.length ? "Otro día" : "Día"}
            <input type="date" value={opciones.includes(fecha) ? "" : fecha} min={new Date().toLocaleDateString("en-CA")} onChange={(e) => setFecha(e.target.value)} className="bg-transparent py-2 font-bold" />
          </label>
          {!reparto && <label className={`${dia(false)} flex items-center justify-between gap-3`}>Hora
            <input type="time" name="hora" value={hora} onChange={(e) => setHora(e.target.value)} className="bg-transparent py-2 font-bold" />
          </label>}
        </div>
        {fecha && !reparto && !sirve && <p role="alert" className="mt-2 font-bold text-[#8a4a00]">{abre ? `Ese día se abre de ${abre.desde} a ${abre.hasta}.` : "Ese día el local no abre."}</p>}
        {sirve && tel && (
          <>
            <p className="mt-3 font-bold">Le va a llegar esto por WhatsApp:</p>
            <p className="mt-1 rounded-2xl rounded-tl-sm bg-[#e3f7dc] px-3.5 py-2.5 text-[15px] leading-snug text-[#12351b]">{reparto ? mensajeDia({ nombre, sector: sector || "tu sector", fecha }) : mensajeRetiro({ nombre, fecha, hora, lugar })}</p>
          </>
        )}
        {sirve && !tel && <p className="mt-3 text-slate-500">No dejó WhatsApp: hay que avisarle de otra forma.</p>}
        <BotonEnviar disabled={!sirve} enviando="Guardando…" className="mt-3 min-h-[52px] w-full rounded-2xl bg-[#1479c4] px-3 font-extrabold text-white disabled:bg-[#cfd8df] disabled:text-[#4d5c68]">{confirma ? (tel ? "Confirmar y avisarle" : "Confirmar") : tel ? "Guardar y avisarle" : "Guardar"}</BotonEnviar>
      </form>
      {tel && opciones.length > 0 && (
        <form action={guardarDia} className="mt-3 border-t border-slate-200 pt-3">
          <input type="hidden" name="pedidoId" value={pedidoId} /><input type="hidden" name="volver" value={volver} /><input type="hidden" name="accion" value="elige" />
          <BotonEnviar enviando="Mandando…" className="min-h-12 w-full rounded-2xl border-2 border-[#1479c4] bg-white px-3 font-extrabold text-[#0f5f9c] dark:text-[#8ccbf5]">Que elija el cliente</BotonEnviar>
          <p className="mt-1.5 text-[15px] text-slate-500">Le llega un enlace con esos mismos días. Toca uno y queda agendado solo.</p>
        </form>
      )}
    </details>
  );
}
