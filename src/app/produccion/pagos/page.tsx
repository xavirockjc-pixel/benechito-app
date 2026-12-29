import Link from "next/link";
import { esAguaDeRuta } from "@/lib/dominio/bodega-familias";
import { prisma } from "@/lib/prisma";
import { setPrecioTrato } from "../actions";
import PagoSemanalProduccion from "@/app/_shared/PagoSemanalProduccion";
import TarjetaTurnoPago from "@/app/_shared/TarjetaTurnoPago";
import { pagoPorTurno, CLP } from "@/lib/dominio/pago-produccion";

export const dynamic = "force-dynamic";


function diaDesde(d?: string): { desde: Date; hasta: Date; iso: string } {
  const base = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T00:00:00") : new Date();
  base.setHours(0, 0, 0, 0);
  const hasta = new Date(base); hasta.setDate(base.getDate() + 1);
  const iso = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}-${String(base.getDate()).padStart(2, "0")}`;
  return { desde: base, hasta, iso };
}
const isoMas = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/**
 * Pago por producción: elige un día y ve lo fabricado por turno y lugar, cada
 * producto × su precio de pago = pago del turno (y la parte de cada uno).
 */
export default async function PagosProduccionPage({ searchParams }: { searchParams: Promise<{ d?: string; s?: string }> }) {
  const { d, s: semana } = await searchParams;
  const { desde, hasta, iso } = diaDesde(d);
  const label = desde.toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" });

  const [turnos, productos] = await Promise.all([
    pagoPorTurno(desde, hasta),
    prisma.producto.findMany({ where: { activo: true, tipo: "propio", soloLocal: false, OR: [{ categoria: "Helados" }, { linea: "helado" }] }, orderBy: { nombre: "asc" }, select: { id: true, nombre: true, precioTrato: true, seccion: true } }).then((l) => l.filter((p) => !esAguaDeRuta(p))),
  ]);
  const totalDia = turnos.reduce((s, t) => s + t.monto, 0);
  const unidadesDia = turnos.reduce((s, t) => s + t.unidades, 0);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <Link href="/produccion" className="text-sm font-semibold text-[#1479c4]">← Producción</Link>
        <h1 className="mt-1 text-2xl font-extrabold text-slate-900">💵 Pago por producción</h1>
        <p className="text-sm text-slate-500">El pago por lo fabricado: por turno, por día y la suma de la semana, que se paga el viernes.</p>
      </div>

      <PagoSemanalProduccion semana={semana} baseHref="/produccion/pagos" />

      <h2 className="pt-2 text-sm font-extrabold uppercase tracking-wide text-slate-500">🧾 Lo fabricado por turno (detalle del día)</h2>

      {/* Calendario simple: día anterior / siguiente + selector */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2">
        <Link href={`/produccion/pagos?d=${isoMas(iso, -1)}`} className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-slate-600">←</Link>
        <form className="flex items-center gap-2">
          <input type="date" name="d" defaultValue={iso} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" />
          <button className="rounded-lg bg-[#1479c4] px-3 py-1.5 text-xs font-bold text-white">Ver</button>
        </form>
        <Link href={`/produccion/pagos?d=${isoMas(iso, 1)}`} className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-slate-600">→</Link>
      </div>
      <p className="text-center text-sm font-extrabold capitalize text-slate-700">{label} · {unidadesDia} u. · pago {CLP(totalDia)}</p>

      {/* Turnos del día: lo fabricado y el pago */}
      {turnos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No hay producción registrada este día.</p>
      ) : (
        <div className="space-y-3">
          {turnos.map((t) => <TarjetaTurnoPago key={t.clave} t={t} />)}
        </div>
      )}

      {/* Precios de pago editables */}
      <details className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <summary className="cursor-pointer text-sm font-extrabold text-slate-800">🏷️ Precios de pago por helado (editables)</summary>
        <p className="mb-2 mt-1 text-[11px] text-slate-400">$ que se paga por cada unidad producida. Cambia y guarda.</p>
        <ul className="space-y-2">
          {productos.map((p) => (
            <li key={p.id}>
              <form action={setPrecioTrato} className="flex items-center justify-between gap-2">
                <input type="hidden" name="productoId" value={p.id} />
                <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{p.nombre}</span>
                <input name="precio" defaultValue={p.precioTrato ? String(Number(p.precioTrato)) : ""} inputMode="numeric" placeholder="$0"
                  className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-right text-sm font-bold" />
                <button className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white">Guardar</button>
              </form>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
