import Link from "next/link";
import Pestanas from "../Pestanas";
import FormVenta from "@/app/_shared/pedidosya/FormVenta";
import {
  anotarPagoPedidosYa, borrarPagoPedidosYa, borrarVentaPedidosYa, corregirPagoPedidosYa, guardarAjustePedidosYa, guardarComprasLocal,
} from "@/app/_shared/pedidosya/actions";
import { rangoDesdeTexto } from "@/lib/dominio/ventas-local-dia";
import { FRECUENCIAS, desglosar, diaISO, fechaCambio, porcentajeDe, porcentajeReal, precioParaIgualar } from "@/lib/dominio/pedidosya";
import {
  compararConPagina, leerAjuste, pagosPedidosYa, productosPedidosYa, ultimasVentas,
  type AjustePedidosYa, type LadoComparacion,
} from "@/lib/dominio/pedidosya-datos";

export const dynamic = "force-dynamic";

const CLP = (n: number) => (n < 0 ? "-$" : "$") + Math.round(Math.abs(n)).toLocaleString("es-CL");
const PCT = (n: number) => `${n.toLocaleString("es-CL", { maximumFractionDigits: 1 })}%`;
const dia = (d: Date) => new Date(d).toLocaleDateString("es-CL", { day: "numeric", month: "short" });
const diaLargo = (d: Date) => new Date(d).toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" });
const RUTA = "/admin/pedidos-online/pedidosya";
const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800";
const lbl = "block text-xs font-bold text-slate-600";
const tarjeta = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";

const VISTAS = [
  { id: "anotar", label: "Anotar" },
  { id: "pagos", label: "Pagos" },
  { id: "comparar", label: "¿Conviene?" },
  { id: "precios", label: "Precios" },
  { id: "ajustes", label: "Ajustes" },
] as const;

type SP = { v?: string; ok?: string; error?: string; desde?: string; hasta?: string };

/** Ventas de PedidosYa: anotarlas, revisar que paguen y ver si conviene frente a la página. */
export default async function PedidosYaPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const vista = VISTAS.find((v) => v.id === sp.v)?.id ?? "anotar";
  const ajuste = await leerAjuste();
  const pctHoy = porcentajeDe(ajuste, new Date());

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Pestanas activa="pedidosya" />
      <nav className="flex flex-wrap gap-1.5">
        {VISTAS.map((v) => (
          <Link key={v.id} href={`${RUTA}?v=${v.id}`} aria-current={vista === v.id ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-sm font-bold ${vista === v.id ? "border-[#ea044e] bg-[#ea044e] text-white" : "border-slate-300 bg-white text-slate-600"}`}>
            {v.label}
          </Link>
        ))}
      </nav>

      {pctHoy == null && vista !== "ajustes" && (
        <Link href={`${RUTA}?v=ajustes`} className="block rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-900">
          Falta poner qué porcentaje cobra PedidosYa. Tócalo aquí para ver cuánto te queda.
        </Link>
      )}
      {sp.error === "boleta" && <p className="rounded-xl bg-red-100 p-3 text-sm font-bold text-red-800">Esa venta ya tiene boleta emitida, así que no se borró. Se corrige con una nota de crédito en Facturación.</p>}

      {vista === "anotar" && <Anotar sp={sp} />}
      {vista === "pagos" && <Pagos error={sp.error === "pago"} />}
      {vista === "comparar" && <Comparar sp={sp} ajuste={ajuste} />}
      {vista === "precios" && <Precios ajuste={ajuste} ok={sp.ok === "1"} />}
      {vista === "ajustes" && <Ajustes ajuste={ajuste} ok={sp.ok === "1"} />}
    </div>
  );
}

/* ------------------------------------- Anotar ------------------------------------- */

async function Anotar({ sp }: { sp: SP }) {
  const ventas = await ultimasVentas();
  return (
    <>
      <FormVenta volver={RUTA} ok={sp.ok === "1"} error={sp.error} />
      {ventas.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-extrabold text-slate-900">Últimas ventas</h2>
          <ul className="space-y-2">
            {ventas.map((v) => (
              <li key={v.ventaId} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/admin/ventas/${v.ventaId}`} className="font-bold text-slate-900">{v.detalle || "Venta"}</Link>
                    <p className="text-xs text-slate-500">{dia(v.fecha)}{v.numero ? ` · N° ${v.numero}` : ""}{v.anotadoPor ? ` · ${v.anotadoPor}` : ""} · {v.pagada ? "pagada" : "por pagar"}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-extrabold text-slate-900">{CLP(v.total)}</p>
                    {v.queda != null && v.pct != null && <p className="text-xs text-slate-500">quedan {CLP(v.queda)} ({PCT(v.pct)})</p>}
                  </div>
                </div>
                <details className="mt-1 text-right">
                  <summary className="cursor-pointer text-xs font-semibold text-slate-400">Borrar</summary>
                  <form action={borrarVentaPedidosYa} className="mt-1">
                    <input type="hidden" name="ventaId" value={v.ventaId} />
                    <button className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white">Sí, borrar y devolver el stock</button>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/* -------------------------------------- Pagos -------------------------------------- */

async function Pagos({ error }: { error: boolean }) {
  const { pendientes, pagos, porPagar, faltante } = await pagosPedidosYa();
  const hoy = diaISO(new Date());
  return (
    <>
      {error && <p className="rounded-xl bg-red-100 p-3 text-sm font-bold text-red-800">Falta el monto que llegó.</p>}
      <div className="grid grid-cols-2 gap-3">
        <Dato label="Te falta que paguen" valor={porPagar == null ? "Falta el %" : CLP(porPagar)} />
        <Dato label="Faltó en pagos anteriores" valor={CLP(faltante)} color={faltante > 0 ? "#b91c1c" : undefined} />
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900">Por pagar</h2>
        {pendientes.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">No hay ventas esperando pago.</p>}
        {pendientes.map((p) => (
          <div key={diaISO(p.desde)} className={tarjeta}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-extrabold text-slate-900">{dia(p.desde)} al {dia(p.hasta)}</p>
              {!p.terminado && <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-800">en curso</span>}
            </div>
            <Lineas filas={[
              [`Vendido (${p.n} pedido${p.n === 1 ? "" : "s"})`, CLP(p.vendido)],
              ["Cobra PedidosYa", p.cobran == null ? "falta el %" : `-${CLP(p.cobran)}`],
              ["Te deberían pagar", p.esperado == null ? "falta el %" : CLP(p.esperado)],
            ]} />
            <details className="mt-3" open={p.terminado}>
              <summary className="cursor-pointer text-sm font-bold text-[#ea044e]">Anotar lo que llegó</summary>
              <form action={anotarPagoPedidosYa} className="mt-2 grid grid-cols-2 gap-3">
                <label className={lbl}>Monto que llegó<input name="monto" inputMode="numeric" required autoComplete="off" className={input} /></label>
                <label className={lbl}>Día que llegó<input name="fecha" type="date" defaultValue={hoy} className={input} /></label>
                <label className={lbl}>Desde<input name="desde" type="date" defaultValue={diaISO(p.desde)} required className={input} /></label>
                <label className={lbl}>Hasta<input name="hasta" type="date" defaultValue={diaISO(p.hasta)} required className={input} /></label>
                <label className={`${lbl} col-span-2`}>Otros cobros en su liquidación (publicidad, ajustes)<input name="otrosCobros" inputMode="numeric" placeholder="0" autoComplete="off" className={input} /></label>
                <button className="col-span-2 rounded-xl bg-[#ea044e] py-3 font-extrabold text-white active:scale-95">Guardar pago</button>
              </form>
            </details>
          </div>
        ))}
      </section>

      {pagos.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900">Pagos recibidos</h2>
          {pagos.map((p) => {
            const real = porcentajeReal(p.vendido, p.llego);
            return (
              <div key={p.id} className={tarjeta}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-slate-900">{dia(p.desde)} al {dia(p.hasta)}</p>
                  {p.cuadre && (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${p.cuadre.estado === "cuadra" ? "bg-green-100 text-green-800" : p.cuadre.estado === "falta" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>
                      {p.cuadre.estado === "cuadra" ? "Cuadra" : p.cuadre.estado === "falta" ? `Faltan ${CLP(-p.cuadre.dif)}` : `Sobran ${CLP(p.cuadre.dif)}`}
                    </span>
                  )}
                </div>
                <Lineas filas={[
                  [`Vendido (${p.n} pedido${p.n === 1 ? "" : "s"})`, CLP(p.vendido)],
                  ["Debían pagar", p.esperado == null ? "falta el %" : CLP(p.esperado)],
                  [`Llegó el ${dia(p.fecha)}`, CLP(p.llego)],
                ]} />
                {real != null && <p className="mt-1 text-xs text-slate-500">En la práctica se quedaron con el {PCT(real)} de lo vendido.</p>}
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-slate-400">Corregir</summary>
                  <form action={corregirPagoPedidosYa} className="mt-2 grid grid-cols-2 gap-3">
                    <input type="hidden" name="id" value={p.id} />
                    <label className={lbl}>Total que ha llegado<input name="monto" inputMode="numeric" required defaultValue={p.llego} className={input} /></label>
                    <label className={lbl}>Otros cobros<input name="otrosCobros" inputMode="numeric" defaultValue={p.otrosCobros} className={input} /></label>
                    <button className="col-span-2 rounded-lg bg-slate-900 py-2 text-sm font-bold text-white">Guardar</button>
                  </form>
                  <form action={borrarPagoPedidosYa} className="mt-2 text-right">
                    <input type="hidden" name="id" value={p.id} />
                    <button className="text-xs font-bold text-red-600">Borrar este pago</button>
                  </form>
                </details>
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}

/* ----------------------------------- ¿Conviene? ----------------------------------- */

async function Comparar({ sp, ajuste }: { sp: SP; ajuste: AjustePedidosYa }) {
  const hoy = new Date();
  const hace = (n: number) => diaISO(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - n));
  const r = rangoDesdeTexto(sp.desde ?? hace(29), sp.hasta ?? diaISO(hoy));
  const c = await compararConPagina(r.desde, r.hasta);
  const atajos = [
    { label: "7 días", desde: hace(6) },
    { label: "30 días", desde: hace(29) },
    ...(ajuste.inicio ? [{ label: "Desde que partí", desde: diaISO(ajuste.inicio) }] : []),
  ];
  const cambio = fechaCambio(ajuste);
  const filas: [string, (l: LadoComparacion) => string][] = [
    ["Pedidos", (l) => String(l.pedidos)],
    ["Vendido", (l) => CLP(l.vendido)],
    ["Cobra PedidosYa / moto", (l) => (l.descuentos == null ? "falta el %" : l.descuentos ? `-${CLP(l.descuentos)}` : "$0")],
    ...(ajuste.fondoPedido > 0 ? [[`Fondo para vender más (${CLP(ajuste.fondoPedido)} por pedido)`, (l: LadoComparacion) => (l.fondo ? `-${CLP(l.fondo)}` : "$0")] as [string, (l: LadoComparacion) => string]] : []),
    ["Compra a la fábrica", (l) => (l.costo == null ? "falta dato" : l.costo ? `-${CLP(l.costo)}` : "$0")],
  ];
  const porPedido = (l: LadoComparacion) => (l.ganancia == null || l.pedidos === 0 ? null : l.ganancia / l.pedidos);

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {atajos.map((a) => (
          <Link key={a.label} href={`${RUTA}?v=comparar&desde=${a.desde}&hasta=${diaISO(hoy)}`}
            className={`rounded-full border px-3 py-1 text-xs font-bold ${r.dDesde === a.desde && r.dHasta === diaISO(hoy) ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-600"}`}>{a.label}</Link>
        ))}
      </div>
      <form className="grid grid-cols-2 items-end gap-2 sm:flex">
        <input type="hidden" name="v" value="comparar" />
        <label className={`${lbl} min-w-0 sm:flex-1`}>Desde<input type="date" name="desde" defaultValue={r.dDesde} className={input} /></label>
        <label className={`${lbl} min-w-0 sm:flex-1`}>Hasta<input type="date" name="hasta" defaultValue={r.dHasta} className={input} /></label>
        <button className="col-span-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white">Ver</button>
      </form>

      <div className={`${tarjeta} overflow-x-auto`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-right text-xs font-extrabold text-slate-500"><th /><th className="pb-2 pl-2">PedidosYa</th><th className="pb-2 pl-2">Tu página</th></tr>
          </thead>
          <tbody className="tabular-nums">
            {filas.map(([label, f]) => (
              <tr key={label} className="border-t border-slate-100">
                <td className="py-2 pr-2 text-slate-600">{label}</td>
                <td className="whitespace-nowrap py-2 pl-2 text-right text-slate-800">{f(c.py)}</td>
                <td className="whitespace-nowrap py-2 pl-2 text-right text-slate-800">{f(c.pagina)}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-slate-300 text-base font-extrabold text-slate-900">
              <td className="py-2 pr-2">Le queda al local</td>
              {[c.py, c.pagina].map((l, i) => <td key={i} className="whitespace-nowrap py-2 pl-2 text-right">{l.ganancia == null ? "falta dato" : CLP(l.ganancia)}</td>)}
            </tr>
            <tr className="border-t border-slate-100">
              <td className="py-2 pr-2 text-slate-600">Por pedido</td>
              {[c.py, c.pagina].map((l, i) => { const x = porPedido(l); return <td key={i} className="whitespace-nowrap py-2 pl-2 text-right text-slate-800">{x == null ? "—" : CLP(x)}</td>; })}
            </tr>
          </tbody>
        </table>
      </div>

      {c.conDespues && (
        <div className="rounded-2xl border border-pink-200 bg-pink-50 p-4 text-sm text-pink-950">
          <p className="font-extrabold">Si todo eso hubiera sido al {PCT(c.conDespues.pct)}</p>
          <p className="mt-1">
            {c.conDespues.ganancia != null
              ? <>Al local le {c.conDespues.ganancia < 0 ? "faltarían" : "quedarían"} <b>{CLP(Math.abs(c.conDespues.ganancia))}</b>{c.py.pedidos > 0 ? <> ({CLP(c.conDespues.ganancia / c.py.pedidos)} por pedido)</> : null}.</>
              : <>Quedarían <b>{CLP(c.conDespues.queda)}</b> antes de descontar la compra a la fábrica.</>}
            {cambio && cambio > hoy ? ` Ese porcentaje parte el ${diaLargo(cambio)}.` : ""}
          </p>
        </div>
      )}
      {c.sinCosto.length > 0 && (
        <Link href={`${RUTA}?v=precios`} className="block rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <b>Falta a cuánto le compra el local:</b> {c.sinCosto.join(", ")}. Hasta ponerlo no se puede saber cuánto queda.
        </Link>
      )}
      <p className="text-xs leading-relaxed text-slate-500">
        En tu página se cuentan los pedidos de personas ya entregados{c.porEntregar > 0 ? ` (faltan ${c.porEntregar} por entregar)` : ""}.
        {c.negocios.pedidos > 0 ? ` Los negocios van aparte: ${c.negocios.pedidos} pedido${c.negocios.pedidos === 1 ? "" : "s"} por ${CLP(c.negocios.vendido)}.` : ""}
        {" "}No se descuenta lo que cobra Mercado Pago si alguien paga por ahí.
      </p>
    </>
  );
}

/* ------------------------------------- Precios ------------------------------------- */

async function Precios({ ajuste, ok }: { ajuste: AjustePedidosYa; ok: boolean }) {
  const productos = await productosPedidosYa();
  const pcts = [...new Set([ajuste.pctInicial, ajuste.pctDespues].filter((x): x is number => x != null))];
  const enPagina = productos.filter((p) => p.enTienda && p.precioPagina);
  const paraCosto = productos.filter((p) => !p.esPromo && (p.enTienda || p.tramos.length > 0 || p.costo == null));

  return (
    <>
      {ok && <p className="rounded-xl bg-green-100 p-3 text-center text-sm font-bold text-green-800">✓ Guardado</p>}
      <p className="text-sm text-slate-600">Qué precio poner en PedidosYa para que te quede lo mismo que en tu página, y qué pasa si pones el mismo precio.</p>
      {pcts.length === 0 && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Pon primero los porcentajes en Ajustes.</p>}
      {pcts.length > 0 && enPagina.map((p) => (
        <div key={p.id} className={tarjeta}>
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 font-extrabold text-slate-900">{p.nombre} <span className="text-xs font-semibold text-slate-400">{p.formato}</span></p>
            <p className="shrink-0 text-sm text-slate-600">en tu página <b className="text-slate-900">{CLP(p.precioPagina!)}</b></p>
          </div>
          <table className="mt-2 w-full text-sm tabular-nums">
            <thead><tr className="text-right text-[11px] font-bold text-slate-500"><th className="text-left font-bold">Cobran</th><th className="pl-2">Ponlo a</th><th className="pl-2">Al mismo precio recibes</th>{p.costo != null && <th className="pl-2">y ganas</th>}</tr></thead>
            <tbody>
              {pcts.map((pct) => {
                const igual = precioParaIgualar(p.precioPagina!, pct, ajuste.masIva);
                const { queda } = desglosar(p.precioPagina!, pct, ajuste.masIva);
                const gana = p.costo == null ? null : queda - p.costo;
                return (
                  <tr key={pct} className="border-t border-slate-100 text-right">
                    <td className="py-1.5 text-left font-bold text-slate-700">{PCT(pct)}</td>
                    <td className="py-1.5 pl-2 font-extrabold text-[#ea044e]">{igual == null ? "—" : CLP(igual)}</td>
                    <td className="py-1.5 pl-2 text-slate-800">{CLP(queda)}</td>
                    {gana != null && <td className={`py-1.5 pl-2 font-bold ${gana > 0 ? "text-green-700" : "text-red-700"}`}>{CLP(gana)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-slate-500">{p.costo == null ? "Falta a cuánto le compra el local para saber la ganancia." : `Al local le cuesta ${CLP(p.costo)}; en tu página gana ${CLP(p.precioPagina! - p.costo)}.`}</p>
        </div>
      ))}
      {pcts.length > 0 && (ajuste.fondoPedido > 0 || ajuste.cobroFijo > 0) && (
        <p className="text-xs text-slate-500">Esto es por producto. Falta restar por pedido{ajuste.fondoPedido > 0 ? ` ${CLP(ajuste.fondoPedido)} del fondo` : ""}{ajuste.fondoPedido > 0 && ajuste.cobroFijo > 0 ? " y" : ""}{ajuste.cobroFijo > 0 ? ` ${CLP(ajuste.cobroFijo)} de cobro fijo` : ""}.</p>
      )}

      <form action={guardarComprasLocal} className={tarjeta}>
        <h2 className="text-sm font-extrabold text-slate-900">A cuánto le compra el local a la fábrica</h2>
        <p className="text-xs text-slate-500">Precio por unidad. En las promos se calcula solo con lo que traen.</p>
        <div className="mt-3 space-y-2">
          {paraCosto.map((p) => {
            const normal = p.tramos.find((t) => t.desde <= 1);
            // Los tramos por cantidad que ya hay, y uno vacío para agregar otro.
            const extras = [...p.tramos.filter((t) => t.desde > 1), null];
            const caja = "w-24 shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-right text-base";
            return (
              <div key={p.id} className="border-t border-slate-100 pt-2 text-sm text-slate-700">
                <label className="flex items-center justify-between gap-3">
                  <span className="min-w-0">{p.nombre} <span className="text-xs text-slate-400">{p.formato}</span></span>
                  <input name={`kp_0_${p.id}`} inputMode="numeric" defaultValue={normal ? Math.round(normal.precio) : ""} placeholder={p.costo != null ? String(Math.round(p.costo)) : "pesos"} autoComplete="off" className={caja} />
                </label>
                <details open={extras.length > 1}>
                  <summary className="cursor-pointer py-1 text-xs font-semibold text-slate-400">Otro precio por cantidad</summary>
                  {extras.map((t, i) => (
                    <div key={t?.desde ?? "nuevo"} className="mt-1 flex items-center justify-end gap-2 text-xs text-slate-500">
                      desde <input name={`kd_${i + 1}_${p.id}`} aria-label={`${p.nombre}: desde cuántas unidades`} inputMode="numeric" defaultValue={t?.desde ?? ""} placeholder="unidades" autoComplete="off" className={caja} />
                      a <input name={`kp_${i + 1}_${p.id}`} aria-label={`${p.nombre}: precio desde esa cantidad`} inputMode="numeric" defaultValue={t ? Math.round(t.precio) : ""} placeholder="pesos" autoComplete="off" className={caja} />
                    </div>
                  ))}
                </details>
              </div>
            );
          })}
        </div>
        <button className="mt-3 w-full rounded-xl bg-slate-900 py-3 font-extrabold text-white active:scale-95">Guardar precios de compra</button>
      </form>
    </>
  );
}

/* ------------------------------------- Ajustes ------------------------------------- */

function Ajustes({ ajuste, ok }: { ajuste: AjustePedidosYa; ok: boolean }) {
  const cambio = fechaCambio(ajuste);
  const v = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));
  return (
    <form action={guardarAjustePedidosYa} className={`${tarjeta} space-y-4`}>
      {ok && <p className="rounded-xl bg-green-100 p-3 text-center text-sm font-bold text-green-800">✓ Guardado</p>}
      <div>
        <h2 className="font-extrabold text-slate-900">Lo que cobra PedidosYa</h2>
        <p className="text-xs text-slate-500">Cópialo de tu contrato. Cada venta guarda el porcentaje de su día; un cambio aquí solo mueve las que aún no te pagan.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={lbl}>Porcentaje al partir<input name="pctInicial" inputMode="decimal" defaultValue={v(ajuste.pctInicial)} placeholder="%" className={input} /></label>
        <label className={lbl}>¿Por cuántos meses?<input name="meses" inputMode="numeric" defaultValue={ajuste.meses ?? ""} className={input} /></label>
        <label className={lbl}>Porcentaje después<input name="pctDespues" inputMode="decimal" defaultValue={v(ajuste.pctDespues)} placeholder="%" className={input} /></label>
        <label className={lbl}>Primer día vendiendo<input name="inicio" type="date" defaultValue={ajuste.inicio ? diaISO(ajuste.inicio) : ""} className={input} /></label>
      </div>
      <p className="text-xs font-semibold text-slate-600">{cambio ? `El segundo porcentaje parte el ${diaLargo(cambio)}.` : "Si dejas vacío el primer día, el plazo parte con tu primera venta."}</p>
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" name="masIva" value="1" defaultChecked={ajuste.masIva} className="h-5 w-5" /> Al porcentaje le suman IVA</label>
      <div className="grid grid-cols-2 gap-3">
        <label className={lbl}>Cobro fijo por pedido (pesos)<input name="cobroFijo" inputMode="numeric" defaultValue={ajuste.cobroFijo || ""} placeholder="0" className={input} /></label>
        <label className={lbl}>¿Cada cuánto pagan?
          <select name="frecuencia" defaultValue={ajuste.frecuencia} className={input}>
            {Object.entries(FRECUENCIAS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>
      <div className="border-t border-slate-100 pt-4">
        <label className={lbl}>Fondo para vender más, por pedido (pesos)<input name="fondoPedido" inputMode="numeric" defaultValue={ajuste.fondoPedido} className={input} /></label>
        <p className="mt-1 text-xs text-slate-500">Es una referencia: se descuenta igual en PedidosYa y en tu página para comparar parejo. No le paga a nadie.</p>
      </div>
      <button className="w-full rounded-xl bg-[#ea044e] py-3 font-extrabold text-white active:scale-95">Guardar</button>
    </form>
  );
}

/* -------------------------------------- Piezas -------------------------------------- */

function Dato({ label, valor, color = "#0f172a" }: { label: string; valor: string; color?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <p className="text-xs font-bold text-slate-500">{label}</p>
      <p className="text-xl font-extrabold leading-tight tabular-nums" style={{ color }}>{valor}</p>
    </div>
  );
}

/** Cuenta corta: cada línea con su monto; la última es el resultado. */
function Lineas({ filas }: { filas: [string, string][] }) {
  return (
    <dl className="mt-2 space-y-1 text-sm tabular-nums">
      {filas.map(([k, val], i) => (
        <div key={k} className={`flex justify-between gap-3 ${i === filas.length - 1 ? "border-t border-slate-200 pt-1 font-extrabold text-slate-900" : "text-slate-600"}`}>
          <dt>{k}</dt><dd>{val}</dd>
        </div>
      ))}
    </dl>
  );
}
