import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { ubicacionBodegaId } from "@/lib/dominio/ubicaciones";
import { hoyDesde, inventarios, productosDePostre, saboresBodega } from "@/lib/dominio/bodega-datos";
import { BOLSA, enBolsas, medida } from "@/lib/dominio/bodega-familias";
import { REVISION_BODEGA_ID } from "@/lib/dominio/checklists";
import { respuestasDeHoy } from "@/lib/dominio/checklists-hoy";
import { esEntrada, esSalida, motivoDe } from "@/lib/dominio/movimientos";
import { fmtCLP } from "@/lib/dominio/pedidos";
import RetirosDepto from "@/app/_shared/RetirosDepto";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import SacarBodega from "./SacarBodega";
import { Listo, n0 } from "./Piezas";
import { cosasDeBodega } from "./cosas";
import { cerrarDineroBodega, registrarDineroBodega } from "./actions";

export const dynamic = "force-dynamic";

const hora = (d: Date) => d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
const DESTINO: Record<string, string> = { camion: "Camión", local: "Local", distribuidor: "Distribuidor", pedido: "Clientes", venta: "Venta", fabrica: "Fábrica", otro: "Otro" };

/** Inicio de Bodega: sacar mercadería y ver lo que se movió hoy. */
export default async function BodegaHome({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;
  const bodegaId = await ubicacionBodegaId();
  if (!bodegaId) return <p className="l-carta text-center">No hay una bodega configurada. Se crea en el panel, en Inventario.</p>;
  await productosDePostre();

  const [cosas, movs, negocios, dinero, revision, packs, { grupos }, inv] = await Promise.all([
    cosasDeBodega(bodegaId),
    prisma.movimientoBodega.findMany({ where: { zona: "bodega", fecha: { gte: hoyDesde() } }, orderBy: { fecha: "desc" }, take: 300 }),
    prisma.negocio.findMany({ select: { nombreNegocio: true, nombreContacto: true }, take: 400 }),
    prisma.dineroBodega.findMany({ where: { cerrado: false }, orderBy: { fecha: "desc" }, take: 100 }),
    respuestasDeHoy(REVISION_BODEGA_ID).catch(() => null),
    prisma.producto.findMany({ where: { unidadesPack: { gt: 0 } }, select: { id: true, unidadesPack: true } }),
    saboresBodega(bodegaId),
    inventarios(1),
  ]);
  const clientes = [...new Set(negocios.map((n) => n.nombreNegocio || n.nombreContacto).filter((x): x is string => Boolean(x)))].sort();
  const pack = new Map(packs.map((p) => [p.id, p.unidadesPack]));
  // Cada cosa se suma en lo suyo: bolsas con bolsas, unidades con unidades.
  const en = (m: (typeof movs)[number]) => (m.clase === "sabor" ? "helados" : medida(pack.get(m.refId)));
  const juntar = (l: typeof movs) => {
    const s = new Map<string, number>();
    for (const m of l) s.set(en(m), (s.get(en(m)) ?? 0) + Math.abs(m.cantidad));
    return [...s].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n0(n)} ${k}`).join(", ");
  };
  const salidas = movs.filter(esSalida), entradas = movs.filter(esEntrada);
  const porDestino = Object.keys(DESTINO).map((d) => ({ d, l: salidas.filter((m) => motivoDe(m) === d) })).filter((x) => x.l.length > 0);
  const total = dinero.reduce((s, d) => s + Number(d.monto), 0);
  const semana = hoyDesde(); semana.setDate(semana.getDate() - 7);
  const tocaInventario = inv.length > 0 && inv[0].fecha < semana; // uno por semana; el primero lo parten cuando quieran
  const avisos = revision?.[0]?.avisos.length ?? 0;

  return (
    <div>
      {ok && <Listo>{ok === "local" ? "Listo. Va en camino al local." : "Listo, quedó anotado."}</Listo>}
      {revision && (revision.length === 0 || avisos > 0) && (
        <Link href="/bodega/revision" className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[#ffe2bd] px-4 py-3 text-[15px] font-bold text-[#5a3000]">
          {avisos ? `${avisos === 1 ? "Hay 1 cosa" : `Hay ${avisos} cosas`} por arreglar de la revisión` : "Falta la revisión de la mañana"}<span className="shrink-0 font-extrabold underline">{avisos ? "Ver" : "Hacerla"}</span>
        </Link>
      )}
      {tocaInventario && (
        <Link href="/bodega/contar?todo=1" className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[#ffe2bd] px-4 py-3 text-[15px] font-bold text-[#5a3000]">
          Hace más de una semana del último inventario<span className="shrink-0 font-extrabold underline">Hacerlo</span>
        </Link>
      )}
      {grupos.filter((g) => g.porOrdenar >= BOLSA).map((g) => (
        <Link key={g.familia} href={`/bodega/por-sabor/ordenar?f=${g.familia}`} className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[#e2f1fc] px-4 py-3 text-[15px] font-bold text-[#0d4f84]">
          {n0(enBolsas(g.porOrdenar).bolsas)} bolsas de {g.nombre} por ordenar<span className="shrink-0 font-extrabold underline">Ordenar</span>
        </Link>
      ))}
      <SacarBodega cosas={cosas} clientes={clientes} />

      <section className="l-carta mt-6 divide-y divide-slate-200">
        <div className="pb-3">
          <p className="font-bold text-slate-500">Salió hoy</p>
          <p className="l-num text-3xl leading-tight text-[#1479c4]">{salidas.length ? juntar(salidas) : "Nada todavía"}</p>
          {porDestino.length > 0 && <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1">{porDestino.map(({ d, l }) => <span key={d}><span className="text-slate-500">{DESTINO[d]}</span> <b>{juntar(l)}</b></span>)}</p>}
        </div>
        {movs.length > 0 && (
          <details className="l-mas py-3">
            <summary>Qué salió y qué llegó</summary>
            <ul className="mt-2 space-y-2">
              {[...salidas, ...entradas].sort((a, b) => b.fecha.getTime() - a.fecha.getTime()).map((m) => (
                <li key={m.id} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0"><b className={esSalida(m) ? "text-red-700 dark:text-red-300" : "text-[#125c30] dark:text-green-300"}>{esSalida(m) ? "−" : "+"}{n0(Math.abs(m.cantidad))}</b> {m.nombre} <span className="text-sm text-slate-500">{esSalida(m) ? `${DESTINO[motivoDe(m)] ?? ""}${m.detalle?.startsWith("Para: ") ? `, ${m.detalle.slice(6)}` : ""}` : m.tipo === "mixto" ? (m.clase === "sabor" ? "aparte" : "surtidas") : m.motivo === "produccion" ? "de producción" : "anotado"}</span></span>
                  <span className="shrink-0 text-sm text-slate-500">{hora(m.fecha)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        <details className="l-mas pt-3" open={ok === "1"}>
          <summary><span>Dinero recibido en bodega{total > 0 && <b className="l-num ml-2 text-[#0f5e9c] dark:text-[#8ccbf5]">{fmtCLP(total)}</b>}</span></summary>
          <form action={registrarDineroBodega} className="mt-3 space-y-2">
            <input name="monto" inputMode="numeric" required placeholder="Monto en pesos" aria-label="Monto en pesos" className="l-in" />
            <input name="contraparte" placeholder="¿De quién?" aria-label="De quién" className="l-in" />
            <input name="concepto" placeholder="¿Qué compró? (si quieres)" aria-label="Qué compró" className="l-in" />
            <BotonEnviar className="l-g">Anotar</BotonEnviar>
          </form>
          {dinero.length > 0 && (
            <>
              <ul className="mt-3 space-y-1.5">
                {dinero.map((d) => <li key={d.id} className="flex justify-between gap-3"><span className="min-w-0"><b>{fmtCLP(Number(d.monto))}</b> {[d.contraparte, d.concepto].filter(Boolean).join(", ")}</span><span className="shrink-0 text-sm text-slate-500">{hora(d.fecha)}</span></li>)}
              </ul>
              <form action={cerrarDineroBodega} className="mt-3"><BotonEnviar className="l-b">Entregar {fmtCLP(total)}</BotonEnviar></form>
            </>
          )}
        </details>
      </section>

      <RetirosDepto destino="bodega" acento="#1479c4" />
    </div>
  );
}
