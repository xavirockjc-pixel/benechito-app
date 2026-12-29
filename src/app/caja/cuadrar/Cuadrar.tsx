"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { MEDIOS_CUADRE, cruces, medioTxt, pagoCambiado, porProducto, type VentaDia } from "@/lib/dominio/cuadrar-dia";
import type { DatosCuadre, ProdCuadre } from "@/lib/dominio/cuadrar-dia-datos";
import { buscarProductos } from "@/lib/dominio/voz-local";
import { anotarMerma, borrarViejos, confirmarPagos, guardarConteoDia, marcarPago, noEraLaMisma, type Hecho } from "./actions";
import HojaVenta, { type Pedido } from "./HojaVenta";
import Pasar from "./Pasar";
import { Foto, decir, horaDe, leerNota, precioDe } from "./piezas";

export type Vista = "inicio" | "plata" | "contar" | "ventas" | "pasar";
const digitos = (t: string) => t.replace(/\D/g, "").slice(0, 9), puntos = (t: string) => (t ? Number(t).toLocaleString("es-CL") : "");
const enlace = "py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]";
const DIA = new Intl.DateTimeFormat("es-CL", { weekday: "long", day: "numeric", timeZone: "America/Santiago" });
/** AAAA-MM-DD en Chile, y sin zona: el teléfono del local está en Chile. */
const fechaDe = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });

/** Lo que se va contando queda en este teléfono: se puede salir y volver. `en` es cuándo se contó. */
type Cuenta = { ef: string; maq: string; plataEn: number; cuenta: Record<string, { n: string; en: number }> };
const NADA: Cuenta = { ef: "", maq: "", plataEn: 0, cuenta: {} };

export default function Cuadrar({ datos: d, vista }: { datos: DatosCuadre; vista: Vista }) {
  const guarda = `cuadrar:${d.caja.id}`, res = useRef<HTMLDivElement>(null);
  const [c, setC] = useState<Cuenta>(NADA), [ve, setVe] = useState(false), [pedido, setPedido] = useState<Pedido | null>(null), [aviso, setAviso] = useState("");
  const [noFue, setNoFue] = useState<string[]>([]), [va, partir] = useTransition(), [error, setError] = useState("");
  useEffect(() => { const t = setTimeout(() => { try { const x = JSON.parse(localStorage.getItem(guarda) ?? "null") as Cuenta | null; if (x?.cuenta) { setC(x); setVe(x.plataEn > 0); } } catch { /* sin memoria: se cuenta de nuevo */ } }, 0); return () => clearTimeout(t); }, [guarda]);
  const guardar = (x: Cuenta) => { setC(x); try { localStorage.setItem(guarda, JSON.stringify(x)); } catch { /* sigue igual */ } };
  const hacer = (f: () => Promise<Hecho>, bien = "") => partir(async () => { setError(""); setAviso(""); try { const r = await f(); if (r.ok) setAviso(r.aviso ?? bien); else setError(r.error); } catch { setError("No hay conexión. Espera un poco y toca de nuevo."); } });

  const cs = useMemo(() => cruces(d.apuntes, d.ventas, d.usadas, leerNota(d.productos)), [d]);
  const prod = (id: string) => d.productos.find((p) => p.id === id);
  const rayas = porProducto(d.apuntes.filter((a) => a.tipo === "raya")).map((g) => ({ id: g.id, n: g.rayas.length })), nNotas = d.apuntes.length - rayas.reduce((s, r) => s + r.n, 0);
  const pendiente = [rayas.length > 0 ? decir(rayas, d.productos) : "", nNotas > 0 ? `${nNotas} ${nNotas === 1 ? "nota" : "notas"}` : ""].filter(Boolean).join(" y ");
  const aqui = (v: Vista) => `/caja/cuadrar?${v === "inicio" ? "" : `v=${v}&`}caja=${d.caja.id}`;

  // Plata: lo contado contra lo anotado. Si después de contar hubo ventas, hay que contar de nuevo.
  const despues = (en: number) => d.ventas.filter((v) => !v.faltaba && new Date(v.hora).getTime() > en);
  const contada = ve && c.ef !== "" && c.maq !== "", vieja = contada && despues(c.plataEn).length > 0, lista = contada && !vieja;
  const difEf = lista ? Number(c.ef) - d.plata.esperado : 0, difMaq = lista ? Number(c.maq) - d.plata.debito : 0;
  const calzaPlata = lista && difEf === 0 && difMaq === 0;

  // Stock: lo contado contra lo que debería quedar, sumando lo que se vendió después de contarlo.
  const vendioDespues = (id: string, en: number) => despues(en).reduce((s, v) => s + v.items.reduce((t, i) => t + (i.id === id ? i.n : 0), 0), 0);
  const dif = (p: ProdCuadre) => { const x = c.cuenta[p.id]; return !x || x.n === "" || !p.contado ? null : Number(x.n) - (p.queda + vendioDespues(p.id, x.en)); };
  const sinAnotar = d.caja.cierre ? [] : d.productos.flatMap((p) => { const n = dif(p) ?? 0; return n < 0 ? [{ id: p.id, n: -n, monto: precioDe(p, -n) }] : []; });
  const primero = [...d.top].sort((a, b) => (d.veces[b] ?? 0) - (d.veces[a] ?? 0)).slice(0, 2).filter((id) => prod(id));

  const props = { d, hacer, va, aqui, abrir: setPedido };
  const titulos: Record<Vista, string> = { inicio: "Cuadrar el día", plata: "La plata y la máquina", contar: "Contar lo que queda", ventas: "Ventas con hora", pasar: "Agregar lo apuntado" };

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-3"><h1>{titulos[vista]}</h1><Link href={vista === "inicio" ? "/caja" : aqui("inicio")} className={`shrink-0 ${enlace}`}>Volver</Link></div>
      {vista === "inicio" && d.cajas.length > 1 && (
        <nav aria-label="De qué día" className="grid grid-cols-2 gap-2">
          {d.cajas.map((x) => <Link key={x.id} href={`/caja/cuadrar?caja=${x.id}`} aria-current={x.id === d.caja.id ? "true" : undefined} className={`l-op grid place-items-center text-center leading-tight ${x.id === d.caja.id ? "!border-[#1479c4] !bg-[#e2f1fc] !text-[#0d4f84]" : ""}`}>{x.cierre ? `La cerrada del ${DIA.format(new Date(x.apertura))}` : "La caja de hoy"}</Link>)}
        </nav>
      )}
      {aviso && <p role="status" className="l-ok font-bold">✓ {aviso}</p>}
      {error && <p role="alert" className="rounded-2xl bg-red-100 px-4 py-3 font-bold text-red-800">{error}</p>}

      {vista === "inicio" && <>
        {pendiente && <section className="l-av space-y-3"><div><h2 className="text-xl">Te falta agregar {pendiente}</h2><p>{cs.length > 0 ? "Revisa primero: puede que algo ya esté en las ventas." : "Quedó apuntado y todavía no está en las ventas."}</p></div><Link href={aqui("pasar")} className="l-b">Agregar ahora</Link></section>}
        <section className={calzaPlata ? "l-ok" : "l-carta"}>
          <h2 className="text-xl">{calzaPlata ? "La plata calza" : "Vendido en la app"}</h2>
          <p className="l-num text-[38px] leading-tight">{fmtCLP(d.plata.total)}</p>
          <p className={calzaPlata ? "" : "text-slate-500"}>{d.ventas.length} {d.ventas.length === 1 ? "venta" : "ventas"}. Efectivo {fmtCLP(d.plata.efectivo)}, débito {fmtCLP(d.plata.debito)}{d.plata.transferencia > 0 ? `, transferencia ${fmtCLP(d.plata.transferencia)}` : ""}.</p>
        </section>
        <Camino href={aqui("plata")} fondo="#9fdcb4" icono="plata" t="La plata y la máquina" s={vieja ? "Hubo ventas después de contar. Cuenta de nuevo." : !lista ? "Empieza por aquí. Si calza, terminaste." : calzaPlata ? "Todo calza" : difMaq !== 0 ? `La máquina no calza por ${fmtCLP(Math.abs(difMaq))}` : difEf > 0 ? `Sobran ${fmtCLP(difEf)} en efectivo` : `Faltan ${fmtCLP(-difEf)} en efectivo`} />
        {!d.caja.cierre && <Camino href={aqui("contar")} fondo="#8fcaf3" icono="contar" t="Contar lo que queda" s={sinAnotar.length > 0 ? `Quizás faltó anotar ${decir(sinAnotar, d.productos)}` : "Cuentas un producto y te digo si falta una venta."} />}
        <Camino href={aqui("ventas")} fondo="#f7c078" icono="hora" t="Ventas con hora" s="Si un pago quedó mal, se corrige aquí." />
        {!d.caja.cierre && <Camino href="/caja/apuntar" fondo="#c9d3dc" icono="tachar" t="Mucha gente" s="Tacha o dicta rápido, y lo agregas después." />}
        <Arreglado {...props} />
        {d.viejos > 0 && <p className="text-sm text-slate-500">Hay {d.viejos} {d.viejos === 1 ? "apunte" : "apuntes"} de otros días que ya no se pueden agregar. <button type="button" disabled={va} onClick={() => hacer(borrarViejos, "Borrados.")} className="font-bold underline">Borrarlos</button></p>}
      </>}

      {vista === "plata" && <>
        <form className="l-carta space-y-4" onSubmit={(e) => { e.preventDefault(); if (c.ef === "" || c.maq === "") return; guardar({ ...c, plataEn: Date.now() }); setVe(true); setNoFue([]); setTimeout(() => res.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 60); }}>
          <label className="block font-bold">¿Cuánto efectivo hay en el cajón?
            <span className="block text-sm font-normal text-slate-500">Cuenta todo, con los {fmtCLP(d.plata.fondo)} del inicio, y suma lo que guardaste aparte. La app descuenta el inicio sola. Sin la plata de Caja Vecina.</span>
            <input inputMode="numeric" autoComplete="off" placeholder="0" value={puntos(c.ef)} onChange={(e) => { guardar({ ...c, ef: digitos(e.target.value), plataEn: 0 }); setVe(false); }} className="l-in l-num mt-2 !text-3xl" /></label>
          <label className="block font-bold">¿Cuánto suma la máquina de tarjetas?
            <input inputMode="numeric" autoComplete="off" placeholder="0" value={puntos(c.maq)} onChange={(e) => { guardar({ ...c, maq: digitos(e.target.value), plataEn: 0 }); setVe(false); }} className="l-in l-num mt-2 !text-3xl" /></label>
          <button type="submit" disabled={c.ef === "" || c.maq === ""} className="l-b text-lg">Ver si calza</button>
        </form>
        <div ref={res} className="scroll-mt-32 space-y-4">
          {vieja && <section className="l-av"><h2 className="text-xl">Cuenta de nuevo</h2><p>Hubo ventas después de que contaste, así que ese monto ya no sirve.</p></section>}
          {lista && <Resultado {...props} difEf={difEf} difMaq={difMaq} noFue={noFue} no={(id) => setNoFue((xs) => [...xs, id])} pendiente={pendiente} hayCruces={cs.length > 0}
            valePend={nNotas > 0 ? null : rayas.reduce((s, r) => s + precioDe(prod(r.id), r.n), 0)} sinAnotar={sinAnotar} primero={primero.map((id) => prod(id)!.nombre)} />}
        </div>
      </>}

      {vista === "contar" && !d.caja.cierre && <Contar {...props} cuenta={c.cuenta} poner={(id, n) => guardar({ ...c, cuenta: { ...c.cuenta, [id]: { n, en: Date.now() } } })} dif={dif} debe={(p) => p.queda + vendioDespues(p.id, c.cuenta[p.id]?.en ?? Date.now())} primero={primero} pendiente={pendiente}
        guardarConteo={() => { const xs = Object.entries(c.cuenta).filter(([id, x]) => x.n !== "" && prod(id)).map(([id, x]) => ({ id, cantidad: Math.max(0, Number(x.n) - vendioDespues(id, x.en)) })); hacer(async () => { const r = await guardarConteoDia(xs); if (r.ok) guardar({ ...c, cuenta: {} }); return r; }); }} />}
      {vista === "contar" && d.caja.cierre && <p className="l-carta">El stock se cuenta con la caja de hoy.</p>}

      {vista === "ventas" && <Ventas {...props} />}
      {vista === "pasar" && <><Pasar apuntes={d.apuntes} ventas={d.ventas} usadas={d.usadas} productos={d.productos} abrir={setPedido} />{!d.caja.cierre && <Link href="/caja/apuntar" className="l-g">Seguir apuntando</Link>}</>}

      {pedido && <HojaVenta caja={d.caja.id} dia={fechaDe(d.caja.apertura)} productos={d.productos} agregadas={d.ventas.filter((v) => v.faltaba)} pedido={pedido} cerrar={() => setPedido(null)} listo={(t) => { setPedido(null); setError(""); setAviso(t); }} />}
    </div>
  );
}

type Comun = { d: DatosCuadre; hacer: (f: () => Promise<Hecho>, bien?: string) => void; va: boolean; aqui: (v: Vista) => string; abrir: (p: Pedido) => void };

const ICONOS = {
  plata: <><path d="M3 9h26v15H3z" fill="#1c8a4a" /><circle cx="16" cy="16.500" r="4.500" fill="#dff4e6" /></>,
  contar: <><path d="M5 11 16 5l11 6v12l-11 6-11-6z" fill="#1479c4" /><path d="m5 11 11 6 11-6M16 17v12" stroke="#fff" strokeWidth="2" fill="none" /></>,
  hora: <><circle cx="16" cy="16" r="12" fill="#c25f0c" /><path d="M16 9v7l5 3" stroke="#fff" strokeWidth="2.600" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>,
  tachar: <path d="M7 6v20M13 6v20M19 6v20M25 6v20M3 23 29 9" stroke="#13293d" strokeWidth="2.800" strokeLinecap="round" />,
};
function Camino({ href, fondo, icono, t, s }: { href: string; fondo: string; icono: keyof typeof ICONOS; t: string; s: string }) {
  return <Link href={href} className="l-camino" style={{ background: fondo }}><svg viewBox="0 0 32 32" aria-hidden="true">{ICONOS[icono]}</svg><span className="min-w-0"><b>{t}</b>{s}</span></Link>;
}
const queLleva = (v: VentaDia) => v.items.map((i) => `${i.n > 1 ? `${i.n} ` : ""}${i.nombre}`).join(", ") || "Sin detalle";

function Resultado({ d, hacer, va, aqui, abrir, difEf, difMaq, noFue, no, pendiente, hayCruces, valePend, sinAnotar, primero }: Comun & { difEf: number; difMaq: number; noFue: string[]; no: (id: string) => void; pendiente: string; hayCruces: boolean; valePend: number | null; sinAnotar: { id: string; n: number; monto: number }[]; primero: string[] }) {
  if (difEf === 0 && difMaq === 0) return <section className="l-ok"><h2 className="text-xl">La plata calza</h2><p>Lo del cajón y lo de la máquina es lo mismo que está anotado.</p></section>;
  const k = pagoCambiado(difMaq, d.ventas.filter((v) => !noFue.includes(v.id))), hay = k.ventas.length > 0;
  // Si el pago de arriba es el cambiado, el efectivo se mueve lo mismo.
  const ef = hay ? difEf + difMaq : difEf, si = hay ? "Arreglando eso, " : "", vale = sinAnotar.reduce((s, x) => s + x.monto, 0);
  const T = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  return <>
    {difMaq !== 0 && (
      <section className="l-av space-y-3">
        <h2 className="text-xl">La máquina tiene {fmtCLP(Math.abs(difMaq))} {difMaq > 0 ? "más" : "menos"} que la app</h2>
        {hay ? <>
          <p>{k.ventas.length === 1 ? `Esta venta es justo de ese monto y quedó en ${medioTxt(k.de)}. ¿Fue con ${medioTxt(k.a)}?` : `Estas ventas son justo de ese monto y quedaron en ${medioTxt(k.de)}. ¿Alguna fue con ${medioTxt(k.a)}?`}</p>
          {k.ventas.map((v) => (
            <div key={v.id} className="l-carta space-y-3">
              <div className="flex items-center gap-3"><Foto p={d.productos.find((p) => p.id === v.items[0]?.id)} /><span className="min-w-0 flex-1"><b className="leading-tight">{queLleva(v)}</b><br /><span className="text-sm text-slate-500">A las {horaDe(v.hora)}, anotada en {medioTxt(v.medio)}</span></span><b className="l-num text-xl">{fmtCLP(v.total)}</b></div>
              <div className="grid grid-cols-2 gap-2"><button type="button" disabled={va} className="l-b !px-1" onClick={() => hacer(() => marcarPago(v.id, k.a), "Quedó marcado. Falta la clave del dueño.")}>Sí, fue {medioTxt(k.a)}</button><button type="button" className="l-g" onClick={() => no(v.id)}>No</button></div>
            </div>
          ))}
        </> : difMaq > 0 ? <>
          <p>Ninguna venta en efectivo calza con ese monto. Puede ser una venta con débito que no se anotó: mírala en el historial de la máquina, con su hora.</p>
          <button type="button" className="l-b" onClick={() => abrir({ titulo: "Agregar la venta que faltó", lineas: [], medio: "debito", monto: difMaq })}>Agregar una venta con débito</button>
        </> : <>
          <p>Puede ser una venta anotada con débito que se pagó de otra forma. Búscala con su hora.</p>
          <Link href={aqui("ventas")} className="l-b">Ver las ventas con hora</Link>
        </>}
      </section>
    )}
    {ef > 0 && (pendiente ? (
      <section className="l-av space-y-3"><h2 className="text-xl">{T(`${si}sobran ${fmtCLP(ef)} en efectivo`)}</h2><p>Quedó apuntado {pendiente} y falta en las ventas.{valePend !== null && !hayCruces ? ` A precio de lista son ${fmtCLP(valePend)}${valePend === ef ? ": calza justo." : "."}` : ""} {valePend === ef && !hayCruces ? "" : "Agrégalo primero y después vemos el resto."}</p><Link href={aqui("pasar")} className="l-b">Agregar ahora</Link></section>
    ) : (
      <section className="l-av space-y-3"><h2 className="text-xl">{T(`${si}sobran ${fmtCLP(ef)} en efectivo`)}</h2>
        <p>{sinAnotar.length > 0 && vale === ef ? `Contando, faltan ${decir(sinAnotar, d.productos)}. A precio de lista son ${fmtCLP(ef)}: calza justo.` : `Lo más probable es que faltó anotar una venta.${!d.caja.cierre && primero.length > 0 ? ` Cuenta primero ${primero.join(" y ")}, lo que más se vende.` : ""}`}</p>
        {!d.caja.cierre && <Link href={aqui("contar")} className="l-b">{sinAnotar.length > 0 ? "Ver y agregar" : "Contar lo que queda"}</Link>}
        <button type="button" className="l-g" onClick={() => abrir({ titulo: "Agregar la venta que faltó", lineas: [], medio: "efectivo", monto: ef })}>Ya sé cuál es: agregarla</button></section>
    ))}
    {ef < 0 && <section className="l-av space-y-3"><h2 className="text-xl">{T(`${si}faltan ${fmtCLP(-ef)} en efectivo`)}</h2><p>Cuenta otra vez el cajón antes de seguir. Si es lo mismo, puede ser un vuelto, plata que salió sin anotar, o una venta con débito o transferencia que quedó en efectivo.</p><Link href={aqui("ventas")} className="l-g">Ver las ventas con hora</Link></section>}
  </>;
}

function Contar({ d, hacer, va, aqui, abrir, cuenta, poner, dif, debe, primero, pendiente, guardarConteo }: Comun & { cuenta: Cuenta["cuenta"]; poner: (id: string, n: string) => void; dif: (p: ProdCuadre) => number | null; debe: (p: ProdCuadre) => number; primero: string[]; pendiente: string; guardarConteo: () => void }) {
  const [busca, setBusca] = useState(""), [mas, setMas] = useState<string[]>([]);
  const deHoy = Object.keys(d.vendidos).sort((a, b) => (d.veces[b] ?? 0) - (d.veces[a] ?? 0));
  const filas = [...new Set([...primero, ...deHoy, ...d.top, ...Object.keys(cuenta), ...mas])].map((id) => d.productos.find((p) => p.id === id)).filter((p): p is ProdCuadre => Boolean(p && !p.promo));
  const hallados = busca.trim() ? buscarProductos(busca, d.productos).filter((p) => !p.promo && !filas.includes(p)).slice(0, 5) : [];
  const contados = filas.filter((p) => (cuenta[p.id]?.n ?? "") !== ""), raros = contados.filter((p) => (dif(p) ?? 0) !== 0).length;
  return <>
    <p className="text-slate-500">Escribe cuántos quedan. No hace falta contarlos todos: parte por lo que más se vende.</p>
    {pendiente && <section className="l-av space-y-3"><div><h2 className="text-xl">Primero agrega lo apuntado</h2><p>Falta pasar {pendiente}. Sin eso el conteo no va a calzar.</p></div><Link href={aqui("pasar")} className="l-b">Agregar ahora</Link></section>}
    <section className="l-carta">
      <ul className="divide-y divide-slate-200">
        {filas.map((p) => { const x = dif(p), n = cuenta[p.id]?.n ?? "", v = d.vendidos[p.id] ?? 0; return (
          <li key={p.id} className="space-y-2.5 py-3">
            <label className="flex items-center gap-3"><Foto p={p} /><span className="min-w-0 flex-1"><b className="leading-tight">{p.nombre}</b><br /><span className="text-sm text-slate-500">{/graniz/i.test(p.nombre) ? "Cuenta los vasos. " : ""}{v > 0 ? `${v} ${v === 1 ? "vendido" : "vendidos"} hoy en la app` : "Hoy sin ventas"}</span>{primero.includes(p.id) && <><br /><span className="l-tag">Cuenta primero</span></>}</span>
              <input inputMode="numeric" autoComplete="off" placeholder="?" aria-label={`Cuántos quedan de ${p.nombre}`} value={n} onChange={(e) => poner(p.id, digitos(e.target.value).slice(0, 6))} className="l-in l-num !w-24 shrink-0 !px-2 text-center text-xl" /></label>
            {n !== "" && !p.contado && <p className="l-ok">Es el primer conteo, así que de aquí se parte. Desde el próximo te digo si falta algo.</p>}
            {x === 0 && <p className="l-ok"><b>Calza.</b> {v > 0 ? `Con los ${v} vendidos hoy, deberían` : "Deberían"} quedar {debe(p)}.</p>}
            {x !== null && x > 0 && <div className="l-av"><h3 className="text-lg font-extrabold">{x === 1 ? "Queda 1" : `Quedan ${x}`} de más</h3><p>Deberían quedar {debe(p)}. Cuéntalo otra vez. Si está bien, puede que una venta se anotó dos veces o que llegó mercadería sin anotar.</p></div>}
            {x !== null && x < 0 && <div className="l-av space-y-2.5"><div><h3 className="text-lg font-extrabold">{x === -1 ? "Falta 1: quizás no se anotó" : `Faltan ${-x}: quizás no se anotaron`}</h3><p>{v > 0 ? `Con los ${v} vendidos hoy, deberían` : "Deberían"} quedar {debe(p)}. También puede ser un error al contar.</p></div>
              <button type="button" className="l-b" onClick={() => abrir({ titulo: "Agregar la venta que faltó", lineas: [{ id: p.id, n: -x }] })}>Sí, faltó anotar {-x}</button>
              <button type="button" disabled={va} className="l-g" onClick={() => hacer(() => anotarMerma(p.id, -x), "Anotado: se regaló o se echó a perder.")}>Se regaló o se echó a perder</button></div>}
          </li>); })}
      </ul>
      <label className="mt-2 block font-bold">Contar otro<input value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" placeholder="Escribe el producto" className="l-in mt-1" /></label>
      {hallados.map((p) => <button key={p.id} type="button" onClick={() => { setMas((xs) => [...xs, p.id]); setBusca(""); }} className="l-op mt-2 flex w-full items-center gap-2 text-left"><Foto p={p} chica />{p.nombre}</button>)}
    </section>
    {contados.length > 0 && <div className="space-y-2"><button type="button" disabled={va} onClick={guardarConteo} className="l-b text-lg">{va ? "Guardando…" : `Guardar el conteo de ${contados.length}`}</button>{raros > 0 && <p className="text-center text-sm text-slate-500">{raros === 1 ? "Hay 1 que no calza" : `Hay ${raros} que no calzan`}: el stock va a quedar en lo que contaste.</p>}</div>}
  </>;
}

function Ventas({ d, hacer, va, abrir }: Comun) {
  const [busca, setBusca] = useState(""), [cual, setCual] = useState("");
  const vs = d.ventas.filter((v) => String(v.total).startsWith(busca));
  return <>
    <section className="l-carta"><p className="flex items-center justify-between gap-3"><span className="font-bold">Vendido en la app</span><b className="l-num text-2xl">{fmtCLP(d.plata.total)}</b></p><p className="text-sm text-slate-500">Efectivo {fmtCLP(d.plata.efectivo)}, débito {fmtCLP(d.plata.debito)}{d.plata.transferencia > 0 ? `, transferencia ${fmtCLP(d.plata.transferencia)}` : ""}</p></section>
    <section className="l-carta">
      <p>Si un pago quedó mal, toca cómo se pagó y cámbialo.</p>
      <label className="mt-3 block text-sm font-bold">Buscar por monto<input inputMode="numeric" value={puntos(busca)} onChange={(e) => setBusca(digitos(e.target.value))} autoComplete="off" placeholder="Ej: 3.500" className="l-in mt-1" /></label>
      <ul className="mt-2 divide-y divide-slate-200">
        {vs.map((v) => (
          <li key={v.id} className="py-3">
            <div className="flex items-center gap-3"><Foto p={d.productos.find((p) => p.id === v.items[0]?.id)} chica /><span className="min-w-0 flex-1"><b className="l-num text-lg">{fmtCLP(v.total)}</b> <span className="text-sm text-slate-500">{horaDe(v.hora)}</span>{v.faltaba && <> <span className="l-tag">agregada</span></>}<br /><span className="leading-tight">{queLleva(v)}</span></span>
              <button type="button" disabled={!v.unPago} aria-expanded={cual === v.id} aria-label={`Cómo se pagó: ${medioTxt(v.medio)}`} onClick={() => setCual(cual === v.id ? "" : v.id)} className="l-op shrink-0 text-sm capitalize">{medioTxt(v.medio)}</button></div>
            {v.antes && <p className="mt-1 text-sm font-bold text-[#8a4b00] dark:text-[#ffd9a6]">Estaba en {medioTxt(v.antes)}. Falta la clave del dueño.</p>}
            {cual === v.id && <div role="group" aria-label="Cambiar el pago" className="mt-2 grid grid-cols-3 gap-2">{MEDIOS_CUADRE.map(([m, t]) => <button key={m} type="button" disabled={va} aria-pressed={v.medio === m} onClick={() => { setCual(""); if (m !== v.medio) hacer(() => marcarPago(v.id, m), m === v.antes ? "Quedó como estaba." : "Quedó marcado. Falta la clave del dueño."); }} className="l-op !px-0 text-[13.5px]">{t}</button>)}</div>}
          </li>
        ))}
      </ul>
      {vs.length === 0 && <p className="py-3 text-slate-500">{busca ? "No hay ninguna de ese monto en la app." : "Todavía no hay ventas."}</p>}
      <button type="button" className="l-b mt-2" onClick={() => abrir({ titulo: "Agregar la venta que faltó", lineas: [], ...(busca && vs.length === 0 ? { monto: Number(busca) } : {}) })}>Agregar una que faltó</button>
    </section>
  </>;
}

function Arreglado({ d, hacer, va }: Comun) {
  const [pin, setPin] = useState("");
  const marcados = d.ventas.filter((v) => v.antes), agregadas = d.ventas.filter((v) => v.faltaba);
  const iguales = [...new Set(d.iguales.map((a) => a.ventaId))].map((id) => d.iguales.filter((a) => a.ventaId === id));
  if (marcados.length + agregadas.length + iguales.length === 0) return null;
  return (
    <section className="l-carta">
      <h2 className="text-xl">Lo que arreglaste</h2>
      <ul className="mt-1 divide-y divide-slate-200">
        {marcados.map((v) => <li key={v.id} className="flex items-center justify-between gap-3 py-2.5"><span><b>{queLleva(v)}, {fmtCLP(v.total)}</b><br /><span className="text-sm text-slate-500">Estaba en {medioTxt(v.antes!)} y fue con {medioTxt(v.medio)}</span></span><button type="button" disabled={va} onClick={() => hacer(() => marcarPago(v.id, v.antes!), "Quedó como estaba.")} className={`shrink-0 ${enlace}`}>Deshacer</button></li>)}
        {agregadas.map((v) => <li key={v.id} className="py-2.5"><b>{queLleva(v)}, {fmtCLP(v.total)}</b><br /><span className="text-sm text-slate-500">Agregada después, {medioTxt(v.medio)}</span></li>)}
        {iguales.map((g) => <li key={g[0].id} className="flex items-center justify-between gap-3 py-2.5"><span><b>{g[0].tipo === "nota" ? g[0].texto : decir(porProducto(g).map((x) => ({ id: x.id, n: x.rayas.length })), d.productos)}</b><br /><span className="text-sm text-slate-500">Ya estaba, no se sumó otra vez</span></span><button type="button" disabled={va} onClick={() => hacer(() => noEraLaMisma(g.map((a) => a.id)), "Volvió a lo apuntado.")} className={`shrink-0 ${enlace}`}>Deshacer</button></li>)}
      </ul>
      {agregadas.length > 0 && <p className="mt-1 text-sm text-slate-500">Si una agregada está mal, se anula en Ventas y comprobantes, con la clave del dueño.</p>}
      {marcados.length > 0 && (
        <form className="mt-3 border-t border-slate-200 pt-3" onSubmit={(e) => { e.preventDefault(); hacer(async () => { const r = await confirmarPagos(d.caja.id, pin); if (r.ok) setPin(""); return r; }); }}>
          <label className="block font-bold">Clave del dueño, para confirmar {marcados.length === 1 ? "el pago" : `los ${marcados.length} pagos`}
            <span className="mt-1 flex gap-2"><input type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className="l-in text-center tracking-widest" /><button type="submit" disabled={va || pin.length < 4} className="l-b !w-auto shrink-0">Confirmar</button></span></label>
        </form>
      )}
    </section>
  );
}
