"use client";

import { useActionState, useState } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { buscarProductos } from "@/lib/dominio/voz-local";
import { nuevaClave } from "@/lib/dominio/venta-en-curso";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { agregarFaltante } from "./actions";

type Prod = { id: string; nombre: string; seccion: string; escalera: { desde: number; precio: number }[] };
const MEDIOS = [["efectivo", "Efectivo"], ["debito", "Débito"], ["transferencia", "Transferencia"]] as const;
type Linea = { p: Prod; cuantos: string };
const listaDe = ({ p, cuantos }: Linea) => { const n = Number(cuantos); return n > 0 ? ((p.escalera.filter((e) => n >= e.desde).at(-1) ?? p.escalera[0])?.precio ?? 0) * n : 0; };
const digitos = (t: string) => t.replace(/\D/g, "").slice(0, 9), puntos = (t: string) => (t ? Number(t).toLocaleString("es-CL") : "");

export default function FaltoForm({ caja, productos }: { caja: string; productos: Prod[] }) {
  const [error, enviar] = useActionState(agregarFaltante, "");
  const [clave] = useState(nuevaClave);
  const [escrito, setEscrito] = useState<string | null>(null), [medio, setMedio] = useState(""), [de, setDe] = useState<"producto" | "motivo">("producto");
  const [busca, setBusca] = useState(""), [lineas, setLineas] = useState<Linea[]>([]), [motivo, setMotivo] = useState("");
  const hallados = busca.trim() ? buscarProductos(busca, productos).filter((p) => !lineas.some((l) => l.p.id === p.id)).slice(0, 6) : [];
  // Con todas las cantidades, el monto sale solo de la lista. Si cobraron otra cosa, se escribe encima.
  const lista = de === "producto" && lineas.length > 0 && lineas.every((l) => listaDe(l) > 0) ? lineas.reduce((s, l) => s + listaDe(l), 0) : 0;
  const monto = escrito ?? (lista > 0 ? String(lista) : "");
  const cambiar = (id: string, cuantos: string) => setLineas((xs) => xs.map((l) => (l.p.id === id ? { ...l, cuantos } : l)));
  const falta = de === "producto" && lineas.length === 0 ? "Falta el producto" : de === "motivo" && !motivo.trim() ? "Falta el motivo" : !Number(monto) ? "Falta el monto" : "";
  const boton = falta || (medio ? `Agregar ${fmtCLP(Number(monto))} en ${MEDIOS.find(([m]) => m === medio)![1].toLowerCase()}` : "Falta cómo pagaron");

  return (
    <form action={enviar} className="l-carta space-y-4" onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); e.target.blur(); } }}>
      <input type="hidden" name="caja" value={caja} /><input type="hidden" name="clave" value={clave} suppressHydrationWarning /><input type="hidden" name="medio" value={medio} />
      <input type="hidden" name="lineas" value={de === "producto" ? JSON.stringify(lineas.map((l) => ({ productoId: l.p.id, cantidad: Number(l.cuantos) || 0 }))) : "[]"} /><input type="hidden" name="motivo" value={de === "motivo" ? motivo : ""} />
      <input type="hidden" name="monto" value={monto} />

      <div role="group" aria-label="De qué fue" className="grid grid-cols-2 gap-2">
        {([["producto", "Productos"], ["motivo", "Otro motivo"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={de === k} onClick={() => setDe(k)} className="l-op">{t}</button>)}
      </div>

      {de === "motivo" ? (
        <label className="block font-bold">Motivo<input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={80} autoComplete="off" placeholder="Venta que no se anotó" className="l-in mt-1" /></label>
      ) : (
        <div className="space-y-3">
          {lineas.length > 0 && (
            <ul className="divide-y divide-slate-200">
              {lineas.map((l) => (
                <li key={l.p.id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 font-bold leading-tight">{l.p.nombre}{listaDe(l) > 0 && <span className="block text-sm font-normal text-slate-500">{fmtCLP(listaDe(l))}</span>}</span>
                  <input inputMode="numeric" aria-label={`Cuántos ${l.p.nombre}`} value={l.cuantos} onChange={(e) => cambiar(l.p.id, digitos(e.target.value).slice(0, 5))} autoComplete="off" placeholder="¿Cuántos?" className="l-in !w-28 !px-2 text-center" />
                  <button type="button" aria-label={`Quitar ${l.p.nombre}`} onClick={() => setLineas((xs) => xs.filter((x) => x.p.id !== l.p.id))} className="-mr-1 grid h-11 w-9 shrink-0 place-items-center rounded-full text-2xl font-bold text-red-700 dark:text-red-300">×</button>
                </li>
              ))}
            </ul>
          )}
          {lineas.some((l) => l.cuantos === "") && <p className="text-sm text-slate-500">Si no sabes cuántos, déjalo vacío: la plata cuenta igual, pero el stock no baja.</p>}
          <div>
            <label className="block font-bold">{lineas.length > 0 ? "Agregar otro" : "Producto"}<input value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" placeholder="Escribe: tú y yo, granizado…" className="l-in mt-1" /></label>
            {hallados.map((p) => <button key={p.id} type="button" onClick={() => { setLineas((xs) => [...xs, { p, cuantos: "" }]); setBusca(""); }} className="l-op mt-2 block w-full text-left">{p.nombre}</button>)}
            {busca.trim() && hallados.length === 0 && <p className="mt-2 text-slate-500">No está. Puedes anotarla con otro motivo.</p>}
          </div>
        </div>
      )}

      <label className="block font-bold">Monto
        <input inputMode="numeric" value={puntos(monto)} onChange={(e) => setEscrito(digitos(e.target.value))} autoComplete="off" placeholder="0" className="l-in l-num mt-1 !text-3xl" />
      </label>
      {lista > 0 && Number(monto) !== lista && <button type="button" onClick={() => setEscrito(null)} className="l-g">Poner el precio de lista: {fmtCLP(lista)}</button>}

      <fieldset>
        <legend className="font-bold">¿Cómo pagaron?</legend>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {MEDIOS.map(([m, t]) => <button key={m} type="button" aria-pressed={medio === m} onClick={() => setMedio(m)} className="l-op !px-0 text-[13.5px]">{t}</button>)}
        </div>
      </fieldset>

      {error && <p role="alert" className="rounded-2xl bg-red-100 px-4 py-3 font-bold text-red-800">{error}</p>}
      <BotonEnviar disabled={Boolean(falta) || !medio} className="l-b text-xl">{boton}</BotonEnviar>
    </form>
  );
}
