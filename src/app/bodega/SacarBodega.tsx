"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Elegir, { resumen, type Cosa, type Van } from "./Elegir";
import { Alerta, Contador, Equis, n0 } from "./Piezas";
import { entrar, sacar } from "./acciones";

const DESTINOS = [["camion", "Camión"], ["local", "Local"], ["distribuidor", "Distribuidor"], ["pedido", "Cliente"], ["venta", "Venta"], ["fabrica", "Fábrica"], ["otro", "Otro"]] as const;
const AL: Record<string, string> = { camion: "al camión", local: "al local", distribuidor: "al distribuidor", pedido: "al cliente", venta: "para venta", fabrica: "a la fábrica", otro: "" };

/** Sacar de bodega y, con `entra`, anotar algo que llegó sin pasar por Producción. */
export default function SacarBodega({ cosas, clientes = [], entra = false }: { cosas: Cosa[]; clientes?: string[]; entra?: boolean }) {
  const router = useRouter();
  const [van, setVan] = useState<Van>({});
  const [motivo, setMotivo] = useState("");
  const [nota, setNota] = useState("");
  const [error, setError] = useState("");
  const [faltan, setFaltan] = useState<string[]>([]);
  const [guardando, empezar] = useTransition();
  const ref = useRef<HTMLElement>(null);
  const [aLaVista, setALaVista] = useState(false);
  const elegidas = cosas.filter((c) => van[c.clave] > 0), hay = elegidas.length > 0, texto = resumen(cosas, van);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => setALaVista(e.isIntersecting), { rootMargin: "0px 0px -140px 0px" });
    o.observe(el);
    return () => { o.disconnect(); setALaVista(false); };
  }, [hay]);

  const poner = (clave: string, n: number) => { setFaltan([]); setError(""); setVan((v) => { const s = { ...v }; if (n > 0) s[clave] = n; else delete s[clave]; return s; }); };
  const enviar = (igual: boolean) => empezar(async () => {
    setError(""); setFaltan([]);
    const items = elegidas.map((c) => ({ clase: c.clase, id: c.id, cantidad: van[c.clave] }));
    const r: Awaited<ReturnType<typeof sacar>> = entra ? await entrar(items, nota) : await sacar(items, motivo, nota, igual);
    if (r.ok) { setVan({}); setMotivo(""); setNota(""); router.push(entra ? "/bodega/recibir?ok=otra" : `/bodega?ok=${motivo}`); window.scrollTo({ top: 0 }); return; }
    if (r.faltan?.length) setFaltan(r.faltan); else setError(r.error);
  });
  const dejarLoQueHay = () => { setVan((v) => Object.fromEntries(Object.entries(v).map(([k, n]) => [k, Math.min(n, Math.max(0, cosas.find((c) => c.clave === k)?.quedan ?? 0))]).filter(([, n]) => (n as number) > 0))); setFaltan([]); };

  return (
    <div className="space-y-6">
      <Elegir cosas={cosas} van={van} poner={poner} />

      {hay && (
        <section ref={ref} className="scroll-mb-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl">{entra ? "Va entrando" : "Va saliendo"}</h2>
            <button type="button" onClick={() => setVan({})} className="py-1 font-bold text-slate-500 underline">Vaciar</button>
          </div>
          <ul className="l-carta mt-2 divide-y divide-slate-200 py-1">
            {elegidas.map((c) => (
              <li key={c.clave} className="py-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 flex-1 font-bold leading-tight">{c.nombre}{c.sub && <span className="font-semibold text-slate-500">, {c.sub}</span>}</span>
                  <button type="button" aria-label={`Quitar ${c.nombre}`} onClick={() => poner(c.clave, 0)} className="-mr-1 -mt-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-full text-red-700 active:bg-red-50 dark:text-red-300"><Equis /></button>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Contador nombre={c.nombre} valor={van[c.clave]} paso={c.paso} cambiar={(n) => poner(c.clave, n)} />
                  <span className="text-right text-[15px] font-bold text-slate-500">{entra ? `Quedarán ${n0(c.quedan + van[c.clave])}` : c.quedan >= van[c.clave] ? `Quedarán ${n0(c.quedan - van[c.clave])}` : `Hay ${n0(Math.max(0, c.quedan))}`}</span>
                </div>
              </li>
            ))}
          </ul>

          {!entra && (
            <>
              <h2 className="mt-5 text-xl">¿A dónde va?</h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {DESTINOS.map(([id, nombre]) => <button key={id} type="button" aria-pressed={motivo === id} onClick={() => setMotivo(id)} className="l-op">{nombre}</button>)}
              </div>
              {motivo === "camion" && <p className="mt-2 text-[15px] text-slate-500">Si el vendedor ya lo cargó desde su app, no lo anotes aquí: se descontaría dos veces.</p>}
              {motivo === "local" && <p className="mt-2 text-[15px] text-slate-500">Al local le aparece en camino. Suma allá solo cuando cuenten que llegó.</p>}
            </>
          )}
          <input value={nota} onChange={(e) => setNota(e.target.value)} list={entra ? undefined : "clientes-bodega"} placeholder={entra ? "¿De dónde viene? (si quieres)" : "¿Para quién? (si quieres)"} aria-label={entra ? "De dónde viene" : "Para quién"} maxLength={80} className="l-in mt-3" />
          {!entra && <datalist id="clientes-bodega">{clientes.map((c) => <option key={c} value={c} />)}</datalist>}

          {error && <div className="mt-3"><Alerta>{error}</Alerta></div>}
          {faltan.length > 0 && (
            <div className="mt-3 space-y-3">
              <Alerta><p>No alcanza lo que está anotado.</p><ul className="mt-1 font-semibold">{faltan.map((f) => <li key={f}>{f}</li>)}</ul></Alerta>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={dejarLoQueHay} className="l-g">Dejar lo que hay</button>
                <button type="button" disabled={guardando} onClick={() => enviar(true)} className="l-g">Sacarlo igual</button>
              </div>
            </div>
          )}
          <button type="button" disabled={guardando || (!entra && !motivo) || faltan.length > 0} onClick={() => enviar(false)} className="l-b mt-4">
            {guardando ? "Guardando…" : entra ? `Sumar ${texto}` : motivo ? `Sacar ${texto} ${AL[motivo]}` : "Elige a dónde va"}
          </button>
        </section>
      )}
      {hay && !aLaVista && (
        <button type="button" onClick={() => ref.current?.scrollIntoView({ behavior: "smooth", block: "end" })}
          className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-[calc(48rem-1.5rem)] items-center justify-between gap-3 rounded-2xl bg-[#13293d] px-5 py-3.5 text-white shadow-xl">
          <span className="font-bold">{texto}</span><span className="l-num shrink-0 text-xl">{entra ? "Sumar" : "¿A dónde va?"}</span>
        </button>
      )}
    </div>
  );
}
