import { fmtCLP } from "@/lib/dominio/pedidos";
import { POS_CSS } from "../estilos";
import { sesionAbierta } from "../../actions";
import { ultimaSesionCerrada } from "@/lib/dominio/caja-local";
import { ventasLocal, MEDIO_SIMPLE } from "@/lib/dominio/ventas-local-dia";

// Ventas del día para el POS de la TUU (Chrome viejo): sin Tailwind ni React en el
// cliente. Cada venta es un <details> nativo: se toca y se abre su detalle.
export const dynamic = "force-dynamic";

export default async function VentasDelDiaPOS() {
  const abierta = await sesionAbierta();
  // Sin caja abierta, muestra las ventas del último turno cerrado.
  const sesion = abierta ?? (await ultimaSesionCerrada())?.sesion ?? null;
  const r = sesion ? await ventasLocal({ sesion }) : null;
  const dia = sesion ? new Date(sesion.fechaApertura).toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" }) : "";

  return (
    <div className="posx-root">
      <style dangerouslySetInnerHTML={{ __html: POS_CSS }} />

      <header className="posx-head">
        <a href="/caja/pos" className="posx-head-back">←</a>
        <div className="posx-head-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/logo-icono-caja.png" alt="Benechito" className="posx-logo-img" />
          <span className="posx-title">Ventas del día</span>
        </div>
      </header>
      <nav className="posx-nav">
        <a href="/caja/pos">🛒 Vender</a>
        <a href="/caja/pos/ventas" className="posx-nav-on">🧾 Ventas del día</a>
        <a href="/caja/pos/pedidosya">🛵 PedidosYa</a>
        <a href="/caja/pos/nuevo">➕ Producto</a>
        <a href="/caja/pos/vecina">🏧 Caja Vecina</a>
      </nav>

      <div className="posx-sub">
        <div className="posx-sub-inner">
          {!r ? (
            <p className="posx-vacio">Todavía no hay ventas. Abre la caja para empezar a vender.</p>
          ) : (
            <>
              {!abierta && <p className="posx-cuadre">La caja está cerrada. Estas son las ventas del último día ({dia}).</p>}

              <div className="posx-tot">
                <b>{fmtCLP(r.total)}</b>
                <span>{r.n} {r.n === 1 ? "venta" : "ventas"}{abierta ? " hoy" : ""}</span>
              </div>
              <div className="posx-medtot">
                <div style={{ background: "#2f9e44" }}><span>💵 Efectivo</span><b>{fmtCLP(r.porMedio.efectivo)}</b></div>
                <div style={{ background: "#1479c4" }}><span>💳 Tarjeta</span><b>{fmtCLP(r.porMedio.tarjeta)}</b></div>
                <div style={{ background: "#f28a1e" }}><span>📲 Transfer.</span><b>{fmtCLP(r.porMedio.transferencia)}</b></div>
              </div>
              {r.porMedio.otros > 0 && <p className="posx-hint" style={{ textAlign: "center" }}>Otros medios: {fmtCLP(r.porMedio.otros)}</p>}

              <p className="posx-secc-tit">Cada venta (toca para ver el detalle)</p>
              {r.ventas.length === 0 && <p className="posx-vacio">Aún no hay ventas en este turno.</p>}
              {r.ventas.map((v) => {
                const m = MEDIO_SIMPLE[v.medio] ?? MEDIO_SIMPLE.otro;
                const resumen = v.items.map((it) => `${it.cantidad} ${it.nombre}`).join(", ") || "Sin detalle";
                return (
                  <details key={v.id} className="posx-vta">
                    <summary>
                      <span className="posx-vta-hora">{v.hora}</span>
                      <span className="posx-vta-ic">{m.emoji}</span>
                      <span className="posx-vta-prod">{resumen}</span>
                      <span className="posx-vta-tot">{fmtCLP(v.total)}</span>
                    </summary>
                    <div className="posx-vta-det">
                      {v.items.map((it, i) => (
                        <p key={i}>
                          <span>{it.cantidad} × {it.nombre} <small>· {it.tipo}</small></span>
                          <span>{fmtCLP(it.cantidad * it.precioUnit)}</span>
                        </p>
                      ))}
                      <p><small>{m.emoji} {m.label}{v.cliente ? ` · ${v.cliente}` : ""}</small></p>
                    </div>
                  </details>
                );
              })}

              {r.movimientos.length > 0 && (
                <>
                  <p className="posx-secc-tit" style={{ marginTop: 14 }}>Plata que entró o salió del cajón</p>
                  <ul className="posx-movs">
                    {r.movimientos.map((mv) => (
                      <li key={mv.id} className="posx-mov">
                        <span className="posx-mov-ic">{mv.tipo === "ingreso" ? "➕" : "➖"}</span>
                        <span className="posx-mov-body"><b>{mv.concepto}</b><span>{mv.hora}</span></span>
                        <span className={`posx-mov-monto ${mv.tipo === "ingreso" ? "posx-mov-mas" : "posx-mov-menos"}`}>{mv.tipo === "ingreso" ? "+" : "−"}{fmtCLP(mv.monto)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {r.productos.length > 0 && (
                <div className="posx-card" style={{ marginTop: 14 }}>
                  <h2>🏆 Lo más vendido</h2>
                  <ul className="posx-top">
                    {r.productos.slice(0, 8).map((p, i) => (
                      <li key={i}><span>{p.nombre}</span><b>{p.cantidad}</b></li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="posx-hint" style={{ textAlign: "center" }}>¿Una venta quedó mal? El dueño la corrige desde el panel, en Ventas y cierres de caja.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
