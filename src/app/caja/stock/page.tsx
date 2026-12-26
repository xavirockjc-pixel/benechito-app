import Link from "next/link";
import { stockDelLocal, type FilaStock } from "@/lib/dominio/compras-local-datos";
import { fotoProducto } from "@/lib/dominio/fotos-producto";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { guardarConteo } from "./actions";

export const dynamic = "force-dynamic";

const N = (n: number) => n.toLocaleString("es-CL");
const tarjeta = "l-carta";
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
        <h1>Stock del local</h1>
        {contadas.length > 0 && <Link href="/caja/stock?contar=hoy" className="shrink-0 rounded-xl border-2 border-slate-300 px-4 py-2 font-extrabold">Contar lo de hoy</Link>}
      </div>
      {sp.n && (
        <p role="status" className={`rounded-2xl px-4 py-3 font-bold ${faltan || sobran ? "bg-[#ffe2bd] text-[#5a3000]" : "bg-[#dff4e6] text-[#125c30]"}`}>
          Conteo guardado: {N(Number(sp.n) || 0)} {sp.n === "1" ? "producto" : "productos"}. {faltan || sobran ? [faltan ? `Faltan ${N(faltan)}` : "", sobran ? `Sobran ${N(sobran)}` : ""].filter(Boolean).join(", ") + "." : "Todo calza."}
        </p>
      )}
      {contadas.length === 0 && (
        <section className={tarjeta}>
          <h2 className="text-xl">Primero, cuenta lo que hay</h2>
          <p className="mt-1 text-slate-500">Es una sola vez. Después sube y baja solo.</p>
          <Link href="/caja/stock?contar=1" className="l-b mt-3">Empezar a contar</Link>
        </section>
      )}

      <Lista titulo="De la fábrica" filas={contadas.filter((f) => f.propio)} />
      <Lista titulo="Otros productos" filas={contadas.filter((f) => !f.propio)} />
      {sinContar.length > 0 && contadas.length > 0 && (
        <details className={`${tarjeta} l-mas`}>
          <summary>Sin contar ({sinContar.length})</summary>
          <Filas filas={sinContar} />
        </details>
      )}
      {contadas.length === 0 && sinContar.some((f) => f.entro || f.salio) && <Lista titulo="Se movieron hoy" filas={sinContar.filter((f) => f.entro || f.salio)} />}
      {filas.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Todavía no hay productos del local. Se crean solos al recibir una compra.</p>}
      <div className="flex justify-center gap-6 font-bold text-[#0f5f9c] dark:text-[#8ccbf5]">
        {contadas.length > 0 && <Link href="/caja/stock?contar=1" className="py-2 underline">Contar todo</Link>}
        <Link href="/caja/inventario" className="py-2 underline">Editar productos</Link>
      </div>
    </div>
  );
}

function Lista({ titulo, filas }: { titulo: string; filas: FilaStock[] }) {
  if (filas.length === 0) return null;
  return <section className={tarjeta}><h2 className="text-xl">{titulo}</h2><Filas filas={filas} /></section>;
}

function Filas({ filas }: { filas: FilaStock[] }) {
  return (
    <ul className="mt-1 divide-y divide-slate-100">
      {filas.map((f) => {
        const poco = f.contado && (f.cantidad <= 0 || (f.minimo > 0 && f.cantidad <= f.minimo));
        const foto = fotoProducto(f.nombre, f.fotoUrl);
        const hoy = [f.entro ? `llegaron ${N(f.entro)}` : "", f.salio ? `salieron ${N(f.salio)}` : ""].filter(Boolean).join(", ");
        const cuerpo = (
          <span className="flex items-center justify-between gap-3 py-2.5">
            <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl" style={{ background: foto?.fondo ?? "#d6ecfb" }}>
              {foto
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={foto.src} alt="" loading="lazy" className={foto.recorte ? "h-[90%] w-[90%] object-contain" : "h-full w-full object-cover"} />
                : <span className="l-num text-lg text-[#0f5e9c]">{f.nombre.slice(0, 1)}</span>}
            </span>
            <span className="min-w-0 flex-1"><span className="block font-bold leading-tight">{f.nombre}</span>{hoy && <span className="text-sm text-slate-500">Hoy {hoy}</span>}</span>
            <span className="flex shrink-0 items-center gap-2">
              {poco && <span className="l-tag">{f.cantidad < 0 ? "Revisar" : f.cantidad === 0 ? "No queda" : "Queda poco"}</span>}
              {f.contado ? <b className="l-num text-[23px] leading-none">{N(f.cantidad)}</b> : <span className="text-sm text-slate-500">sin contar</span>}
            </span>
          </span>
        );
        return (
          <li key={f.id}>
            {f.movs.length === 0 ? cuerpo : (
              <details>
                <summary className="cursor-pointer list-none">{cuerpo}</summary>
                <ul className="mb-2 rounded-xl bg-[#e9f4fd] px-3 py-2 text-[#13293d]">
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
      <Link href="/caja/stock" className="font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver al stock</Link>
      <h1>{soloMovidos ? "Contar lo de hoy" : "Contar todo"}</h1>
      {lista.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Hoy no se ha movido nada.</p> : (
        <form action={guardarConteo} className={tarjeta}>
          <p className="text-slate-500">Lo que dejes en blanco no cambia.</p>
          <ul className="mt-2 divide-y divide-slate-100">
            {lista.map((f) => (
              <li key={f.id}>
                <label className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0"><span className="block font-bold leading-tight">{f.nombre}</span>{f.contado && <span className="text-sm text-slate-500">Debería haber {N(f.cantidad)}</span>}</span>
                  <input name={`n_${f.id}`} inputMode="numeric" autoComplete="off" className="l-in l-num !w-24 shrink-0 text-right text-xl" />
                </label>
              </li>
            ))}
          </ul>
          <BotonEnviar className="l-b mt-3">Guardar el conteo</BotonEnviar>
        </form>
      )}
    </div>
  );
}
