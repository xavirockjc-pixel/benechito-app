import Link from "next/link";
import { estadoPedidoLabel, fmtCLP } from "@/lib/dominio/pedidos";
import { fotoCorta, fotoProducto } from "@/lib/dominio/fotos-producto";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import { sesionAbierta } from "../actions";
import { avanzarPedido, cobrarYEntregar, devolverALista, quitarAtrasados, quitarDelLocal, yaEntregado } from "./actions";
import AutoRefrescar from "./AutoRefrescar";
import BotonesCobro from "./BotonesCobro";
import { Cancelar, Preguntar } from "./AvisarCliente";
import { lugarRetiro } from "@/lib/dominio/estado-pedido";
import PagoPedido from "@/app/_shared/PagoPedido";
import ResumenSectores from "@/app/_shared/ResumenSectores";
import { hayCuenta } from "@/lib/dominio/pagar-pedido";
import { resumenSectores } from "@/lib/dominio/resumen-sectores";
import { ERROR_COBRO, GRUPOS, HECHO, cerradosDelLocal, pedidosDelLocal, type PedidoLocal } from "./datos";

export const dynamic = "force-dynamic";

const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
const entregaLabel: Record<string, string> = { retiro: "Retira", local: "Retira", despacho: "Despacho", delivery: "Despacho", reparto: "Reparto" };

type Sesion = Awaited<ReturnType<typeof sesionAbierta>>;
const conDevolver = ["cancelado", "quitado", "entregado"];

export default async function PedidosLocal({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; hecho?: string; avisados?: string }> }) {
  const [sp, pedidos, sesion, cerrados, sectores, cuenta] = await Promise.all([searchParams, pedidosDelLocal(), sesionAbierta(), cerradosDelLocal(), resumenSectores(), hayCuenta()]);
  const grupos = GRUPOS.map((g) => ({ ...g, lista: pedidos.filter((p) => p.grupo === g.id) })).filter((g) => g.lista.length > 0);
  const quitables = pedidos.filter((p) => p.atrasado && !p.pagadoYa && !p.venta).length;
  const hecho = sp.hecho && HECHO[sp.hecho] ? sp.hecho : null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <AutoRefrescar />
      <h1>Pedidos</h1>

      {sp.ok && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">Pedido cobrado y entregado: {fmtCLP(Number(sp.ok) || 0)}</p>}
      {hecho && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">{HECHO[hecho]}{conDevolver.includes(hecho) ? " Si fue un error, devuélvelo más abajo." : ""}</p>}
      {sp.error && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 font-bold text-red-800">{ERROR_COBRO[sp.error] ?? "No se pudo. Inténtalo de nuevo."}</p>}

      {sp.avisados && <p role="status" className="rounded-2xl bg-[#dff4e6] px-4 py-3 font-bold text-[#125c30]">{Number(sp.avisados) === 1 ? "Le avisamos a 1 cliente." : `Les avisamos a ${Number(sp.avisados) || 0} clientes.`}</p>}
      <ResumenSectores sectores={sectores} volver="/caja/pedidos" />

      {pedidos.length === 0 && (
        <div className="py-12 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/flotantes/tuyyo-grande.webp" alt="" className="mx-auto h-36 w-auto" />
          <p className="l-num mt-4 text-xl">No hay pedidos por preparar</p>
        </div>
      )}
      {grupos.map((g) => (
        <section key={g.id} aria-label={g.titulo} className="!mt-6">
          <div className="mb-3 flex min-h-11 items-center justify-between gap-3">
            <h2 className="text-lg">{g.titulo} <span className="l-num text-slate-500">{g.lista.length}</span></h2>
            {g.id === "atrasado" && quitables > 1 && (
              <form action={quitarAtrasados}><BotonEnviar enviando="Quitando…" className="min-h-11 rounded-xl bg-slate-200 px-4 font-extrabold text-slate-800">Quitar los {quitables}</BotonEnviar></form>
            )}
          </div>
          {g.id === "atrasado" && <p className="-mt-2 mb-3 text-slate-500">Quitar no le avisa al cliente. Ya se entregó es si pagó en la caja: no suma otra venta.</p>}
          <ul className="space-y-4">{g.lista.map((p) => <Ficha key={p.id} p={p} sesion={sesion} cuenta={cuenta} />)}</ul>
        </section>
      ))}

      {cerrados.length > 0 && (
        <details className="l-mas !mt-6" open={Boolean(hecho && conDevolver.includes(hecho))}>
          <summary>Cancelados y quitados esta semana</summary>
          <ul className="mt-1 divide-y divide-slate-200">
            {cerrados.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0 leading-snug">
                  <b>{p.negocio?.nombreNegocio ?? "Cliente"}</b> <span className="l-num text-slate-500">{fmtCLP(p.total)}</span>
                  <p className="text-slate-500">{p.cierreMotivo}. {p.cierrePor}{p.cierreEn && `, ${p.cierreEn.toLocaleDateString("es-CL", { weekday: "short", day: "numeric" })} ${fmtHora(p.cierreEn)}`}</p>
                  {p.cliente && <p className={`text-sm font-bold ${p.cliente.ok ? "text-green-700" : "text-[#8a4a00] dark:text-[#ffc27a]"}`}>{p.cliente.texto}</p>}
                  {p.pagado && p.estado !== "entregado" && <p className="text-sm font-bold text-red-700">Hay que devolverle {fmtCLP(p.total)}</p>}
                </div>
                <form action={devolverALista}>
                  <input type="hidden" name="pedidoId" value={p.id} />
                  <BotonEnviar enviando="…" className="min-h-11 rounded-xl bg-slate-100 px-3.5 text-sm font-extrabold text-[#0f5f9c]">Devolver</BotonEnviar>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Ficha({ p, sesion, cuenta }: { p: PedidoLocal; sesion: Sesion; cuenta: boolean }) {
            const pagado = p.pagadoYa;
            const esNuevo = p.estado === "solicitud" && !p.atrasado;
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
              <li className={`l-carta ${esNuevo ? "!border-2 !border-[#f28a1e]" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-xl leading-tight">{p.negocio?.nombreNegocio ?? "Cliente"}</h2>
                    <p className="text-slate-500">
                      {p.tipoEntrega ? entregaLabel[p.tipoEntrega] ?? p.tipoEntrega : "Pedido"}, {p.fechaAgenda
                        ? <b className="text-[#8a4a00] dark:text-[#ffc27a]">{new Date(p.fechaAgenda).toLocaleDateString("es-CL", { weekday: "long", day: "numeric" })} a las {fmtHora(p.fechaAgenda)}</b>
                        : `entró ${p.createdAt.toDateString() === new Date().toDateString() ? "" : `el ${p.createdAt.toLocaleDateString("es-CL", { weekday: "long", day: "numeric" })} `}a las ${fmtHora(p.createdAt)}`}
                    </p>
                  </div>
                  <span className={esNuevo ? "l-tag" : "shrink-0 whitespace-nowrap rounded-full bg-[#e2f1fc] px-3 py-1 text-sm font-extrabold text-[#0d4f84]"}>{esNuevo ? "Nuevo" : p.estado === "solicitud" ? "Sin aceptar" : p.estado === "confirmado" ? "Aceptado" : estadoPedidoLabel[p.estado] ?? p.estado}</span>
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
                {p.agendado && !p.fechaAgenda && !p.listo && p.estado !== "preparacion" && <p className="mt-2 font-bold text-[#8a4a00] dark:text-[#ffc27a]">Agendado: avísale cuando se pueda.</p>}
                {p.nota && <p className="mt-2 font-bold">{p.nota}</p>}
                {p.esperaMotivo && <p className="mt-2 font-bold text-[#8a4a00] dark:text-[#ffc27a]">{p.esperaMotivo}. Se le preguntó si agenda o retira.</p>}
                {p.cliente && <p className={`mt-2 text-sm font-bold ${p.cliente.ok ? "text-green-700" : "text-[#8a4a00] dark:text-[#ffc27a]"}`}>{p.cliente.texto}</p>}
                {p.aviso && !p.aviso.ok && <p className="mt-2 text-sm font-bold text-[#8a4a00] dark:text-[#ffc27a]">{p.aviso.texto}</p>}

                <div className="mt-3 flex items-baseline justify-between">
                  {pagado ? <b className="rounded-full bg-[#dff4e6] px-3 py-1 text-[#125c30]">Pagado</b> : <span className="text-slate-500">Total</span>}
                  <b className="l-num text-2xl">{fmtCLP(p.total)}</b>
                </div>

                <PagoPedido p={{ ...p, pagado }} volver="/caja/pedidos" hayCuenta={cuenta} conTelefono={Boolean(p.negocio?.whatsapp)} />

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

                {p.atrasado && !p.listo && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <form action={quitarDelLocal}>
                      <input type="hidden" name="pedidoId" value={p.id} />
                      <BotonEnviar enviando="Quitando…" className="l-b">Quitar</BotonEnviar>
                    </form>
                    <form action={yaEntregado}>
                      <input type="hidden" name="pedidoId" value={p.id} />
                      <BotonEnviar enviando="Guardando…" className="l-g !min-h-[52px]">Ya se entregó</BotonEnviar>
                    </form>
                  </div>
                )}

                {p.siguiente && !p.atrasado && (
                  <form action={avanzarPedido} className="mt-3">
                    <input type="hidden" name="pedidoId" value={p.id} />
                    <input type="hidden" name="estado" value={p.siguiente.estado} />
                    <BotonEnviar className="l-b">{p.siguiente.texto}</BotonEnviar>
                  </form>
                )}

                <div className="mt-1 flex flex-wrap gap-x-5">
                  {p.negocio?.whatsapp && <a href={`https://wa.me/${p.negocio.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener" className={enlace}>Escribirle</a>}
                  {esDelivery && <a href={`https://wa.me/?text=${encodeURIComponent(msgReparto)}`} target="_blank" rel="noopener" className={enlace}>Mandar a reparto</a>}
                  {mapa && <a href={mapa} target="_blank" rel="noopener" className={enlace}>Ver mapa</a>}
                </div>

                {p.siguiente && p.atrasado && (
                  <details className="l-mas mt-1">
                    <summary className="text-slate-500">Todavía lo van a retirar</summary>
                    <form action={avanzarPedido} className="mt-2">
                      <input type="hidden" name="pedidoId" value={p.id} />
                      <input type="hidden" name="estado" value={p.siguiente.estado} />
                      <BotonEnviar className="l-g">{p.siguiente.texto}</BotonEnviar>
                    </form>
                  </details>
                )}
                {p.negocio?.whatsapp && !p.atrasado && !p.listo && !p.esperaMotivo && (
                  <details className="l-mas mt-1">
                    <summary className="text-slate-500">{esDelivery ? "Fuera de zona o falta un producto" : "Falta un producto"}</summary>
                    <Preguntar pedidoId={p.id} nombre={p.nombre} local={lugarRetiro()} reparto={esDelivery} productos={p.productos} />
                  </details>
                )}
                {!p.venta && (
                  <details className="l-mas mt-1">
                    <summary className="text-slate-500">Cancelar pedido</summary>
                    <Cancelar pedidoId={p.id} nombre={p.nombre} tel={Boolean(p.negocio?.whatsapp)} pagado={pagado ? p.total : 0} />
                  </details>
                )}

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
}
