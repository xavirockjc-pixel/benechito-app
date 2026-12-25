import Link from "next/link";
import { stockDelLocal, type FilaStock } from "@/lib/dominio/compras-local-datos";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { guardarConteo } from "./actions";

export const dynamic = "force-dynamic";

const N = (n: number) => n.toLocaleString("es-CL");
const tarjeta = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
type SP = { contar?: string; n?: string; faltan?: string; sobran?: string };

/** Todo lo que hay para vender en el local, en una sola pantalla. */
export default async function StockLocal({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const filas = await stockDelLocal();
  if (sp.contar) return <Contar filas={filas} soloMovidos={sp.contar === "hoy"} />;

  const contadas = filas.filter((f) => f.contado), sinContar = filas.filter((f) => !f.contado);
  const faltan = Number(sp.faltan) || 0, sobran = Number(sp.sobran) || 0;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold text-slate-900">🍫 Stock del local</h1>
        <Link href="/caja/llego" className="rounded-lg bg-[#1479c4] px-3 py-2 text-sm font-bold text-white active:brightness-110">📦 Llegó algo</Link>
      </div>
      {sp.n && (
        <p role="status" className={`rounded-xl px-4 py-3 text-sm font-bold ${faltan || sobran ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200" : "bg-green-100 text-green-800"}`}>
          Conteo guardado: {N(Number(sp.n) || 0)} {sp.n === "1" ? "producto" : "productos"}. {faltan || sobran ? [faltan ? `Faltan ${N(faltan)}` : "", sobran ? `Sobran ${N(sobran)}` : ""].filter(Boolean).join(", ") + "." : "Todo calza."}
        </p>
      )}
      {contadas.length === 0 && (
        <section className={tarjeta}>
          <h2 className="text-base font-extrabold text-slate-900">Primero, cuenta lo que hay</h2>
          <p className="mt-1 text-sm text-slate-600">Es una sola vez. Escribe cuántos hay de cada producto y deja en blanco lo que no cuentes. Desde ahí el stock sube con lo que llega y baja con cada venta.</p>
        </section>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Link href="/caja/stock?contar=1" className="rounded-xl border-2 border-[#1479c4] bg-white py-2.5 text-center text-sm font-extrabold text-[#0f5f9c]">{contadas.length === 0 ? "Empezar a contar" : "Contar todo"}</Link>
        <Link href="/caja/stock?contar=hoy" className="rounded-xl border-2 border-[#1479c4] bg-white py-2.5 text-center text-sm font-extrabold text-[#0f5f9c]">Contar lo de hoy</Link>
      </div>

      <Lista titulo="Helados y dulces de la fábrica" filas={contadas.filter((f) => f.propio)} />
      <Lista titulo="Otros productos" filas={contadas.filter((f) => !f.propio)} />
      {sinContar.length > 0 && contadas.length > 0 && (
        <details className={tarjeta}>
          <summary className="cursor-pointer text-sm font-extrabold text-slate-900">Sin contar ({sinContar.length})</summary>
          <p className="mt-1 text-xs text-slate-500">Nadie ha contado estos productos, así que no se sabe cuántos hay.</p>
          <Filas filas={sinContar} />
        </details>
      )}
      {contadas.length === 0 && sinContar.some((f) => f.entro || f.salio) && <Lista titulo="Se movieron hoy" filas={sinContar.filter((f) => f.entro || f.salio)} />}
      {filas.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Todavía no hay productos del local. Se crean solos al recibir una compra.</p>}
      <Link href="/caja/inventario" className="block py-2 text-center text-sm font-bold text-[#0f5f9c] underline">Agregar o quitar productos de la venta</Link>
    </div>
  );
}

function Lista({ titulo, filas }: { titulo: string; filas: FilaStock[] }) {
  if (filas.length === 0) return null;
  return <section className={tarjeta}><h2 className="text-sm font-extrabold text-slate-900">{titulo}</h2><Filas filas={filas} /></section>;
}

function Filas({ filas }: { filas: FilaStock[] }) {
  return (
    <ul className="mt-1 divide-y divide-slate-100">
      {filas.map((f) => {
        const poco = f.contado && (f.cantidad <= 0 || (f.minimo > 0 && f.cantidad <= f.minimo));
        const hoy = [f.entro ? `llegaron ${N(f.entro)}` : "", f.salio ? `salieron ${N(f.salio)}` : ""].filter(Boolean).join(", ");
        const cuerpo = (
          <span className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0"><span className="block text-sm font-bold text-slate-800">{f.nombre}</span><span className="text-xs text-slate-500">{hoy ? `Hoy ${hoy}` : "Hoy sin movimiento"}</span></span>
            <span className="flex shrink-0 items-center gap-2">
              {poco && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">{f.cantidad < 0 ? "Revisar" : f.cantidad === 0 ? "No queda" : "Queda poco"}</span>}
              {f.contado ? <b className="text-lg text-slate-900">{N(f.cantidad)}</b> : <span className="text-xs font-bold text-slate-400">sin contar</span>}
            </span>
          </span>
        );
        return (
          <li key={f.id}>
            {f.movs.length === 0 ? cuerpo : (
              <details>
                <summary className="cursor-pointer list-none">{cuerpo}</summary>
                <ul className="mb-2 rounded-lg bg-sky-50 px-3 py-2 text-xs text-slate-700">
                  {f.movs.map((m) => <li key={m.texto} className="flex justify-between gap-3 py-0.5"><span>{m.texto}</span><b>{m.delta > 0 ? "+" : "−"}{N(Math.abs(m.delta))}</b></li>)}
                </ul>
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Contar({ filas, soloMovidos }: { filas: FilaStock[]; soloMovidos: boolean }) {
  const lista = soloMovidos ? filas.filter((f) => f.entro || f.salio) : filas;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Link href="/caja/stock" className="text-sm font-bold text-[#0f5f9c]">← Stock del local</Link>
      <h1 className="text-xl font-extrabold text-slate-900">{soloMovidos ? "Contar lo que se movió hoy" : "Contar el stock"}</h1>
      {lista.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Hoy no se ha movido nada.</p> : (
        <form action={guardarConteo} className={tarjeta}>
          <p className="text-sm text-slate-600">Escribe cuántos hay de verdad. Lo que dejes en blanco no cambia.</p>
          <ul className="mt-2 divide-y divide-slate-100">
            {lista.map((f) => (
              <li key={f.id}>
                <label className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0"><span className="block text-sm font-bold text-slate-800">{f.nombre}</span><span className="text-xs text-slate-500">{f.contado ? `Debería haber ${N(f.cantidad)}` : "Sin contar"}{f.entro ? `, llegaron ${N(f.entro)}` : ""}{f.salio ? `, salieron ${N(f.salio)}` : ""}</span></span>
                  <input name={`n_${f.id}`} inputMode="numeric" autoComplete="off" placeholder="—" className="w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-2.5 text-right text-lg font-bold text-slate-900 outline-none focus:border-[#1479c4]" />
                </label>
              </li>
            ))}
          </ul>
          <BotonEnviar className="mt-3 w-full rounded-xl bg-[#1479c4] py-3 text-base font-extrabold text-white active:brightness-110 disabled:opacity-60">Guardar el conteo</BotonEnviar>
        </form>
      )}
    </div>
  );
}
