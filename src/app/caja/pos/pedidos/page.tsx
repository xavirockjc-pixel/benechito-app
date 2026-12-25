import { estadoPedidoLabel, fmtCLP } from "@/lib/dominio/pedidos";
import { avanzarPedido, cobrarYEntregar } from "../../pedidos/actions";
import { ERROR_COBRO, pedidosDelLocal } from "../../pedidos/datos";
import { sesionAbierta } from "../../actions";
import NavPOS from "../NavPOS";
import { POS_CSS } from "../estilos";

// Pedidos en la máquina del local (Chrome 56): sin Tailwind ni React en el cliente.
// Cada botón es un formulario nativo que vuelve a esta misma pantalla.
export const dynamic = "force-dynamic";

const RUTA = "/caja/pos/pedidos";
const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
const fmtDia = (d: Date) => new Date(d).toLocaleDateString("es-CL", { weekday: "short", day: "2-digit", month: "short" });

export default async function PedidosPOS({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const [sp, pedidos, sesion] = await Promise.all([searchParams, pedidosDelLocal(), sesionAbierta()]);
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
          {sp.error && <p className="posx-alerta">{ERROR_COBRO[sp.error] ?? "No se pudo cobrar. Inténtalo de nuevo."}</p>}
          {pedidos.length === 0 && <p className="posx-vacio">No hay pedidos por preparar.</p>}

          {pedidos.map((p) => {
            const pagado = p.pagado || p.venta?.estadoPago === "pagado";
            return (
              <div key={p.id} className="posx-card">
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
                {p.aviso && <p className={p.aviso.ok ? "posx-hint" : "posx-alerta"}>{p.aviso.texto}</p>}

                <ul className="posx-ped-items">
                  {p.items.map((it) => (
                    <li key={it.id}>
                      <span>{it.cantidad} x {it.producto.nombre}{it.sabor && <small>{it.sabor}</small>}</span>
                      <span>{fmtCLP(Number(it.precioUnit) * it.cantidad)}</span>
                    </li>
                  ))}
                </ul>
                <div className="posx-total-row"><span>{pagado ? "Ya pagado" : "Por cobrar"}</span><span>{fmtCLP(p.total)}</span></div>

                {p.siguiente && !p.listo && (
                  <form action={avanzarPedido}>
                    <input type="hidden" name="pedidoId" value={p.id} />
                    <input type="hidden" name="estado" value={p.siguiente} />
                    <input type="hidden" name="volver" value={RUTA} />
                    <button type="submit" className="posx-btn-primary">{p.estado === "preparacion" ? "✅ Marcar listo" : "▶️ Empezar a preparar"}</button>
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
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
