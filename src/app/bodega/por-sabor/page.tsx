import Link from "next/link";
import { ubicacionBodegaId } from "@/lib/dominio/ubicaciones";
import { saboresBodega } from "@/lib/dominio/bodega-datos";
import { BOLSA, JUNTA, enBolsas, enTexto } from "@/lib/dominio/bodega-familias";
import { Listo, n0 } from "../Piezas";
import SepararPaleta from "./SepararPaleta";
import Apartado from "./Apartado";

export const dynamic = "force-dynamic";

/** Tú y Yo y paletas: lo que falta ordenar, lo que se dejó aparte de cada sabor y las bolsas surtidas. */
export default async function PorSaborPage({ searchParams }: { searchParams: Promise<{ f?: string; ok?: string }> }) {
  const { f, ok } = await searchParams;
  const bodegaId = await ubicacionBodegaId();
  if (!bodegaId) return null;
  const { grupos, porSeparar, otros } = await saboresBodega(bodegaId);
  const g = grupos.find((x) => x.familia === f) ?? grupos[0];
  const con = g.sabores.filter((s) => s.cantidad !== 0 || s.reserva !== 0), sin = g.sabores.filter((s) => s.cantidad + s.reserva < BOLSA), junta = con.filter((s) => s.cantidad + s.reserva >= JUNTA * BOLSA);
  const aparte = con.reduce((s, x) => s + x.cantidad + x.reserva, 0), { bolsas: quedan } = enBolsas(g.porOrdenar);

  return (
    <div>
      {ok && <Listo>{ok === "todo" ? "Listo, no queda nada por ordenar." : "Listo, quedó ordenado."}</Listo>}
      <h1>Por sabor</h1>
      <nav aria-label="Tipo de helado" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {grupos.map((x) => <Link key={x.familia} href={`/bodega/por-sabor?f=${x.familia}`} aria-current={x.familia === g.familia ? "page" : undefined} className={`l-sec grid place-items-center ${x.familia === g.familia ? "!border-[#13293d] !bg-[#13293d] !text-white" : ""}`}>{x.nombre}</Link>)}
      </nav>

      <section className="l-carta mt-4">
        <p className="font-bold text-slate-500">Por ordenar</p>
        <p className="l-num text-3xl leading-tight text-[#1479c4]">{g.porOrdenar > 0 ? enTexto(g.porOrdenar) : "Nada"}</p>
        {g.porOrdenar > 0 && <Link href={`/bodega/por-sabor/ordenar?f=${g.familia}`} className="l-b mt-3">{quedan > 0 ? "Ordenar" : "Ver los sueltos"}</Link>}
      </section>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="l-carta"><p className="font-bold text-slate-500">Surtidas</p><p className="l-num text-3xl leading-tight">{n0(g.bolsas)}</p><p className="text-sm text-slate-500">bolsas</p></div>
        <div className="l-carta"><p className="font-bold text-slate-500">Aparte, por sabor</p><p className="l-num text-3xl leading-tight">{n0(enBolsas(Math.max(0, aparte)).bolsas)}</p><p className="text-sm text-slate-500">bolsas</p></div>
      </div>

      {(sin.length > 0 || junta.length > 0) && (
        <div className="mt-4 space-y-2 rounded-2xl bg-[#ffe2bd] px-4 py-3 text-[#5a3000]">
          {sin.length > 0 && <p><b>Falta dejar aparte:</b> {sin.map((s) => s.nombre).join(", ").toLowerCase()}.</p>}
          {junta.length > 0 && <p><b>Se está juntando:</b> {junta.map((s) => `${s.nombre.toLowerCase()} (${n0(enBolsas(s.cantidad + s.reserva).bolsas)} bolsas)`).join(", ")}. Conviene surtirlo.</p>}
        </div>
      )}

      {con.length > 0 && (
        <section className="mt-5">
          <h2 className="text-xl">Aparte, por sabor</h2>
          <p className="text-slate-500">Toca un sabor para sellarlo o pasarlo a surtir.</p>
          <ul className="l-carta mt-2 divide-y divide-slate-200 py-1">{con.map((s) => <Apartado key={s.id} s={s} />)}</ul>
        </section>
      )}

      {g.familia !== "tuyyo" && porSeparar.length > 0 && (
        <section className="mt-6">
          <h2 className="text-xl">Falta decir de qué son</h2>
          <p className="mb-2 text-slate-500">Estas paletas quedaron anotadas sin decir si son de leche o de agua.</p>
          <ul className="l-carta divide-y divide-slate-200 py-1">{porSeparar.map((s) => <SepararPaleta key={s.id} {...s} />)}</ul>
        </section>
      )}
      {otros.length > 0 && (
        <details className="l-mas l-carta mt-3"><summary>Otros sabores ({otros.length})</summary>
          <ul className="mt-2 space-y-1">{otros.map((s) => <li key={s.id} className="flex justify-between gap-3"><span>{s.nombre}</span><b>{n0(s.cantidad)}</b></li>)}</ul>
        </details>
      )}
      <Link href="/bodega/contar" className="mt-4 block py-2 text-center font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Contar o corregir</Link>
    </div>
  );
}
