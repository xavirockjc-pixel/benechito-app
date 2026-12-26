import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { medida } from "@/lib/dominio/bodega-familias";
import { esCorreccion, esEntrada, esSalida, motivoDe, motivoLabel, MOTIVOS_SALIDA } from "@/lib/dominio/movimientos";
import { n0 } from "../Piezas";

export const dynamic = "force-dynamic";

const DIAS = 14;
const num = (v: unknown) => Number(v ?? 0) || 0;
const hora = (d: Date) => d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
const clave = (d: Date) => d.toLocaleDateString("es-CL");
function nombreDia(d: Date): string {
  const hoy = new Date(), ayer = new Date(); ayer.setDate(ayer.getDate() - 1);
  return clave(d) === clave(hoy) ? "Hoy" : clave(d) === clave(ayer) ? "Ayer" : d.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
}

/** Lo que se movió en bodega cada día, las últimas dos semanas. */
export default async function HistorialBodega() {
  const desde = new Date(); desde.setHours(0, 0, 0, 0); desde.setDate(desde.getDate() - (DIAS - 1));
  const [movs, ventas, devos, packs] = await Promise.all([
    prisma.movimientoBodega.findMany({ where: { zona: "bodega", fecha: { gte: desde } }, orderBy: { fecha: "desc" }, take: 1500 }),
    // Solo las ventas de bodega: las del local y las de la ruta viven en sus propios registros.
    prisma.venta.findMany({ where: { fecha: { gte: desde }, canal: "bodega" }, orderBy: { fecha: "desc" }, take: 1500, select: { id: true, fecha: true, total: true } }),
    prisma.movimientoStock.findMany({ where: { fecha: { gte: desde }, referencia: "devolucion-ruta" }, orderBy: { fecha: "desc" }, take: 1500, include: { producto: { select: { nombre: true } } } }),
    prisma.producto.findMany({ where: { unidadesPack: { gt: 0 } }, select: { id: true, unidadesPack: true } }),
  ]);
  const pack = new Map(packs.map((p) => [p.id, p.unidadesPack]));
  type Mov = (typeof movs)[number];
  const cuanto = (m: Mov) => `${n0(Math.abs(m.cantidad))} ${m.clase === "sabor" ? "helados" : medida(pack.get(m.refId), Math.abs(m.cantidad))}`;
  const dias = [...new Map([...movs, ...ventas, ...devos].sort((a, b) => b.fecha.getTime() - a.fecha.getTime()).map((x) => [clave(x.fecha), x.fecha])).values()].map((fecha) => {
    const de = <T extends { fecha: Date }>(l: T[]) => l.filter((x) => clave(x.fecha) === clave(fecha));
    const m = de(movs), salidas = m.filter(esSalida);
    return { fecha, entradas: m.filter(esEntrada), correcciones: m.filter(esCorreccion), ventas: de(ventas), devos: de(devos), salidas: MOTIVOS_SALIDA.map((x) => ({ motivo: x as string, l: salidas.filter((s) => motivoDe(s) === x) })).filter((x) => x.l.length > 0), n: m.length };
  });
  const Fila = ({ a, b, h }: { a: string; b: string; h: Date }) => <li className="flex items-baseline justify-between gap-3"><span className="min-w-0"><b>{a}</b> {b}</span><span className="shrink-0 text-sm text-slate-500">{hora(h)}</span></li>;
  const firma = (m: Mov) => [m.detalle?.startsWith("Para: ") ? m.detalle.slice(6) : "", m.nombreUsuario ?? ""].filter(Boolean).join(", ");

  return (
    <div>
      <h1>Registro</h1>
      <p className="mt-1 text-slate-500">Lo que se movió en bodega en las últimas dos semanas.</p>
      {dias.length === 0 && <p className="l-carta mt-4 text-center font-bold">Sin movimientos todavía.</p>}
      <div className="mt-4 space-y-3">
        {dias.map((d, i) => (
          <details key={clave(d.fecha)} open={i === 0} className="l-mas l-carta">
            <summary><span><span className="font-display text-xl first-letter:uppercase">{nombreDia(d.fecha)}</span> <span className="text-sm font-semibold text-slate-500">{d.n === 1 ? "1 movimiento" : `${d.n} movimientos`}</span></span></summary>
            <div className="mt-3 space-y-4">
              {d.salidas.map(({ motivo, l }) => (
                <div key={motivo}><p className="font-extrabold text-red-700 dark:text-red-300">Salió: {motivoLabel(motivo).label}</p><ul className="mt-1 space-y-1">{l.map((m) => <Fila key={m.id} a={cuanto(m)} b={`${m.nombre}${firma(m) ? ` (${firma(m)})` : ""}`} h={m.fecha} />)}</ul></div>
              ))}
              {d.entradas.length > 0 && (
                <div><p className="font-extrabold text-[#125c30] dark:text-green-300">Llegó o se ordenó</p>
                  <ul className="mt-1 space-y-1">{d.entradas.map((m) => <Fila key={m.id} a={cuanto(m)} b={`${m.nombre}${m.tipo === "mixto" ? `, ${(m.detalle ?? "").toLowerCase()}` : ""}`} h={m.fecha} />)}</ul></div>
              )}
              {d.devos.length > 0 && <div><p className="font-extrabold">Volvió de la ruta</p><ul className="mt-1 space-y-1">{d.devos.map((x) => <Fila key={x.id} a={`${n0(x.cantidad)}`} b={x.producto.nombre} h={x.fecha} />)}</ul></div>}
              {d.ventas.length > 0 && <p className="flex justify-between font-extrabold"><span>Ventas de bodega ({d.ventas.length})</span><span>{fmtCLP(d.ventas.reduce((s, v) => s + num(v.total), 0))}</span></p>}
              {d.correcciones.length > 0 && (
                <details><summary className="cursor-pointer font-bold text-slate-500 underline">Correcciones de conteo ({d.correcciones.length})</summary>
                  <ul className="mt-1 space-y-1">{d.correcciones.map((m) => <Fila key={m.id} a={["conteo", "recepcion", "ordenar"].includes(m.motivo ?? "") ? `${m.cantidad > 0 ? "+" : "−"}${cuanto(m)}` : cuanto(m)} b={`${m.nombre}${m.detalle ? `. ${m.detalle}` : ""}`} h={m.fecha} />)}</ul></details>
              )}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
