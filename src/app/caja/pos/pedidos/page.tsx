import { estadoPedidoLabel, fmtCLP } from "@/lib/dominio/pedidos";
import { avanzarPedido, cancelarDelLocal, cobrarYEntregar, devolverALista, preguntarDelLocal, quitarDelLocal, yaEntregado } from "../../pedidos/actions";
import { MOTIVOS } from "@/lib/dominio/cierre-pedido";
import { ERROR_COBRO, GRUPOS, HECHO, cerradosDelLocal, pedidosDelLocal } from "../../pedidos/datos";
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
  const [sp, pedidos, sesion, cerrados] = await Promise.all([searchParams, pedidosDelLocal(), sesionAbierta(), cerradosDelLocal()]);
  return (
    <div className="posx-root">
      <style dangerouslySetInnerHTML={{ __html: POS_CSS }} />
      <header className="posx-head">
        <a href="/caja/pos" className="posx-head-back">←</a>
        <div className="posx-head-brand"><span className="posx-title">📋 Pedidos por preparar</span></div>
      </header>
      <NavPOS activa="pedidos" enPantalla={pedidos.map((p) => p.id)} />

      <div className="posx-sub">
        <div className="posx-sub-inner">
          {sp.ok && <p className="posx-ok">✓ Pedido cobrado y entregado: {fmtCLP(Number(sp.ok) || 0)}. Ya quedó en las ventas del día.</p>}
          {sp.error && <p className="posx-alerta">{ERROR_COBRO[sp.error] ?? "No se pudo. Inténtalo de nuevo."}</p>}
          {sp.hecho && HECHO[sp.hecho] && <p className="posx-ok">✓ {HECHO[sp.hecho]}</p>}
          {pedidos.length === 0 && <p className="posx-vacio">No hay pedidos por preparar.</p>}

          {GRUPOS.map((g) => pedidos.filter((p) => p.grupo === g.id).map((p, n) => {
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
                  {p.tipoEntrega === "retiro" || p.tipoEntrega === "local" ? "Retira en el local" : "Despacho"} · pedido a las {fmtHora(p.createdAt)}
                  {p.fechaAgenda ? ` · para el ${fmtDia(p.fechaAgenda)} ${fmtHora(p.fechaAgenda)}` : ""}
                  {p.negocio?.whatsapp ? ` · ${p.negocio.whatsapp}` : ""}
                </p>
                {p.notas && <p className="posx-hint">{p.notas}</p>}
                {p.esperaMotivo && <p className="posx-alerta">{p.esperaMotivo}. Se le preguntó si agenda o retira.</p>}
                {p.cliente && <p className={p.cliente.ok ? "posx-hint" : "posx-alerta"}>{p.cliente.texto}</p>}
                {p.aviso && <p className={p.aviso.ok ? "posx-hint" : "posx-alerta"}>{p.aviso.texto}</p>}

                <ul className="posx-ped-items">
                  {p.items.map((it) => (
                    <li key={it.id}>
                      <span>{it.cantidad} x {it.producto.nombre}{it.sabor && <small>{it.sabor}</small>}</span>
                      <span>{fmtCLP(Number(it.precioUnit) * it.cantidad)}</span>
                    </li>
                  ))}
                </ul>
                <div className="posx-total-row"><span>{pagado ? "Pagado" : "Total"}</span><span>{fmtCLP(p.total)}</span></div>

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
                        <p className="posx-paga">¿Cómo paga? Se cobra y se entrega</p>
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
