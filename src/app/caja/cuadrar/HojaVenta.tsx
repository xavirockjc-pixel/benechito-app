"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { buscarProductos, type GrupoDictado } from "@/lib/dominio/voz-local";
import { MEDIOS_CUADRE, medioTxt, type VentaDia } from "@/lib/dominio/cuadrar-dia";
import type { ProdCuadre } from "@/lib/dominio/cuadrar-dia-datos";
import { nuevaClave } from "@/lib/dominio/venta-en-curso";
import { agregarVenta } from "./actions";
import { Foto, horaDe, precioDe } from "./piezas";

export type Pedido = {
  titulo: string; lineas: { id: string; n: number }[]; medio?: string; hora?: string; apuntes?: string[];
  /** Con rayas: de un solo producto y hasta estas, porque son las que se tacharon. */
  rayas?: string[];
  texto?: string; dudas?: GrupoDictado[]; noEsta?: string[]; monto?: number;
};
const digitos = (t: string) => t.replace(/\D/g, "").slice(0, 8), puntos = (t: string) => (t ? Number(t).toLocaleString("es-CL") : "");

/** La hoja para anotar una venta: qué fue, cuánto y cómo pagaron. Sirve para lo tachado, una nota o algo que faltó. */
export default function HojaVenta({ caja, dia, productos, agregadas, pedido, cerrar, listo }: { caja: string; dia: string; productos: ProdCuadre[]; agregadas: VentaDia[]; pedido: Pedido; cerrar: () => void; listo: (aviso: string) => void }) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [clave] = useState(nuevaClave), [va, partir] = useTransition(), [error, setError] = useState("");
  const [lineas, setLineas] = useState(() => pedido.lineas.map((l) => ({ id: l.id, n: String(l.n) })));
  const [dudas, setDudas] = useState(pedido.dudas ?? []), [busca, setBusca] = useState(""), [medio, setMedio] = useState(pedido.medio ?? "");
  const [escrito, setEscrito] = useState<string | null>(pedido.monto ? String(pedido.monto) : null), [hora, setHora] = useState(pedido.hora ? horaDe(pedido.hora) : "");
  useEffect(() => { const d = dlg.current; if (d && !d.open) d.showModal(); }, []);
  const prod = (id: string) => productos.find((p) => p.id === id);
  const lista = lineas.reduce((s, l) => s + precioDe(prod(l.id), Number(l.n)), 0), monto = Number(escrito ?? lista), fijo = pedido.rayas ? prod(lineas[0]?.id) : null, tope = pedido.rayas?.length ?? 0;
  const hallados = busca.trim() ? buscarProductos(busca, productos).filter((p) => !lineas.some((l) => l.id === p.id)).slice(0, 5) : [];
  const falta = lineas.length === 0 ? "Falta el producto" : lineas.some((l) => !Number(l.n)) ? "Falta cuántos" : !monto ? "Falta el monto" : !medio ? "Falta cómo pagaron" : "";
  const parecida = !pedido.apuntes?.length && monto ? agregadas.find((v) => v.total === monto) : undefined;
  const poner = (id: string, n: number) => { setLineas((xs) => (xs.some((l) => l.id === id) ? xs.map((l) => (l.id === id ? { ...l, n: String(Number(l.n) + n) } : l)) : [...xs, { id, n: String(n) }])); setEscrito(null); };
  const cambia = (id: string, n: string) => { setLineas((xs) => xs.map((l) => (l.id === id ? { ...l, n } : l))); setEscrito(null); };

  const enviar = () => partir(async () => {
    setError("");
    // La hora escrita es del día de esa caja; si no se tocó, va la del apunte con sus segundos.
    const cuando = !hora ? null : pedido.hora && hora === horaDe(pedido.hora) ? pedido.hora : `${dia}T${hora}:00`;
    const apuntes = pedido.rayas ? pedido.rayas.slice(0, Number(lineas[0].n)) : pedido.apuntes ?? [];
    try {
      const r = await agregarVenta({ caja, clave, lineas: lineas.map((l) => ({ productoId: l.id, cantidad: Number(l.n) })), monto, medio, hora: cuando ? new Date(cuando).toISOString() : null, apuntes });
      if (r.ok) listo(`Agregada: ${fmtCLP(monto)} en ${medioTxt(medio)}.`); else setError(r.error);
    } catch { setError("No se guardó: no hay conexión. Espera un poco y toca de nuevo."); }
  });

  return (
    <dialog ref={dlg} onClose={cerrar} aria-label={pedido.titulo} data-no-recargar className="l-dlg">
      <form onSubmit={(e) => { e.preventDefault(); if (!falta && !va) enviar(); }} className="space-y-4">
        <h2 className="text-2xl">{pedido.titulo}</h2>
        {pedido.texto && <p>{pedido.hora && <b className="l-num">{horaDe(pedido.hora)} </b>}{pedido.texto}</p>}
        {(pedido.noEsta?.length ?? 0) > 0 && <p className="l-av">No encontré {pedido.noEsta!.map((x) => `"${x}"`).join(", ")}. Búscalo abajo o agrégalo en Producto nuevo.</p>}
        {dudas.map((d) => (
          <div key={d.texto} role="group" aria-label={`Cuál ${d.texto}`} className="l-av space-y-2">
            <b>¿Cuál &quot;{d.texto}&quot;?</b>
            <div className="grid grid-cols-2 gap-2">{d.opciones.slice(0, 6).map((o) => <button key={o.id} type="button" className="l-op text-left" onClick={() => { poner(o.id, d.n); setDudas((xs) => xs.filter((x) => x !== d)); }}>{o.nombre}</button>)}</div>
          </div>
        ))}
        {fijo ? (
          <div className="flex items-center gap-3">
            <Foto p={fijo} /><b className="min-w-0 flex-1 text-lg leading-tight">{fijo.nombre}</b>
            {tope > 1 && <button type="button" aria-label="Uno menos" className="l-op w-12 text-2xl" disabled={Number(lineas[0].n) <= 1} onClick={() => cambia(fijo.id, String(Number(lineas[0].n) - 1))}>−</button>}
            <b className="l-num text-3xl" aria-live="polite">{lineas[0].n}</b>
            {tope > 1 && <button type="button" aria-label="Uno más" className="l-op w-12 text-2xl" disabled={Number(lineas[0].n) >= tope} onClick={() => cambia(fijo.id, String(Number(lineas[0].n) + 1))}>+</button>}
          </div>
        ) : (
          <div>
            <ul className="divide-y divide-slate-200">
              {lineas.map((l) => { const p = prod(l.id); return (
                <li key={l.id} className="flex items-center gap-2 py-2">
                  <Foto p={p} chica /><span className="min-w-0 flex-1 font-bold leading-tight">{p?.nombre ?? "Ya no está"}</span>
                  <input inputMode="numeric" aria-label={`Cuántos ${p?.nombre ?? ""}`} value={l.n} onChange={(e) => cambia(l.id, digitos(e.target.value).slice(0, 5))} className="l-in !w-20 !px-2 text-center" />
                  <button type="button" aria-label={`Quitar ${p?.nombre ?? ""}`} onClick={() => { setLineas((xs) => xs.filter((x) => x.id !== l.id)); setEscrito(null); }} className="-mr-1 grid h-11 w-9 shrink-0 place-items-center text-2xl font-bold text-red-700 dark:text-red-300">×</button>
                </li>); })}
            </ul>
            <label className="mt-2 block font-bold">{lineas.length > 0 ? "Agregar otro" : "¿Qué fue?"}<input value={busca} onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} autoComplete="off" placeholder="Escribe: tú y yo, granizado…" className="l-in mt-1" /></label>
            {hallados.map((p) => <button key={p.id} type="button" onClick={() => { poner(p.id, 1); setBusca(""); }} className="l-op mt-2 flex w-full items-center gap-2 text-left"><Foto p={p} chica />{p.nombre}</button>)}
          </div>
        )}
        <label className="block font-bold">Monto<input inputMode="numeric" value={puntos(String(monto || ""))} onChange={(e) => setEscrito(digitos(e.target.value))} autoComplete="off" placeholder="0" className="l-in l-num mt-1 !text-3xl" /></label>
        {lista > 0 && monto !== lista && <p className="text-sm text-slate-500">A precio de lista son {fmtCLP(lista)}.</p>}
        <fieldset><legend className="font-bold">¿Cómo pagaron?</legend>
          <div className="mt-1 grid grid-cols-3 gap-2">{MEDIOS_CUADRE.map(([m, t]) => <button key={m} type="button" aria-pressed={medio === m} onClick={() => setMedio(m)} className="l-op !px-0 text-[13.5px]">{t}</button>)}</div>
        </fieldset>
        <label className="block font-bold">¿A qué hora, más o menos? <span className="font-normal text-slate-500">Si no sabes, déjala vacía.</span><input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className="l-in mt-1" /></label>
        {parecida && <p className="l-av">Ya agregaste una de {fmtCLP(monto)} ({parecida.items.map((i) => i.nombre).join(", ")}). Revisa que no sea la misma.</p>}
        {error && <p role="alert" className="rounded-2xl bg-red-100 px-4 py-3 font-bold text-red-800">{error}</p>}
        <button type="submit" disabled={Boolean(falta) || va} className="l-b text-xl">{va ? "Guardando…" : falta || `Agregar ${fmtCLP(monto)} en ${medioTxt(medio)}`}</button>
        <button type="button" onClick={() => dlg.current?.close()} className="block w-full py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Cancelar</button>
      </form>
    </dialog>
  );
}
