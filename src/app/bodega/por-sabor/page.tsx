import Link from "next/link";
import { ubicacionBodegaId } from "@/lib/dominio/ubicaciones";
import { saboresBodega } from "@/lib/dominio/bodega-datos";
import { enBolsas } from "@/lib/dominio/bodega-familias";
import { Listo, n0 } from "../Piezas";
import SepararPaleta from "./SepararPaleta";

export const dynamic = "force-dynamic";

/** Los helados de un solo sabor, aparte de las bolsas surtidas. */
export default async function PorSaborPage({ searchParams }: { searchParams: Promise<{ f?: string; ok?: string }> }) {
  const { f, ok } = await searchParams;
  const bodegaId = await ubicacionBodegaId();
  if (!bodegaId) return null;
  const { grupos, porSeparar, otros } = await saboresBodega(bodegaId);
  const g = grupos.find((x) => x.familia === f) ?? grupos[0];
  const con = g.sabores.filter((s) => s.cantidad !== 0), sin = g.sabores.filter((s) => s.cantidad === 0), total = con.reduce((s, x) => s + x.cantidad, 0);
  const armadas = Number(ok) || 0;

  return (
    <div>
      {armadas > 0 && <Listo>Listo. {armadas === 1 ? "1 bolsa surtida más" : `${n0(armadas)} bolsas surtidas más`}.</Listo>}
      <h1>Por sabor</h1>
      <nav aria-label="Tipo de helado" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {grupos.map((x) => <Link key={x.familia} href={`/bodega/por-sabor?f=${x.familia}`} aria-current={x.familia === g.familia ? "page" : undefined} className={`l-sec grid place-items-center ${x.familia === g.familia ? "!border-[#13293d] !bg-[#13293d] !text-white" : ""}`}>{x.nombre}</Link>)}
      </nav>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="l-carta"><p className="font-bold text-slate-500">De un solo sabor</p><p className="l-num text-3xl leading-tight text-[#1479c4]">{n0(total)}</p><p className="text-sm text-slate-500">helados</p></div>
        <div className="l-carta"><p className="font-bold text-slate-500">Ya surtidas</p><p className="l-num text-3xl leading-tight text-[#1479c4]">{n0(g.bolsas)}</p><p className="text-sm text-slate-500">bolsas de 50</p></div>
      </div>
      {total > 0 && <Link href={`/bodega/por-sabor/armar?f=${g.familia}`} className="l-b mt-4">Armar surtidas</Link>}

      {con.length > 0 ? (
        <ul className="l-carta mt-4 divide-y divide-slate-200 py-1">
          {con.map((s) => {
            const { bolsas, resto } = enBolsas(Math.max(0, s.cantidad));
            return (
              <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0 leading-tight"><b>{s.nombre}</b><br /><span className="text-sm text-slate-500">{bolsas > 0 ? `${n0(bolsas)} ${bolsas === 1 ? "bolsa" : "bolsas"}${resto ? ` y ${resto} sueltos` : ""}` : "Menos de una bolsa"}</span></span>
                <b className={`l-num text-2xl ${s.cantidad < 0 ? "text-red-700" : ""}`}>{n0(s.cantidad)}</b>
              </li>
            );
          })}
        </ul>
      ) : <p className="l-carta mt-4 text-center font-bold">No hay helados por sabor de {g.nombre}.</p>}
      {sin.length > 0 && <details className="l-mas l-carta mt-3"><summary>Sin stock ({sin.length})</summary><p className="mt-2 text-slate-500">{sin.map((s) => s.nombre).join(", ")}</p></details>}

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
