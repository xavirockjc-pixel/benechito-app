"use client";

import { useState } from "react";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { MOTIVOS, PREGUNTAS, mensajeCancelado, mensajePregunta } from "@/lib/dominio/cierre-pedido";
import { cancelarDelLocal, preguntarDelLocal } from "./actions";

type P = { pedidoId: string; nombre: string; tel: boolean };
const Globo = ({ texto }: { texto: string }) => <p className="mt-3 rounded-2xl rounded-tl-sm bg-[#e3f7dc] px-3.5 py-2.5 text-[15px] leading-snug text-[#12351b]">{texto}</p>;

/** Cancelar un pedido: se elige el motivo y se ve el mensaje exacto antes de mandarlo. */
export function Cancelar({ pedidoId, nombre, tel, pagado }: P & { pagado: number }) {
  const [motivo, setMotivo] = useState(""), [otro, setOtro] = useState(""), [avisar, setAvisar] = useState(tel);
  const listo = motivo !== "" && (motivo !== "otro" || otro.trim() !== "");
  return (
    <form action={cancelarDelLocal} className="mt-2">
      <input type="hidden" name="pedidoId" value={pedidoId} />
      <input type="hidden" name="motivo" value={motivo} />
      <input type="hidden" name="avisar" value={avisar ? "si" : "no"} />
      <div className="grid grid-cols-2 gap-2">
        {MOTIVOS.map((m) => <button key={m.id} type="button" aria-pressed={motivo === m.id} onClick={() => setMotivo(m.id)} className="l-op text-[15px] leading-tight">{m.texto}</button>)}
      </div>
      {motivo === "otro" && <input name="otro" value={otro} onChange={(e) => setOtro(e.target.value)} maxLength={160} aria-label="Motivo" placeholder="Escribe el motivo" className="l-in mt-2" />}
      {pagado > 0 && <p className="mt-3 rounded-2xl bg-red-50 px-3.5 py-2.5 font-bold text-red-800">Está pagado: hay que devolverle ${pagado.toLocaleString("es-CL")}.</p>}
      {listo && tel && (
        <>
          <label className="mt-3 flex min-h-11 items-center gap-3 font-bold"><input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} className="h-6 w-6 accent-[#1479c4]" />Avisarle por WhatsApp</label>
          {avisar && <Globo texto={mensajeCancelado({ nombre, motivo, otro, pagado })} />}
        </>
      )}
      {listo && !tel && <p className="mt-3 text-slate-500">No dejó WhatsApp: no se le puede avisar.</p>}
      <BotonEnviar disabled={!listo} enviando="Cancelando…" className="l-b mt-3 !bg-[#a3281c] disabled:!bg-[#cfd8df]">{avisar && listo ? "Cancelar y avisarle" : "Cancelar pedido"}</BotonEnviar>
    </form>
  );
}

/** El pedido no puede salir como lo pidió: se le ofrece agendar o retirar. */
export function Preguntar({ pedidoId, nombre, local, productos, reparto }: Omit<P, "tel"> & { local: string; productos: string[]; reparto: boolean }) {
  const [motivo, setMotivo] = useState(reparto ? "" : "producto"), [producto, setProducto] = useState(productos.length === 1 ? productos[0] : "");
  const listo = motivo === "zona" || (motivo === "producto" && producto !== "");
  return (
    <form action={preguntarDelLocal} className="mt-2">
      <input type="hidden" name="pedidoId" value={pedidoId} />
      <input type="hidden" name="motivo" value={motivo} />
      <input type="hidden" name="producto" value={producto} />
      {reparto && <div className="grid grid-cols-2 gap-2">{PREGUNTAS.map((m) => <button key={m.id} type="button" aria-pressed={motivo === m.id} onClick={() => setMotivo(m.id)} className="l-op text-[15px] leading-tight">{m.texto}</button>)}</div>}
      {motivo === "producto" && productos.length > 1 && (
        <div className="mt-2 grid gap-2" role="group" aria-label="Qué falta">
          {productos.map((x) => <button key={x} type="button" aria-pressed={producto === x} onClick={() => setProducto(x)} className="l-op text-left text-[15px] leading-tight">{x}</button>)}
        </div>
      )}
      {listo && <Globo texto={mensajePregunta({ nombre, motivo, producto, local })} />}
      <BotonEnviar disabled={!listo} enviando="Mandando…" className="l-b mt-3">Mandarle el mensaje</BotonEnviar>
    </form>
  );
}
