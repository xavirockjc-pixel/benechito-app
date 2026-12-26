import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { maquinaDeNotas } from "@/lib/dominio/cuadre-caja";
import { mesActualStr, rangoMes, sumarMes } from "@/lib/dominio/sueldos";
import { cuentaDelMes, ivaDe } from "@/lib/dominio/facturas-calculo";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import Pestanas from "../Pestanas";
import { guardarBoletas } from "../actions";

export const dynamic = "force-dynamic";
const N = (n: number) => n.toLocaleString("es-CL");
const TARJETA = ["debito", "tarjeta"];

/** Lo vendido en el mes, según cómo se documentó, contra las facturas y boletas de verdad. */
export default async function CuentaDelMes({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.mes ?? "") ? sp.mes! : mesActualStr();
  const { inicio, fin, label } = rangoMes(mes), enMes = { gte: inicio, lt: fin };
  const [ventas, facturas, cierres, boletas] = await Promise.all([
    prisma.venta.findMany({
      where: { fecha: enMes },
      select: { id: true, total: true, documento: true, sesionCajaId: true, pagos: { select: { medio: true, monto: true } }, documentos: { where: { tipo: "factura" }, select: { estado: true, montoTotal: true, rutCalza: true } } },
    }),
    prisma.documentoVenta.findMany({ where: { tipo: "factura", estado: { notIn: ["pendiente", "rechazado"] }, fechaEmision: enMes }, select: { id: true, montoNeto: true, iva: true, montoTotal: true, venta: { select: { fecha: true } } } }),
    prisma.sesionCaja.findMany({ where: { fechaApertura: enMes, estado: "cerrada" }, select: { notas: true } }),
    prisma.boletasMes.findUnique({ where: { mes } }),
  ]);
  const lista = ventas.map((v) => ({
    id: v.id, total: Number(v.total), documento: v.documento, caja: Boolean(v.sesionCajaId),
    conTarjeta: v.pagos.filter((p) => TARJETA.includes(p.medio)).reduce((s, p) => s + Number(p.monto), 0),
    factura: v.documentos[0] ? { hecha: !["pendiente", "rechazado"].includes(v.documentos[0].estado), total: Number(v.documentos[0].montoTotal), rutCalza: v.documentos[0].rutCalza } : null,
  }));
  const c = cuentaDelMes(lista, facturas.map((f) => ({ id: f.id, neto: Number(f.montoNeto ?? 0), iva: Number(f.iva ?? 0), total: Number(f.montoTotal), deOtroMes: f.venta.fecha < inicio || f.venta.fecha >= fin })));
  const maquina = cierres.map((x) => maquinaDeNotas(x.notas)), anotados = maquina.filter((x): x is number => x !== null);
  const enMaquina = anotados.reduce((s, x) => s + x, 0), tarjetaCaja = lista.filter((v) => v.caja).reduce((s, v) => s + v.conTarjeta, 0);
  const difFactura = c.hechas.total - c.factura.total, difBoleta = boletas ? boletas.total - c.boleta.total : 0;
  const facturasBien = c.porHacer.n === 0 && c.distintas === 0 && c.rutMalo === 0;

  return (
    <div className="space-y-5">
      <Pestanas activa="mes" />
      <h1>Cuenta del mes</h1>
      <div className="flex items-center justify-between font-bold">
        <Link href={`?mes=${sumarMes(mes, -1)}`} className="py-2 text-[#0f5f9c] underline dark:text-[#8ccbf5]">Anterior</Link>
        <span className="text-lg first-letter:uppercase">{label}</span>
        {mes < mesActualStr() ? <Link href={`?mes=${sumarMes(mes, 1)}`} className="py-2 text-[#0f5f9c] underline dark:text-[#8ccbf5]">Siguiente</Link> : <span className="w-16" />}
      </div>

      <section aria-label="Lo vendido" className="l-carta">
        <h2 className="text-xl">Lo vendido</h2>
        <ul className="mt-2 divide-y divide-slate-200">
          <Fila t="Con factura" n={c.factura.n} v={c.factura.total} />
          <Fila t="Con boleta" n={c.boleta.n} v={c.boleta.total} />
          <Fila t="Sin documento" n={c.sin.n} v={c.sin.total} ojo={c.sin.n > 0} />
        </ul>
        <p className="flex items-baseline justify-between border-t-2 border-[#13293d] pt-3 text-xl font-bold dark:border-slate-500"><span>Total</span><b className="l-num text-3xl">{fmtCLP(c.ventas.total)}</b></p>
      </section>

      <section aria-label="IVA de lo vendido" className="l-carta">
        <h2 className="text-xl">IVA de lo vendido</h2>
        <ul className="mt-2 divide-y divide-slate-200">
          <li className="flex justify-between gap-3 py-2.5"><span>De las facturas hechas</span><b className="tabular-nums">{fmtCLP(c.hechas.iva)}</b></li>
          <li className="flex justify-between gap-3 py-2.5"><span>De las ventas con boleta</span><b className="tabular-nums">{fmtCLP(c.boleta.iva)}</b></li>
        </ul>
        <p className="flex items-baseline justify-between border-t-2 border-[#13293d] pt-3 text-xl font-bold dark:border-slate-500"><span>Total IVA</span><b className="l-num text-3xl">{fmtCLP(c.hechas.iva + c.boleta.iva)}</b></p>
        {(c.porHacer.n > 0 || c.sin.n > 0) && (
          <p className="mt-2 text-slate-500">No suma {[c.porHacer.n > 0 && `${fmtCLP(c.porHacer.iva)} de facturas por hacer`, c.sin.n > 0 && "las ventas sin documento"].filter(Boolean).join(" ni ")}.</p>
        )}
      </section>

      <section aria-label="Facturas" className="l-carta space-y-2">
        <h2 className="text-xl">Facturas</h2>
        <p className="flex justify-between gap-3"><span>Hechas en el mes <b>{N(c.hechas.n)}</b></span><b className="tabular-nums">{fmtCLP(c.hechas.total)}</b></p>
        <p className="flex justify-between gap-3 text-slate-500"><span>Neto {fmtCLP(c.hechas.neto)}, IVA {fmtCLP(c.hechas.iva)}</span></p>
        <p className="flex justify-between gap-3"><span>Ventas con factura <b>{N(c.factura.n)}</b></span><b className="tabular-nums">{fmtCLP(c.factura.total)}</b></p>
        {facturasBien && difFactura === 0 ? (c.factura.n > 0 && <Bien>Calzan.</Bien>) : (
          <Ojo>
            {difFactura !== 0 && <p>Diferencia: {fmtCLP(Math.abs(difFactura))} {difFactura > 0 ? "de más" : "de menos"} en facturas.</p>}
            {c.porHacer.n > 0 && <p><Link href="/admin/facturas" className="underline">{c.porHacer.n === 1 ? "Falta hacer 1" : `Faltan por hacer ${c.porHacer.n}`}</Link>, por {fmtCLP(c.porHacer.total)}.</p>}
            {c.distintas > 0 && <p>{c.distintas === 1 ? "1 tiene" : `${c.distintas} tienen`} otro total que su venta.</p>}
            {c.rutMalo > 0 && <p>En {c.rutMalo === 1 ? "1" : c.rutMalo} no aparece el RUT del cliente.</p>}
            {c.deOtroMes.n > 0 && <p>{c.deOtroMes.n === 1 ? "1 es" : `${c.deOtroMes.n} son`} de ventas de otro mes, por {fmtCLP(c.deOtroMes.total)}.</p>}
          </Ojo>
        )}
        {c.facturaTarjeta.n > 0 && <p>{c.facturaTarjeta.n === 1 ? "1 venta con factura se pagó" : `${c.facturaTarjeta.n} ventas con factura se pagaron`} con tarjeta, por {fmtCLP(c.facturaTarjeta.total)}. Mira que la máquina no haya dado boleta además de la factura.</p>}
      </section>

      <section aria-label="Boletas" className="l-carta space-y-2">
        <h2 className="text-xl">Boletas</h2>
        <p className="flex justify-between gap-3"><span>Ventas con boleta <b>{N(c.boleta.n)}</b></span><b className="tabular-nums">{fmtCLP(c.boleta.total)}</b></p>
        {boletas && <p className="flex justify-between gap-3"><span>Boletas de verdad{boletas.cantidad != null ? <b> {N(boletas.cantidad)}</b> : ""}</span><b className="tabular-nums">{fmtCLP(boletas.total)}</b></p>}
        {boletas && (difBoleta === 0 ? <Bien>Calzan.</Bien> : <Ojo><p>{fmtCLP(Math.abs(difBoleta))} {difBoleta > 0 ? "más en boletas que en ventas anotadas con boleta." : "en ventas anotadas con boleta que no están en las boletas."}</p><p>Su IVA: {fmtCLP(ivaDe(Math.abs(difBoleta)))}.</p></Ojo>)}
        {!boletas && <p className="text-slate-500">La app sabe qué ventas se anotaron con boleta, pero no cuántas boletas salieron. Escribe el total del mes que muestra el SII y te digo si calza.</p>}
        <details className="l-mas" open={!boletas}>
          <summary>{boletas ? "Cambiar el total de boletas" : "Total de boletas del mes"}</summary>
          <form action={guardarBoletas} className="mt-2 space-y-2">
            <input type="hidden" name="mes" value={mes} />
            <div className="grid grid-cols-[2fr_1fr] gap-2">
              <label className="block text-sm text-slate-500">Total en pesos<input name="total" inputMode="numeric" autoComplete="off" defaultValue={boletas ? N(boletas.total) : ""} pattern="[0-9.]*" className="l-in mt-1" /></label>
              <label className="block text-sm text-slate-500">Cuántas<input name="cantidad" inputMode="numeric" autoComplete="off" defaultValue={boletas?.cantidad ?? ""} pattern="[0-9.]*" className="l-in mt-1" /></label>
            </div>
            <BotonEnviar className="l-g">Guardar</BotonEnviar>
          </form>
        </details>
        <div className="border-t border-slate-200 pt-2">
          <p className="flex justify-between gap-3"><span>Con tarjeta en la Caja</span><b className="tabular-nums">{fmtCLP(tarjetaCaja)}</b></p>
          {anotados.length > 0 && <p className="flex justify-between gap-3"><span>Según la máquina</span><b className="tabular-nums">{fmtCLP(enMaquina)}</b></p>}
          {cierres.length > anotados.length && <p className="text-slate-500">{anotados.length === 0 ? "Ningún cierre del mes anotó" : `${cierres.length - anotados.length} de ${cierres.length} cierres no anotaron`} el total de la máquina, así que {anotados.length === 0 ? "no se puede comparar." : "la comparación no está completa."}</p>}
        </div>
      </section>

      <p className="text-slate-500">Es una ayuda para revisar. No reemplaza tu declaración ni a tu contador.</p>
    </div>
  );
}

function Fila({ t, n, v, ojo = false }: { t: string; n: number; v: number; ojo?: boolean }) {
  return <li className="flex justify-between gap-3 py-2.5"><span className={ojo ? "font-bold text-[#8a4a00] dark:text-[#ffc27a]" : ""}>{t} <b>{N(n)}</b></span><b className="tabular-nums">{fmtCLP(v)}</b></li>;
}
function Bien({ children }: { children: React.ReactNode }) { return <p className="rounded-2xl bg-[#dff4e6] px-4 py-2.5 font-bold text-[#125c30]">✓ {children}</p>; }
function Ojo({ children }: { children: React.ReactNode }) { return <div className="space-y-1 rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">{children}</div>; }
