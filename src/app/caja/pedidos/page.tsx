import Link from "next/link";
import { estadoPedidoLabel, fmtCLP } from "@/lib/dominio/pedidos";
import { fotoCorta, fotoProducto } from "@/lib/dominio/fotos-producto";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { sesionAbierta } from "../actions";
import { avanzarPedido, cobrarYEntregar } from "./actions";
import AutoRefrescar from "./AutoRefrescar";
import BotonesCobro from "./BotonesCobro";
import { ERROR_COBRO, pedidosDelLocal } from "./datos";

export const dynamic = "force-dynamic";

const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
const entregaLabel: Record<string, string> = { retiro: "Retira", local: "Retira", despacho: "Despacho", delivery: "Despacho", reparto: "Reparto" };

export default async function PedidosLocal({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [sp, pedidos, sesion] = await Promise.all([searchParams, pedidosDelLocal(), sesionAbierta()]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <AutoRefrescar />
      <h1>Pedidos</h1>

      {sp.ok && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">Pedido cobrado y entregado: {fmtCLP(Number(sp.ok) || 0)}</p>}
      {sp.error && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-bold text-red-800">{ERROR_COBRO[sp.error] ?? "No se pudo cobrar. Inténtalo de nuevo."}</p>}

      {pedidos.length === 0 ? (
        <div className="py-12 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/flotantes/tuyyo-grande.webp" alt="" className="mx-auto h-36 w-auto" />
          <p className="l-num mt-4 text-xl">No hay pedidos por preparar</p>
        </div>
      ) : (
        <ul className="space-y-4">
          {pedidos.map((p) => {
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
            const enlace = "py-2 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]";
            return (
              <li key={p.id} className={`l-carta ${esNuevo ? "!border-2 !border-[#f28a1e]" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-xl leading-tight">{p.negocio?.nombreNegocio ?? "Cliente"}</h2>
                    <p className="text-slate-500">
                      {p.tipoEntrega ? entregaLabel[p.tipoEntrega] ?? p.tipoEntrega : "Pedido"}, {p.fechaAgenda
                        ? <b className="text-[#8a4a00] dark:text-[#ffc27a]">{new Date(p.fechaAgenda).toLocaleDateString("es-CL", { weekday: "long", day: "numeric" })} a las {fmtHora(p.fechaAgenda)}</b>
                        : `entró a las ${fmtHora(p.createdAt)}`}
                    </p>
                  </div>
                  <span className={esNuevo ? "l-tag" : "rounded-full bg-[#e2f1fc] px-3 py-1 text-sm font-extrabold text-[#0d4f84]"}>{esNuevo ? "Nuevo" : estadoPedidoLabel[p.estado] ?? p.estado}</span>
                </div>

                <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
                  {p.items.map((it) => {
                    const foto = fotoProducto(it.producto.nombre, fotoCorta(it.productoId, it.producto.fotoUrl));
                    return (
                      <li key={it.id} className="flex items-center gap-3 py-2.5">
                        <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl" style={{ background: foto?.fondo ?? "#d6ecfb" }}>
                          {foto
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={foto.src} alt="" className={foto.recorte ? "h-[90%] w-[90%] object-contain" : "h-full w-full object-cover"} />
                            : <span className="l-num text-lg text-[#0f5e9c]">{it.producto.nombre.slice(0, 1)}</span>}
                        </span>
                        <span className="min-w-0 flex-1 leading-tight"><span className="block font-bold">{it.producto.nombre}</span>{it.sabor && <span className="text-[#8a4a00] dark:text-[#ffc27a]">{it.sabor}</span>}</span>
                        <b className="l-num shrink-0 text-2xl">{it.cantidad}</b>
                      </li>
                    );
                  })}
                </ul>
                {p.nota && <p className="mt-2 font-bold">{p.nota}</p>}
                {p.aviso && !p.aviso.ok && <p className="mt-2 text-sm font-bold text-[#8a4a00] dark:text-[#ffc27a]">{p.aviso.texto}</p>}

                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-slate-500">{pagado ? "Ya está pagado" : "Por cobrar"}</span>
                  <b className="l-num text-2xl">{fmtCLP(p.total)}</b>
                </div>

                {p.listo && (sesion ? (
                  <form action={cobrarYEntregar} className="mt-3">
                    <input type="hidden" name="pedidoId" value={p.id} />
                    {pagado ? <BotonEnviar className="l-b">Entregar</BotonEnviar> : (
                      <>
                        <p className="font-bold">¿Cómo paga? Se cobra y se entrega</p>
                        <BotonesCobro />
                        {p.factura && (
                          <label className="mt-2 flex items-center justify-between gap-3 font-bold">Pidió factura
                            <select name="tipoDocumento" defaultValue="factura" className="l-in !w-36">
                              <option value="factura">Factura</option>
                              <option value="boleta">Boleta</option>
                            </select>
                          </label>
                        )}
                      </>
                    )}
                  </form>
                ) : (
                  <Link href="/caja" className="l-g mt-3">Abre la caja para cobrarlo</Link>
                ))}

                {p.siguiente && !p.listo && (
                  <form action={avanzarPedido} className="mt-3">
                    <input type="hidden" name="pedidoId" value={p.id} />
                    <input type="hidden" name="estado" value={p.siguiente} />
                    <BotonEnviar className="l-b">{p.estado === "preparacion" ? "Marcar listo" : "Empezar a preparar"}</BotonEnviar>
                  </form>
                )}

                <div className="mt-1 flex flex-wrap gap-x-5">
                  {p.negocio?.whatsapp && <a href={`https://wa.me/${p.negocio.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener" className={enlace}>Escribirle</a>}
                  {esDelivery && <a href={`https://wa.me/?text=${encodeURIComponent(msgReparto)}`} target="_blank" rel="noopener" className={enlace}>Mandar a reparto</a>}
                  {mapa && <a href={mapa} target="_blank" rel="noopener" className={enlace}>Ver mapa</a>}
                </div>

                {p.listo && !pagado && (
                  <details className="l-mas mt-1">
                    <summary className="text-slate-500">Ya lo cobré en la caja</summary>
                    <form action={avanzarPedido} className="mt-2">
                      <input type="hidden" name="pedidoId" value={p.id} />
                      <input type="hidden" name="estado" value="entregado" />
                      <BotonEnviar className="l-g">Entregar sin cobrar de nuevo</BotonEnviar>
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
