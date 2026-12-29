"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { claveApunte, type Apunte } from "@/lib/dominio/cuadrar-dia";
import { interpretarVenta } from "@/lib/dominio/voz-local";
import type { ProdCuadre } from "@/lib/dominio/cuadrar-dia-datos";
import { guardarApuntes, type Orden } from "../cuadrar/actions";
import { Foto, horaDe, precioDe } from "../cuadrar/piezas";
import { useEscucha } from "./useEscucha";

const COLA = "apuntesPorSubir";
const leerCola = (): Orden[] => { try { const x = JSON.parse(localStorage.getItem(COLA) ?? "[]"); return Array.isArray(x) ? x : []; } catch { return []; } };
const deOrden = (o: Orden): Apunte[] => (o.op === "mas" ? [{ id: o.id, tipo: o.tipo, productoId: o.productoId ?? null, texto: o.texto ?? null, hora: o.hora, noEs: [] }] : []);

/**
 * La pantalla oscura para cuando hay mucha gente. Cada toque queda primero en el teléfono y se manda al servidor
 * por detrás: no hay que esperar, y si se corta internet no se pierde.
 */
export default function Apuntar({ caja, productos, top, pendientes }: { caja: string; productos: ProdCuadre[]; top: string[]; pendientes: Apunte[] }) {
  const [lista, setLista] = useState(pendientes), [texto, setTexto] = useState(""), [oida, setOida] = useState(""), [sinRed, setSinRed] = useState(false);
  const cola = useRef<Orden[]>([]), subiendo = useRef<Promise<void> | null>(null), router = useRouter(), [yendo, setYendo] = useState(false);

  // Sube en orden y de a uno: si ya está subiendo, se espera a esa misma vuelta.
  const subir = useCallback((): Promise<void> => {
    subiendo.current ??= (async () => {
      while (cola.current.length > 0) {
        const van = cola.current.slice(0, 100), r = await guardarApuntes(van).catch(() => null);
        if (!r?.ok) { setSinRed(true); break; }
        cola.current = cola.current.slice(van.length); setSinRed(false);
        try { localStorage.setItem(COLA, JSON.stringify(cola.current)); } catch { /* ya quedó arriba */ }
      }
    })().finally(() => { subiendo.current = null; });
    return subiendo.current;
  }, []);
  const mandar = (o: Orden) => { cola.current = [...cola.current, o]; try { localStorage.setItem(COLA, JSON.stringify(cola.current)); } catch { /* se manda igual */ } void subir(); };

  // Lo que quedó sin subir la vez anterior vuelve a la lista y se manda.
  useEffect(() => {
    const t = setTimeout(() => {
      const antes = leerCola(); cola.current = [...antes, ...cola.current];
      const fuera = new Set(antes.flatMap((o) => (o.op === "menos" ? [o.id] : [])));
      if (antes.length > 0) setLista((xs) => [...xs, ...antes.flatMap(deOrden).filter((a) => !xs.some((x) => x.id === a.id))].filter((a) => !fuera.has(a.id)));
      void subir();
    }, 0);
    const cada = setInterval(() => void subir(), 8_000), red = () => void subir();
    window.addEventListener("online", red);
    return () => { clearTimeout(t); clearInterval(cada); window.removeEventListener("online", red); };
  }, [subir]);

  // Que la pantalla no se apague mientras se atiende.
  useEffect(() => {
    let luz: { release: () => Promise<void> } | null = null;
    const pedir = () => { const w = (navigator as unknown as { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock; if (document.visibilityState === "visible") w?.request("screen").then((l) => { luz = l; }).catch(() => { /* no se puede en este teléfono */ }); };
    pedir(); document.addEventListener("visibilitychange", pedir);
    return () => { document.removeEventListener("visibilitychange", pedir); void luz?.release().catch(() => { /* ya se soltó */ }); };
  }, []);

  const agregar = (x: { tipo: "raya"; productoId: string } | { tipo: "nota"; texto: string }) => {
    const o: Orden = { op: "mas", id: claveApunte(), hora: new Date().toISOString(), ...x };
    setLista((xs) => [...xs, ...deOrden(o)]); mandar(o);
    navigator.vibrate?.(25);
  };
  const pasar = async () => { setYendo(true); voz.parar(); await subir(); await subir(); if (cola.current.length === 0) router.push(`/caja/cuadrar?v=pasar&caja=${caja}`); else setYendo(false); };
  const quitar = () => { const u = lista.at(-1); if (!u) return; setLista((xs) => xs.filter((x) => x.id !== u.id)); mandar({ op: "menos", id: u.id }); };
  const voz = useEscucha((nota) => {
    const d = interpretarVenta(nota, productos), suma = d.lineas.reduce((s, l) => s + precioDe(productos.find((p) => p.id === l.id), l.n), 0);
    agregar({ tipo: "nota", texto: nota });
    setOida(`Apuntado: ${nota}.${suma > 0 && d.dudas.length + d.faltan.length === 0 ? ` Suma ${fmtCLP(suma)}.` : ""}`);
  });

  const notas = lista.filter((a) => a.tipo === "nota").reverse(), visibles = top.map((id) => productos.find((p) => p.id === id)).filter((p) => p !== undefined);
  return (
    <div className="l-noche" data-no-recargar={voz.oyendo || texto ? "" : undefined}>
      <div className="mx-auto max-w-xl space-y-3 px-4 pb-10 pt-2">
        <div className="flex items-center justify-between gap-3"><Link href="/caja" className="py-3 font-bold text-[#a9d8f8] underline">Volver</Link>{lista.length > 0 && <button type="button" onClick={quitar} className="py-3 font-bold text-[#a9d8f8] underline">Quitar lo último</button>}</div>
        <h1>Toca lo que vendiste</h1>
        <div role="group" aria-label="Lo que más se vende" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {visibles.map((p) => { const n = lista.filter((a) => a.productoId === p.id).length; return (
            <button key={p.id} type="button" className="l-tacha" onClick={() => agregar({ tipo: "raya", productoId: p.id })} aria-label={`${p.nombre}, ${n} sin agregar`}>
              <span className="flex items-center gap-2"><Foto p={p} chica /><b className="min-w-0 leading-tight">{p.nombre}</b></span>
              <span className="flex min-h-9 flex-wrap items-end gap-x-2 gap-y-1">{n > 0 ? <Palitos n={n} /> : <span className="text-sm text-[#93a3b0]">Toca para tachar</span>}</span>
            </button>); })}
        </div>

        {voz.disponible && (
          <section className="l-caja-n space-y-2">
            <div className="flex items-center gap-3">
              <span className="l-mic" data-oye={voz.oyendo ? "" : undefined}><svg viewBox="0 0 24 24" width="28" aria-hidden="true"><rect x="8.500" y="2" width="7" height="12" rx="3.500" fill="currentColor" /><path d="M5 11a7 7 0 0 0 14 0M12 18v4" stroke="currentColor" strokeWidth="2.200" fill="none" strokeLinecap="round" /></svg></span>
              <span className="min-w-0 flex-1"><b className="text-lg">{voz.oyendo ? (voz.abierta ? "Anotando…" : "Escuchando") : "Por voz"}</b><br /><span className="text-sm text-[#b9c6d2]">{voz.oyendo ? "Di \"venta\", lo que vendiste y \"suma\"." : "Toca una vez y habla mientras atiendes."}</span></span>
              <button type="button" onClick={() => { setOida(""); if (voz.oyendo) voz.parar(); else voz.escuchar(); }} className="l-b !w-auto shrink-0">{voz.oyendo ? "Parar" : "Escuchar"}</button>
            </div>
            {oida && <p role="status" className="font-bold text-[#ffd34d]">{oida}</p>}
            {voz.error && <p role="alert" className="font-bold text-[#ffb4a8]">{voz.error}</p>}
          </section>
        )}

        <form className="l-caja-n" onSubmit={(e) => { e.preventDefault(); const t = texto.trim(); if (!t) return; agregar({ tipo: "nota", texto: t }); setTexto(""); }}>
          <label htmlFor="nota" className="text-lg font-bold">O deja una nota</label>
          <div className="mt-2 flex gap-2"><input id="nota" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} autoComplete="off" enterKeyHint="done" placeholder="un Chocman, un tú y yo…" className="l-in" /><button type="submit" disabled={!texto.trim()} className="l-b !w-auto shrink-0">Guardar</button></div>
        </form>

        {notas.length > 0 && <ul aria-label="Notas" className="divide-y divide-[#2b3945]">{notas.map((a) => <li key={a.id} className="py-2.5"><b className="l-num text-[#ffd34d]">{horaDe(a.hora)}</b> {a.texto}</li>)}</ul>}
        {sinRed && <p role="status" className="font-bold text-[#ffd34d]">Sin internet: queda guardado en este teléfono y se manda solo cuando vuelva.</p>}
        {lista.length > 0 && <button type="button" disabled={yendo} onClick={() => void pasar()} className="l-b text-lg">{yendo ? "Un momento…" : `Agregar a las ventas (${lista.length})`}</button>}
      </div>
    </div>
  );
}

/** Palitos de a cinco: el quinto cruza. Con muchos, el número. */
function Palitos({ n }: { n: number }) {
  if (n > 20) return <b className="l-num text-4xl text-[#ffd34d]">{n}</b>;
  return <>{Array.from({ length: Math.ceil(n / 5) }, (_, g) => { const k = Math.min(5, n - g * 5); return (
    <svg key={g} viewBox="0 0 34 30" width="38" height="34" aria-hidden="true"><path d={`${[0, 1, 2, 3].slice(0, k).map((j) => `M${6 + j * 7} 3v24`).join("")}${k === 5 ? "M1 24 33 6" : ""}`} stroke="#ffd34d" strokeWidth="3.400" strokeLinecap="round" fill="none" /></svg>); })}</>;
}
