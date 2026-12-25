import Link from "next/link";
import { estadoPedidoLabel, estadoPedidoColor, fmtCLP } from "@/lib/dominio/pedidos";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { sesionAbierta } from "../actions";
import { avanzarPedido, cobrarYEntregar } from "./actions";
import AutoRefrescar from "./AutoRefrescar";
import BotonesCobro from "./BotonesCobro";
import { ERROR_COBRO, pedidosDelLocal } from "./datos";

export const dynamic = "force-dynamic";

const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
const canalIcono: Record<string, string> = { online: "🌐", whatsapp: "💬", instagram: "📷", llamada: "📞", agenda: "📅", sala: "🏪", preventa: "📲" };
const entregaLabel: Record<string, string> = { retiro: "🏪 Retiro", despacho: "🛵 Despacho", reparto: "🚚 Reparto" };

export default async function PedidosLocal({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [sp, pedidos, sesion] = await Promise.all([searchParams, pedidosDelLocal(), sesionAbierta()]);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <AutoRefrescar />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">📋 Pedidos por preparar</h1>
          <p className="text-sm text-slate-500">Se actualiza solo. Prepara y avanza el estado.</p>
        </div>
        <span className="rounded-full bg-red-600 px-3 py-1 text-sm font-extrabold text-white">{pedidos.length}</span>
      </div>

      {sp.ok && <p className="rounded-xl bg-green-100 p-3 text-sm font-bold text-green-800">✓ Pedido cobrado y entregado: {fmtCLP(Number(sp.ok) || 0)}. Ya quedó en las ventas de hoy.</p>}
      {sp.error && <p className="rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">{ERROR_COBRO[sp.error] ?? "No se pudo cobrar. Inténtalo de nuevo."}</p>}

      {pedidos.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">✅ No hay pedidos pendientes. ¡Todo al día!</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {pedidos.map((p) => {
            const c = estadoPedidoColor[p.estado] ?? { color: "#334155", bg: "#e2e8f0" };
            const pagado = p.pagado || p.venta?.estadoPago === "pagado";
            const esNuevo = p.estado === "solicitud";
            // Reparto: mensaje con todos los datos para el repartidor (propio o moto arrendada).
            const esDelivery = p.tipoEntrega === "delivery" || p.tipoEntrega === "despacho" || p.tipoEntrega === "reparto";
            const mapa = p.negocio?.latitud != null && p.negocio?.longitud != null ? `https://www.google.com/maps?q=${p.negocio.latitud},${p.negocio.longitud}` : "";
            const msgReparto =
              `🛵 Reparto Benechito\n` +
              `👤 ${p.negocio?.nombreNegocio ?? "Cliente"}${p.negocio?.whatsapp ? ` · ${p.negocio.whatsapp}` : ""}\n` +
              (p.negocio?.direccion ? `🏠 ${p.negocio.direccion}\n` : "") +
              (mapa ? `📍 ${mapa}\n` : "") +
              (p.fechaAgenda ? `📅 ${new Date(p.fechaAgenda).toLocaleDateString("es-CL", { day: "2-digit", month: "short" })} ${fmtHora(p.fechaAgenda)}\n` : "") +
              `📦 Pedido:\n${p.items.map((it) => `• ${it.cantidad}x ${it.producto.nombre}${it.sabor ? ` (${it.sabor})` : ""}`).join("\n")}\n` +
              `${pagado ? "💰 Pagado" : `⏳ Cobrar ${fmtCLP(p.total)}`}`;
            const waReparto = `https://wa.me/?text=${encodeURIComponent(msgReparto)}`;
            return (
              <li key={p.id} className={`rounded-2xl border bg-white p-4 shadow-sm ${esNuevo ? "border-amber-400 ring-2 ring-amber-200" : "border-slate-200"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">{canalIcono[p.canal] ?? "🛒"} {p.negocio?.nombreNegocio ?? "Cliente"}</p>
                    <p className="text-xs text-slate-500">{(p.tipoEntrega ? (entregaLabel[p.tipoEntrega] ?? p.tipoEntrega) : "—")} · pedido 🕐 {fmtHora(p.createdAt)}{p.notas ? ` · ${p.notas}` : ""}</p>
                    {p.fechaAgenda && (
                      <p className="mt-0.5 inline-block rounded-md bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-800">
                        📅 Para: {new Date(p.fechaAgenda).toLocaleDateString("es-CL", { weekday: "short", day: "2-digit", month: "short" })} · {fmtHora(p.fechaAgenda)}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="rounded-full px-2.5 py-1 text-xs font-bold" style={{ color: c.color, backgroundColor: c.bg }}>{estadoPedidoLabel[p.estado] ?? p.estado}</span>
                    {pagado ? (
                      <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-extrabold text-green-700">💰 Pagado</span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-800">⏳ Por cobrar</span>
                    )}
                  </div>
                </div>

                {p.aviso && <p className={`mt-1.5 text-xs font-semibold ${p.aviso.ok ? "text-slate-500" : "rounded-lg bg-amber-50 px-2 py-1.5 text-amber-900"}`}>{p.aviso.texto}</p>}

                <ul className="mt-2 rounded-lg bg-slate-50 p-2 text-sm">
                  {p.items.map((it) => (
                    <li key={it.id} className="flex justify-between py-0.5">
                      <span className="text-slate-700">{it.cantidad}x {it.producto.nombre}{it.sabor && <span className="block text-xs font-semibold text-[#b45309]">🍧 {it.sabor}</span>}</span>
                      <span className="ml-2 shrink-0 text-slate-500">{fmtCLP(Number(it.precioUnit) * it.cantidad)}</span>
                    </li>
                  ))}
                  <li className="mt-1 flex justify-between border-t border-slate-200 pt-1.5 text-base font-extrabold text-slate-900">
                    <span>{pagado ? "Total (ya pagado)" : "Total por cobrar"}</span><span>{fmtCLP(p.total)}</span>
                  </li>
                </ul>

                {p.listo && (sesion ? (
                  <form action={cobrarYEntregar} className="mt-3 rounded-xl border-2 border-[#1479c4]/30 bg-[#1479c4]/5 p-3">
                    <input type="hidden" name="pedidoId" value={p.id} />
                    {pagado ? (
                      <BotonEnviar className="w-full rounded-lg bg-[#0f766e] py-3 text-sm font-extrabold text-white active:scale-95 disabled:opacity-60">🛵 Entregar (ya está pagado)</BotonEnviar>
                    ) : (
                      <>
                        <p className="text-center text-sm font-extrabold text-slate-900">Cobrar {fmtCLP(p.total)} y entregar. ¿Cómo paga?</p>
                        <BotonesCobro />
                        {p.factura && (
                          <label className="mt-2 flex items-center justify-between gap-2 text-xs font-bold text-slate-600">
                            Pidió factura
                            <select name="tipoDocumento" defaultValue="factura" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800">
                              <option value="factura">Factura</option>
                              <option value="boleta">Boleta</option>
                            </select>
                          </label>
                        )}
                      </>
                    )}
                  </form>
                ) : (
                  <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-800">Para cobrarlo y entregarlo, <Link href="/caja" className="underline">abre la caja</Link>.</p>
                ))}

                <div className="mt-3 flex items-center gap-2">
                  {p.siguiente && !p.listo && (
                    <form action={avanzarPedido} className="flex-1">
                      <input type="hidden" name="pedidoId" value={p.id} />
                      <input type="hidden" name="estado" value={p.siguiente} />
                      <BotonEnviar className="w-full rounded-lg bg-[#0f766e] py-2.5 text-sm font-extrabold text-white active:scale-95 disabled:opacity-60">
                        {p.estado === "preparacion" ? "✅ Marcar Listo" : "▶️ Empezar a preparar"}
                      </BotonEnviar>
                    </form>
                  )}
                  {esDelivery && (
                    <a href={waReparto} target="_blank" rel="noopener" className="shrink-0 rounded-lg bg-[#0f766e] px-3 py-2.5 text-xs font-extrabold text-white" title="Enviar los datos al repartidor (propio o moto)">🛵 A reparto</a>
                  )}
                  {p.negocio?.latitud != null && p.negocio?.longitud != null && (
                    <a href={`https://www.google.com/maps?q=${p.negocio.latitud},${p.negocio.longitud}`} target="_blank" rel="noopener" className="shrink-0 rounded-lg bg-[#1479c4] px-3 py-2.5 text-sm font-bold text-white" title="Ubicación del cliente">📍</a>
                  )}
                  {p.negocio?.whatsapp && (
                    <a href={`https://wa.me/${p.negocio.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener" className="shrink-0 rounded-lg bg-[#25D366] px-3 py-2.5 text-sm font-bold text-white">💬</a>
                  )}
                </div>

                {p.listo && !pagado && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs font-semibold text-slate-500">¿Ya lo cobraste en la caja como venta?</summary>
                    <form action={avanzarPedido} className="mt-1.5">
                      <input type="hidden" name="pedidoId" value={p.id} />
                      <input type="hidden" name="estado" value="entregado" />
                      <BotonEnviar className="w-full rounded-lg bg-slate-100 py-2.5 text-sm font-bold text-slate-700 disabled:opacity-60">Entregar sin cobrar de nuevo</BotonEnviar>
                    </form>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
