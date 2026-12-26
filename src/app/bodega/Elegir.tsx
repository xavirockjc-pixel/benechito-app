"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Microfono } from "@/app/caja/DictarVenta";
import { useDictado } from "@/app/caja/useDictado";
import { fotoProducto } from "@/lib/dominio/fotos-producto";
import { interpretarVenta, type Dictado } from "@/lib/dominio/voz-local";
import { medida, norm, SECCIONES_BODEGA } from "@/lib/dominio/bodega-familias";
import { Contador, Foto, n0 } from "./Piezas";

/** Algo que entra o sale de bodega. `paso` es cuánto suma cada toque (un sabor va de a 50). */
export type Cosa = {
  clave: string; clase: "p" | "s"; id: string; nombre: string; sub?: string; dictado: string; seccion: string;
  quedan: number; porPack: number | null; paso: number; fotoNombre: string; fotoUrl: string | null;
};
export type Van = Record<string, number>;

const cuanto = (c: Cosa, n: number) => `${n0(n)} ${c.clase === "s" ? "helados" : medida(c.porPack, n)}`;

/** Buscar, dictar o entrar por una sección, igual que Vender en la Caja. */
export default function Elegir({ cosas, van, poner }: { cosas: Cosa[]; van: Van; poner: (clave: string, n: number) => void }) {
  const [busca, setBusca] = useState("");
  const [seccion, setSeccion] = useState("");
  const [r, setR] = useState<Dictado | null>(null);
  const porClave = useMemo(() => new Map(cosas.map((c) => [c.clave, c])), [cosas]);
  const sumar = (c: Cosa, n: number) => poner(c.clave, Math.max(0, (van[c.clave] ?? 0) + n));

  const { disponible, oyendo, oido, error, dictar } = useDictado((texto) => {
    // Los nombres de bolsa y pack no son parte del producto. Un sabor dicho en bolsas se pasa a helados.
    const enBolsas = /\bbolsas?\b/i.test(texto);
    const d = interpretarVenta(texto.replace(/\b(bolsas?|packs?|cajas?)\b/gi, " "), cosas.map((c) => ({ id: c.clave, nombre: c.dictado })));
    const real = (clave: string, n: number) => (porClave.get(clave)?.clase === "s" && enBolsas && Math.abs(n) < 50 ? n * 50 : n);
    d.lineas = d.lineas.map((l) => ({ ...l, n: real(l.id, l.n) }));
    d.lineas.forEach((l) => { const c = porClave.get(l.id); if (c) sumar(c, l.n); });
    setR(d);
  });
  const escoger = (i: number, clave: string) => {
    const c = porClave.get(clave), duda = r?.dudas[i];
    if (!c || !duda || !r) return;
    const n = c.clase === "s" && Math.abs(duda.n) < 50 ? duda.n * 50 : duda.n;
    sumar(c, n);
    setR({ ...r, dudas: r.dudas.filter((_, j) => j !== i), lineas: [...r.lineas, { id: clave, nombre: c.nombre, n }] });
  };

  const secciones = SECCIONES_BODEGA.map((s) => ({ ...s, cosas: cosas.filter((c) => c.seccion === s.id) })).filter((s) => s.cosas.length > 0);
  const abierta = secciones.find((s) => s.id === seccion);
  const abrir = (id: string) => { setSeccion((s) => (s === id ? "" : id)); setR(null); window.scrollTo({ top: 0 }); };
  const hallados = busca.trim() ? cosas.filter((c) => norm(c.dictado).includes(norm(busca))).slice(0, 12) : [];
  const dictadas = [...new Set(r?.lineas.map((l) => l.id) ?? [])].map((k) => porClave.get(k)).filter((c): c is Cosa => Boolean(c));
  const fichas = (lista: Cosa[]) => lista.map((c) => <Ficha key={c.clave} c={c} van={van[c.clave] ?? 0} tocar={() => sumar(c, c.paso)} menos={() => sumar(c, -c.paso)} />);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex gap-2">
          <input value={busca} onChange={(e) => { setBusca(e.target.value); setR(null); }} placeholder="Buscar" aria-label="Buscar producto" className="l-in min-w-0 flex-1" />
          {disponible && (
            <button type="button" onClick={() => { setR(null); setBusca(""); dictar(); }} className={`flex h-12 shrink-0 items-center gap-2 rounded-[13px] px-4 font-extrabold text-white ${oyendo ? "bg-red-700" : "bg-[#1479c4]"}`}>
              <Microfono />{oyendo ? "Listo" : "Dictar"}
            </button>
          )}
        </div>
        <div role="status">
          {oyendo && <p className="mt-3 rounded-2xl bg-[#e2f1fc] px-4 py-3 text-lg font-bold text-[#13293d]">{oido || "Di, por ejemplo: diez tú y yo surtido y cinco paletas de leche"}</p>}
          {error && !oyendo && <p className="mt-3 rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">{error}</p>}
        </div>
      </div>

      {/* Lo dictado: solo lo que calza, con su foto, y ahí mismo se sube, se baja o se quita. */}
      {r && !oyendo && (
        <section aria-label="Lo que dictaste" className="space-y-3">
          {dictadas.length > 0 && (
            <ul className="l-carta divide-y divide-slate-200 py-1">
              {dictadas.map((c) => (
                <li key={c.clave} className="flex flex-wrap items-center gap-3 py-3">
                  <Foto nombre={c.fotoNombre} url={c.fotoUrl} />
                  <span className="min-w-[150px] flex-1 leading-tight"><b>{c.nombre}</b><br /><span className="text-sm text-slate-500">{c.sub ? `${c.sub}, q` : "Q"}uedan {cuanto(c, c.quedan)}</span></span>
                  <span className="ml-auto"><Contador nombre={c.nombre} valor={van[c.clave] ?? 0} paso={c.paso} cambiar={(n) => poner(c.clave, n)} /></span>
                </li>
              ))}
            </ul>
          )}
          {r.dudas.map((d, i) => (
            <div key={`${d.texto}${i}`}>
              <p className="mb-2 font-bold">{Math.abs(d.n)} {d.texto}: ¿cuál?</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {d.opciones.map((o) => { const c = porClave.get(o.id); return c && <Ficha key={o.id} c={c} van={0} tocar={() => escoger(i, o.id)} menos={() => {}} />; })}
              </div>
            </div>
          ))}
          {r.faltan.map((x, i) => <p key={`${x}${i}`} className="font-bold">No está {x}. <Link href={`/bodega/nuevo-producto?nombre=${encodeURIComponent(x)}`} className="text-[#0f5f9c] underline dark:text-[#8ccbf5]">Agregarlo</Link></p>)}
          {r.lineas.length + r.dudas.length + r.faltan.length === 0 && <p>No entendí. Prueba de nuevo.</p>}
        </section>
      )}

      {!busca.trim() && (
        <div role="group" aria-label="Secciones" className={abierta ? "l-secciones sticky top-[60px] z-[5] -mx-4 flex gap-2 overflow-x-auto px-4 py-2" : "grid grid-cols-2 gap-3 sm:grid-cols-3"}>
          {secciones.map((s) => <button key={s.id} type="button" aria-pressed={abierta?.id === s.id} onClick={() => abrir(s.id)} className={abierta ? "l-sec" : `l-puerta l-puerta-${s.color}`}>{s.nombre}</button>)}
        </div>
      )}
      {busca.trim() ? (
        hallados.length ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{fichas(hallados)}</div>
          : <p>No está <b>{busca.trim()}</b>. <Link href={`/bodega/nuevo-producto?nombre=${encodeURIComponent(busca.trim())}`} className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Agregarlo</Link></p>
      ) : abierta && (
        <section aria-label={abierta.nombre} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {fichas(abierta.cosas)}
          {abierta.id !== "sabor" && <Link href="/bodega/nuevo-producto" className="grid min-h-[150px] place-items-center rounded-[18px] border-2 border-dashed border-slate-300 p-3 text-center font-extrabold text-[#0f5f9c] dark:text-[#8ccbf5]">+ Agregar</Link>}
        </section>
      )}
    </div>
  );
}

function Ficha({ c, van, tocar, menos }: { c: Cosa; van: number; tocar: () => void; menos: () => void }) {
  const foto = fotoProducto(c.fotoNombre, c.fotoUrl);
  return (
    <div className="relative grid">
      <button type="button" onClick={tocar} aria-pressed={van > 0} className="l-tile">
        <span className="grid h-24 w-full place-items-center overflow-hidden" style={{ background: foto?.fondo ?? "#d6ecfb" }}>
          {foto
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={foto.src} alt="" loading="lazy" className={foto.recorte ? "h-[88px] w-auto object-contain" : "h-full w-full object-cover"} />
            : <span className="l-num text-4xl text-[#0f5e9c]">{c.nombre.slice(0, 1)}</span>}
        </span>
        <span className="flex flex-1 flex-col justify-between gap-1 px-3 py-2.5 leading-tight">
          <span className="text-[15px] font-bold">{c.nombre}{c.sub && <span className="block text-sm font-semibold text-slate-500">{c.sub}</span>}</span>
          <span className={`text-sm font-bold ${c.quedan > 0 ? "text-slate-500" : "text-[#8a4a00] dark:text-[#ffc27a]"}`}>{c.quedan > 0 ? `Quedan ${cuanto(c, c.quedan)}` : "No queda"}</span>
        </span>
        {van > 0 && <span className="l-van">{n0(van)}</span>}
      </button>
      {van > 0 && <button type="button" aria-label={`Quitar ${c.nombre}`} onClick={menos} className="l-menos">−</button>}
    </div>
  );
}

/** "12 bolsas y 200 helados": lo elegido, junto por medida. */
export function resumen(cosas: Cosa[], van: Van): string {
  const por = new Map<string, number>();
  for (const c of cosas) { const n = van[c.clave]; if (n) { const k = c.clase === "s" ? "helados" : medida(c.porPack); por.set(k, (por.get(k) ?? 0) + n); } }
  return [...por].map(([k, n]) => `${n0(n)} ${n === 1 ? { bolsas: "bolsa", packs: "pack", unidades: "unidad", helados: "helado" }[k] ?? k : k}`).join(" y ");
}
