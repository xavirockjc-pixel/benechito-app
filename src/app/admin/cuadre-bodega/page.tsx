import Link from "next/link";
import { GRUPOS_CONTROL, controlEntre, inventarios, pagadoEntre } from "@/lib/dominio/bodega-datos";
import { fmtCLP } from "@/lib/dominio/pedidos";

export const dynamic = "force-dynamic";

const n0 = (n: number) => n.toLocaleString("es-CL");
const fecha = (d: Date) => d.toLocaleDateString("es-CL", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dif = (n: number) => (n === 0 ? "Calza" : n < 0 ? `Faltan ${n0(-n)}` : `Sobran ${n0(n)}`);

/** Solo para la administración: lo pagado por fabricar, contra lo que recibió, sacó y contó la bodega. */
export default async function CuadreBodegaPage({ searchParams }: { searchParams: Promise<{ i?: string }> }) {
  const { i } = await searchParams;
  const inv = await inventarios(13), n = Math.max(0, Math.min(inv.length - 1, Number(i) || 0)), desde = inv[n], hasta = n > 0 ? inv[n - 1] : null;
  const [filas, pagado] = desde ? await Promise.all([controlEntre(desde, hasta), pagadoEntre(desde.fecha, hasta?.fecha ?? new Date())]) : [[], {} as Awaited<ReturnType<typeof pagadoEntre>>];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div><h1 className="text-xl font-extrabold text-slate-900">Cuadre de fábrica</h1><p className="text-sm text-slate-500">Lo que se pagó por fabricar, lo que llegó a bodega, lo que salió y lo que se contó.</p></div>
      {!desde ? <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-600">Falta el primer inventario. Se hace en Bodega, en Control, y desde ahí se empieza a cuadrar.</p> : (
        <>
          <nav className="flex gap-2 overflow-x-auto pb-1 text-sm">{inv.map((x, k) => <Link key={x.id} href={`/admin/cuadre-bodega?i=${k}`} className={`shrink-0 rounded-full border px-3 py-1.5 font-bold ${k === n ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-600"}`}>{k === 0 ? "Desde el último" : `Hasta el ${inv[k - 1].fecha.toLocaleDateString("es-CL", { day: "numeric", month: "short" })}`}</Link>)}</nav>
          <p className="text-sm text-slate-500">Desde el inventario del {fecha(desde.fecha)}{desde.quien ? `, de ${desde.quien}` : ""}{hasta ? `, hasta el del ${fecha(hasta.fecha)}${hasta.quien ? `, de ${hasta.quien}` : ""}` : ", hasta ahora"}.{hasta?.nota ? ` Nota: ${hasta.nota}.` : ""}</p>
          {GRUPOS_CONTROL.map((g) => {
            const f = filas.find((x) => x.id === g.id), p = pagado[g.id] ?? { unidades: 0, monto: 0, sinPrecio: false };
            if (!f || !(f.habia || f.hecho || f.hay || f.salio || p.unidades)) return null;
            const valor = p.unidades ? p.monto / p.unidades : 0, extra = p.unidades - f.hecho;
            return (
              <section key={g.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="text-lg font-extrabold text-slate-900">{g.nombre}</h2>
                <Tramo titulo="1. Pagado en Producción" marca={extra ? `${n0(Math.abs(extra))} ${extra > 0 ? "más" : "menos"} de lo anotado` : "Calza"} mal={extra !== 0} filas={[["Pagado", `${n0(p.unidades)} unidades, ${fmtCLP(p.monto)}`], ["Anotado como fabricado", n0(f.hecho)]]} pie={p.sinPrecio ? "Hay algo sin precio de pago." : ""} />
                <Tramo titulo="2. De Producción a bodega" marca={dif(f.entrega)} mal={f.entrega !== 0} filas={[["Bodega recibió", n0(f.recibido)], ...(f.pendienteAntes ? [["Venía de antes, por recibir", n0(f.pendienteAntes)] as [string, string]] : []), ...(f.pendiente ? [["Sigue por recibir", n0(f.pendiente)] as [string, string]] : [])]} pie={f.entrega < 0 && valor > 0 ? `Por esos ${n0(-f.entrega)} se pagaron cerca de ${fmtCLP(Math.round(-f.entrega * valor))}.` : ""} />
                <Tramo titulo="3. Dentro de bodega" marca={!hasta && f.bodega === 0 ? "Falta contar" : dif(f.bodega)} mal={f.bodega !== 0} filas={[["Había", n0(f.habia)], ["Recibió", f.recibido ? `+${n0(f.recibido)}` : "0"], ...(f.otras ? [["Entró por otro lado o volvió", `+${n0(f.otras)}`] as [string, string]] : []), ["Salió", f.salio ? `−${n0(f.salio)}` : "0"], ["Debería haber", n0(f.deberia)], [hasta ? "Se contó" : "Figura ahora", n0(f.hay)]]} />
              </section>
            );
          })}
          <p className="text-sm text-slate-500">Una diferencia es un dato para revisar. Puede ser un conteo apurado, una bolsa rota o algo que salió sin anotarse.</p>
        </>
      )}
    </div>
  );
}
function Tramo({ titulo, marca, mal, filas, pie = "" }: { titulo: string; marca: string; mal: boolean; filas: [string, string][]; pie?: string }) {
  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <div className="flex items-center justify-between gap-2"><h3 className="font-bold text-slate-800">{titulo}</h3><span className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm font-extrabold ${mal ? "bg-amber-100 text-amber-900" : marca === "Calza" ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>{marca}</span></div>
      <dl className="mt-1 text-sm text-slate-700">{filas.map(([t, v]) => <div key={t} className="flex justify-between gap-3 py-0.5"><dt>{t}</dt><dd className="font-bold tabular-nums">{v}</dd></div>)}</dl>
      {pie && <p className="mt-1 text-sm font-semibold text-amber-800">{pie}</p>}
    </div>
  );
}
