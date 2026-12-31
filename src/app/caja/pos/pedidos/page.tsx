import { estadoPedidoLabel, fmtCLP } from "@/lib/dominio/pedidos";
import { avanzarPedido, cancelarDelLocal, cobrarYEntregar, devolverALista, preguntarDelLocal, promoArmada, quitarDelLocal, yaEntregado } from "../../pedidos/actions";
import { MOTIVOS } from "@/lib/dominio/cierre-pedido";
import { ERROR_COBRO, GRUPOS, HECHO, cerradosDelLocal, pedidosDelLocal } from "../../pedidos/datos";
import { moverPago } from "@/app/_shared/mover-pago";
import { estadoDelPago } from "@/lib/dominio/pago-pedido";
import { hayCuenta } from "@/lib/dominio/pagar-pedido";
import { diaCorto, fechaDeHoy, llegoEl } from "@/lib/dominio/dias-pedido";
import { fechaEnPalabras } from "@/lib/dominio/reparto-zona";
import { claveArmar, promosParaArmar } from "@/lib/dominio/promos-vendedor";
import { guardarDia } from "@/app/_shared/elegir-dia";
import { sesionAbierta } from "../../actions";
import NavPOS from "../NavPOS";
import { POS_CSS } from "../estilos";

// Pedidos en la máquina del local (Chrome 56): sin Tailwind ni React en el cliente.
// Cada botón es un formulario nativo que vuelve a esta misma pantalla.
export const dynamic = "force-dynamic";

const RUTA = "/caja/pos/pedidos";
const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
const fmtDia = (d: Date) => new Date(d).toLocaleDateString("es-CL", { weekday: "short", day: "2-digit", month: "short" });

export default async function PedidosPOS({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; hecho?: string }> }) {
  const [sp, pedidos, sesion, cerrados, promos, cuenta] = await Promise.all([searchParams, pedidosDelLocal(), sesionAbierta(), cerradosDelLocal(), promosParaArmar(), hayCuenta()]);
  return (
    <div className="posx-root">
      <style dangerouslySetInnerHTML={{ __html: POS_CSS }} />
      <header className="posx-head">
        <a href="/caja/pos" className="posx-head-back">←</a>
        <div className="posx-head-brand"><span className="posx-title">📋 Pedidos por preparar</span></div>
      </header>
      <NavPOS activa="pedidos" enPantalla={[...pedidos.map((p) => p.id), ...promos.map((p) => claveArmar(p.id))]} />

      <div className="posx-sub">
        <div className="posx-sub-inner">
          {sp.ok && <p className="posx-ok">✓ Pedido cobrado y entregado: {fmtCLP(Number(sp.ok) || 0)}. Ya quedó en las ventas del día.</p>}
          {sp.error && <p className="posx-alerta">{ERROR_COBRO[sp.error] ?? "No se pudo. Inténtalo de nuevo."}</p>}
          {sp.hecho && HECHO[sp.hecho] && <p className="posx-ok">✓ {HECHO[sp.hecho]}</p>}
          {pedidos.length === 0 && promos.length === 0 && <p className="posx-vacio">No hay pedidos por preparar.</p>}

          {GRUPOS.map((g) => pedidos.filter((p) => p.grupo === g.id).map((p, n) => {
            const pago = estadoDelPago({ ...p, pagado: p.pagadoYa });
            const pagado = p.pagadoYa, esMoto = Boolean(p.tipoEntrega && !["retiro", "local"].includes(p.tipoEntrega));
            return (
              <div key={p.id}>
              {n === 0 && <h2 className="posx-paga">{g.titulo}</h2>}
              <div className="posx-card">
                <div className="posx-ped-top">
                  <b>{p.negocio?.nombreNegocio ?? "Cliente"}</b>
                  <span className="posx-ped-est">{estadoPedidoLabel[p.estado] ?? p.estado}</span>
                </div>
                <p className="posx-hint">
                  {esMoto ? "Va con reparto" : "Retira en el local"} · llegó {llegoEl(p.createdAt)}
                  {p.fechaAgenda ? ` · para el ${fmtDia(p.fechaAgenda)} ${fmtHora(p.fechaAgenda)}` : ""}
                  {p.negocio?.whatsapp ? ` · ${p.negocio.whatsapp}` : ""}
                </p>
                {p.notas && <p className="posx-hint">{p.notas}</p>}
                {p.esperaMotivo && <p className="posx-alerta">{p.esperaMotivo}. Se le preguntó si agenda o retira.</p>}
                {p.cliente && <p className={p.cliente.ok ? "posx-hint" : "posx-alerta"}>{p.cliente.texto}</p>}
                {p.aviso && <p className={p.aviso.ok ? "posx-hint" : "posx-alerta"}>{p.aviso.texto}</p>}

                <ul className="posx-ped-items">
                  {p.items.map((it, i) => (
                    <li key={it.id}>
                      <span>{it.cantidad} x {it.producto.nombre}{it.sabor && <small>{it.sabor}</small>}{p.stock && <small><b>{p.stock[i].detalle ?? p.stock[i].texto}</b></small>}</span>
                      <span>{fmtCLP(Number(it.precioUnit) * it.cantidad)}</span>
                    </li>
                  ))}
                </ul>
                <div className="posx-total-row"><span>{pagado ? "Pagado" : "Total"}</span><span>{fmtCLP(p.total)}</span></div>

                {pago && pago.id !== "pagado" && (
                  <>
                    <p className="posx-hint"><b>{pago.id === "entrega" ? pago.texto : `Transferencia: ${pago.texto.toLowerCase()}`}</b></p>
                    {pago.id === "falta" && p.estado !== "solicitud" && !p.datosPagoEn && <p className="posx-alerta">{cuenta ? "No se le mandó cómo pagar." : "No se le mandó cómo pagar: falta que el dueño escriba la cuenta."}</p>}
                    {(pago.id === "revisar" || (pago.id === "falta" && p.estado !== "solicitud")) && (
                      <form action={moverPago}>
                        <input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="volver" value={RUTA} />
                        {pago.id === "revisar"
                          ? <><button type="submit" name="accion" value="confirmar" className="posx-btn-primary">Llegó la plata a la cuenta</button><button type="submit" name="accion" value="sin" className="posx-btn-sec">El comprobante no sirve</button></>
                          : <><button type="submit" name="accion" value="comprobante" className="posx-btn-sec">Mandó el comprobante</button>{cuenta && p.negocio?.whatsapp && <button type="submit" name="accion" value="mandar" className="posx-btn-sec">Mandarle la cuenta</button>}</>}
                      </form>
                    )}
                  </>
                )}
                {p.agendado && !p.fechaAgenda && !p.listo && p.estado !== "preparacion" && <p className="posx-alerta">Agendado: avísale cuando se pueda.</p>}

                {p.atrasado && !p.listo && (
                  <>
                    <form action={quitarDelLocal}><input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="volver" value={RUTA} /><button type="submit" className="posx-btn-primary">Quitar de la lista</button></form>
                    <form action={yaEntregado}><input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="volver" value={RUTA} /><button type="submit" className="posx-btn-sec">Ya se entregó y pagó en la caja</button></form>
                  </>
                )}
                {p.siguiente && (
                  <form action={avanzarPedido}>
                    <input type="hidden" name="pedidoId" value={p.id} />
                    <input type="hidden" name="estado" value={p.siguiente.estado} />
                    <input type="hidden" name="volver" value={RUTA} />
                    <button type="submit" className={p.atrasado ? "posx-btn-sec" : "posx-btn-primary"}>{p.siguiente.texto}</button>
                  </form>
                )}

                {!p.listo && !p.venta && (
                  <details className="posx-ped-solo">
                    <summary>{p.fechaAgenda ? "Otro día" : "Elegir día"}</summary>
                    <form action={guardarDia}>
                      <input type="hidden" name="pedidoId" value={p.id} />
                      <input type="hidden" name="volver" value={RUTA} />
                      <label className="posx-lbl" htmlFor={`dia-${p.id}`}>Qué día</label>
                      <input id={`dia-${p.id}`} type="date" name="fecha" required min={fechaDeHoy()} defaultValue={p.dias[0]} className="posx-select posx-select-full" />
                      {!p.reparto && <><label className="posx-lbl" htmlFor={`hora-${p.id}`}>Hora</label><input id={`hora-${p.id}`} type="time" name="hora" required defaultValue="12:00" className="posx-select posx-select-full" /></>}
                      {p.dias.length > 0 && <p className="posx-hint">Días que sirven: {p.dias.map(fechaEnPalabras).join(", ")}.</p>}
                      <button type="submit" className="posx-btn-sec">{p.negocio?.whatsapp ? "Guardar y avisarle" : "Guardar"}</button>
                    </form>
                    {p.negocio?.whatsapp && p.dias.length > 0 && (
                      <form action={guardarDia}>
                        <input type="hidden" name="pedidoId" value={p.id} />
                        <input type="hidden" name="volver" value={RUTA} />
                        <button type="submit" name="accion" value="elige" className="posx-btn-sec">Que elija el cliente</button>
                      </form>
                    )}
                  </details>
                )}

                {p.listo && !sesion && <p className="posx-cuadre">Para cobrarlo y entregarlo, <a href="/caja/pos"><b>abre la caja</b></a>.</p>}
                {p.listo && sesion && (
                  <form action={cobrarYEntregar}>
                    <input type="hidden" name="pedidoId" value={p.id} />
                    <input type="hidden" name="volver" value={RUTA} />
                    {pagado ? (
                      <button type="submit" className="posx-btn-primary">Entregar (ya está pagado)</button>
                    ) : (
                      <>
                        {p.factura && (
                          <>
                            <label className="posx-lbl" htmlFor={`doc-${p.id}`}>Pidió factura</label>
                            <select id={`doc-${p.id}`} name="tipoDocumento" defaultValue="factura" className="posx-select posx-select-full">
                              <option value="factura">Factura</option>
                              <option value="boleta">Boleta</option>
                            </select>
                          </>
                        )}
                        <p className="posx-paga">¿Cómo paga los {fmtCLP(p.total)}?</p>
                        <p className="posx-hint">Al tocarlo queda cobrado y entregado.</p>
                        <div className="posx-medios">
                          <button type="submit" name="medio" value="efectivo" className="posx-medio posx-medio-ef"><i>💵</i>Efectivo</button>
                          <button type="submit" name="medio" value="debito" className="posx-medio posx-medio-tj"><i>💳</i>Tarjeta</button>
                          <button type="submit" name="medio" value="transferencia" className="posx-medio posx-medio-tr"><i>📲</i>Transferencia</button>
                        </div>
                      </>
                    )}
                  </form>
                )}
                {p.listo && !pagado && (
                  <details className="posx-ped-solo">
                    <summary>¿Ya lo cobraste en la caja como venta?</summary>
                    <form action={avanzarPedido}>
                      <input type="hidden" name="pedidoId" value={p.id} />
                      <input type="hidden" name="estado" value="entregado" />
                      <input type="hidden" name="volver" value={RUTA} />
                      <button type="submit" className="posx-btn-sec">Entregar sin cobrar de nuevo</button>
                    </form>
                  </details>
                )}
                {p.negocio?.whatsapp && !p.atrasado && !p.listo && !p.esperaMotivo && (
                  <details className="posx-ped-solo">
                    <summary>{esMoto ? "Fuera de zona o falta un producto" : "Falta un producto"}</summary>
                    <p className="posx-hint">Le llega un WhatsApp para que lo agende o lo retire.</p>
                    {esMoto && <form action={preguntarDelLocal}><input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="volver" value={RUTA} /><button type="submit" name="motivo" value="zona" className="posx-btn-sec">Está fuera de la zona de reparto</button></form>}
                    <form action={preguntarDelLocal}>
                      <input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="volver" value={RUTA} /><input type="hidden" name="motivo" value="producto" />
                      {p.productos.map((x) => <button key={x} type="submit" name="producto" value={x} className="posx-btn-sec">Falta {x}</button>)}
                    </form>
                  </details>
                )}
                {!p.venta && (
                  <details className="posx-ped-solo">
                    <summary>Cancelar pedido</summary>
                    <form action={cancelarDelLocal}>
                      <input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="volver" value={RUTA} />
                      {pagado && <p className="posx-alerta">Está pagado: hay que devolverle {fmtCLP(p.total)}.</p>}
                      {MOTIVOS.map((m) => <label key={m.id} className="posx-lbl"><input type="radio" name="motivo" value={m.id} required /> {m.texto}</label>)}
                      <input name="otro" className="posx-input" type="text" maxLength={160} placeholder="Si es otro motivo, escríbelo" autoComplete="off" />
                      {p.negocio?.whatsapp && <label className="posx-lbl"><input type="checkbox" name="avisar" value="si" defaultChecked /> Avisarle por WhatsApp con el motivo</label>}
                      <button type="submit" className="posx-btn-primary posx-btn-danger">Cancelar pedido</button>
                    </form>
                  </details>
                )}
              </div>
              </div>
            );
          }))}
          {promos.map((p, n) => (
            <div key={p.id}>
              {n === 0 && <h2 className="posx-paga">Armar para el vendedor</h2>}
              <div className="posx-card">
                <div className="posx-ped-top"><b>{p.nombre}</b><span className="posx-ped-est">{p.dia ? `Para el ${diaCorto(p.dia)}` : "Sin día"}</span></div>
                <p className="posx-hint">Lo lleva el vendedor{p.comuna ? ` a ${p.comuna}` : ""} · llegó {llegoEl(p.llego)}</p>
                <ul className="posx-ped-items">{p.promos.map((it) => <li key={it.id}><span>{it.cantidad} x {it.producto.nombre}{it.sabor && <small>{it.sabor}</small>}</span><span>{p.armada ? "Armada" : it.stock.detalle ?? it.stock.texto}</span></li>)}</ul>
                {p.resto.length > 0 && <p className="posx-hint">También lleva {p.resto.map((r) => `${r.cantidad} ${r.nombre}`).join(", ")}: eso lo pone el vendedor.</p>}
                <form action={promoArmada}>
                  <input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="volver" value={RUTA} />
                  {p.armada && <input type="hidden" name="deshacer" value="si" />}
                  <button type="submit" className={p.armada ? "posx-btn-sec" : "posx-btn-primary"}>{p.armada ? "Todavía no está armada" : "Ya está armada"}</button>
                </form>
              </div>
            </div>
          ))}

          {cerrados.length > 0 && (
            <details className="posx-card">
              <summary><b>Cancelados y quitados esta semana</b></summary>
              {cerrados.map((p) => (
                <form key={p.id} action={devolverALista}>
                  <input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="volver" value={RUTA} />
                  <p className="posx-hint"><b>{p.negocio?.nombreNegocio ?? "Cliente"}</b> {fmtCLP(p.total)}. {p.cierreMotivo}. {p.cierrePor}{p.cliente ? `. ${p.cliente.texto}` : ""}</p>
                  <button type="submit" className="posx-btn-sec">Devolver a la lista</button>
                </form>
              ))}
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
