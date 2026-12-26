"use client";

import { useActionState, useState } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { buscarProductos } from "@/lib/dominio/voz-local";
import { nuevaClave } from "@/lib/dominio/venta-en-curso";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { agregarFaltante } from "./actions";

type Prod = { id: string; nombre: string; seccion: string; escalera: { desde: number; precio: number }[] };
const MEDIOS = [["efectivo", "Efectivo"], ["debito", "Débito"], ["transferencia", "Transferencia"]] as const;
const digitos = (t: string) => t.replace(/\D/g, "").slice(0, 9), puntos = (t: string) => (t ? Number(t).toLocaleString("es-CL") : "");

export default function FaltoForm({ caja, productos }: { caja: string; productos: Prod[] }) {
  const [error, enviar] = useActionState(agregarFaltante, "");
  const [clave] = useState(nuevaClave);
  const [monto, setMonto] = useState(""), [medio, setMedio] = useState(""), [de, setDe] = useState<"producto" | "motivo">("producto");
  const [busca, setBusca] = useState(""), [prod, setProd] = useState<Prod | null>(null), [cuantos, setCuantos] = useState(""), [motivo, setMotivo] = useState("");
  const hallados = busca.trim() && !prod ? buscarProductos(busca, productos).slice(0, 6) : [];
  const n = Number(cuantos), cada = prod && n > 0 ? (prod.escalera.filter((e) => n >= e.desde).at(-1) ?? prod.escalera[0])?.precio ?? 0 : 0;
  const falta = !monto ? "Falta el monto" : de === "producto" ? (prod ? "" : "Falta el producto") : motivo.trim() ? "" : "Falta el motivo";
  const boton = falta || (medio ? `Agregar ${fmtCLP(Number(monto))} en ${MEDIOS.find(([m]) => m === medio)![1].toLowerCase()}` : "Falta cómo pagaron");

  return (
    <form action={enviar} className="l-carta space-y-4" onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); e.target.blur(); } }}>
      <input type="hidden" name="caja" value={caja} /><input type="hidden" name="clave" value={clave} suppressHydrationWarning /><input type="hidden" name="medio" value={medio} />
      <input type="hidden" name="productoId" value={de === "producto" ? prod?.id ?? "" : ""} /><input type="hidden" name="motivo" value={de === "motivo" ? motivo : ""} />
      <input type="hidden" name="monto" value={monto} /><input type="hidden" name="cantidad" value={de === "producto" ? cuantos : ""} />

      <div role="group" aria-label="De qué fue" className="grid grid-cols-2 gap-2">
        {([["producto", "Un producto"], ["motivo", "Otro motivo"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={de === k} onClick={() => setDe(k)} className="l-op">{t}</button>)}
      </div>

      {de === "motivo" ? (
        <label className="block font-bold">Motivo<input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={80} autoComplete="off" placeholder="Venta que no se anotó" className="l-in mt-1" /></label>
      ) : prod ? (
        <div className="space-y-3">
          <p className="flex items-center justify-between gap-3 text-lg font-bold">{prod.nombre}<button type="button" onClick={() => { setProd(null); setCuantos(""); }} className="shrink-0 text-base text-[#0f5f9c] underline dark:text-[#8ccbf5]">Cambiar</button></p>
          <label className="block font-bold">Cuántos<input inputMode="numeric" value={cuantos} onChange={(e) => setCuantos(digitos(e.target.value).slice(0, 5))} autoComplete="off" placeholder="Si no sabes, déjalo vacío" className="l-in mt-1" /></label>
          {cuantos === "" && <p className="text-sm text-slate-500">Sin la cantidad, la plata cuenta igual, pero el stock no baja.</p>}
          {cada > 0 && Number(monto) !== cada * n && <button type="button" onClick={() => setMonto(String(cada * n))} className="l-g">Poner el precio de lista: {fmtCLP(cada * n)}</button>}
        </div>
      ) : (
        <div>
          <label className="block font-bold">Producto<input value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" placeholder="Escribe: tú y yo, granizado…" className="l-in mt-1" /></label>
          {hallados.map((p) => <button key={p.id} type="button" onClick={() => { setProd(p); setBusca(""); }} className="l-op mt-2 block w-full text-left">{p.nombre}</button>)}
          {busca.trim() && hallados.length === 0 && <p className="mt-2 text-slate-500">No está. Puedes anotarla con otro motivo.</p>}
        </div>
      )}

      <label className="block font-bold">Monto
        <input inputMode="numeric" value={puntos(monto)} onChange={(e) => setMonto(digitos(e.target.value))} autoComplete="off" placeholder="0" className="l-in l-num mt-1 !text-3xl" />
      </label>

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
