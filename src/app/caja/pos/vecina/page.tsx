import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import { signoCV, cvLabel, cvIcono, mensajeCierreCV, difTexto } from "@/lib/dominio/caja-vecina";
import { eliminarMovCajaVecina } from "../../vecina/actions";
import { POS_CSS } from "../estilos";
import { abrirVecinaPOS, movVecinaPOS, cerrarVecinaPOS } from "../actions";

// Caja Vecina para el POS de la TUU (Chrome viejo): apertura, movimientos y cierre,
// todo con formularios planos (sin voz ni pantallazo). Reutiliza el mismo backend
// (modelo MovimientoCajaVecina) que la Caja Vecina normal → alimenta los mismos dashboards.
export const dynamic = "force-dynamic";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const num = (v: unknown) => Number(v ?? 0);
const hora = (d: Date | string) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });

// Tipos que el cajero registra a mano (apertura y cierre tienen su propio flujo).
const TIPOS_MOV = ["deposito", "pago", "comision", "giro", "retiro", "ajuste"] as const;

export default async function CajaVecinaPOS() {
  // Turno actual (desde la última apertura): al cerrar, los números quedan del turno cerrado.
  const turno = await turnoCajaVecinaHoy();
  const { movs, apertura, cierre, abiertaAhora, abiertaDesdeAntes, quedo, resumen: r } = turno;
  const cerrada = !abiertaAhora;
  const dia = (d: Date | string) => new Date(d).toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" });
  // Mensaje del último cierre, para enviarlo por WhatsApp con un enlace simple (Chrome viejo).
  const waCierre = apertura && cierre ? "https://wa.me/?text=" + encodeURIComponent(mensajeCierreCV(r, dia(cierre.fecha))) : null;

  return (
    <div className="posx-root">
      <style dangerouslySetInnerHTML={{ __html: POS_CSS }} />

      <header className="posx-head">
        <a href="/caja/pos" className="posx-head-back">←</a>
        <div className="posx-head-brand">
          <span className="posx-title">🏧 Caja Vecina</span>
        </div>
      </header>
      <nav className="posx-nav">
        <a href="/caja/pos">🛒 Vender</a>
        <a href="/caja/pos/ventas">🧾 Ventas del día</a>
        <a href="/caja/pos/nuevo">➕ Producto</a>
        <a href="/caja/pos/vecina" className="posx-nav-on">🏧 Caja Vecina</a>
      </nav>

      <div className="posx-sub">
        <div className="posx-sub-inner">
          {/* KPIs */}
          <div className="posx-kpis">
            <Kpi label="Efectivo esperado" valor={CLP(r.efectivoEsperado)} />
            <Kpi label="Cupo esperado" valor={apertura ? CLP(r.cupoEsperado) : "—"} />
            <Kpi label="Giros" valor={CLP(r.giros)} />
            <Kpi label="Depósitos" valor={CLP(r.depositos)} />
            <Kpi label="Pagos" valor={CLP(r.pagos)} />
            <Kpi label="Comisión" valor={CLP(r.comision)} />
          </div>

          {/* Turno cerrado: resumen y envío */}
          {apertura && cerrada && (
            <div className="posx-card">
              <h2>🔒 Caja Vecina cerrada</h2>
              <p className="posx-hint">Los números de arriba son del turno cerrado.</p>
              {r.efectivoContado != null && <p className="posx-hint">💵 Cerró con efectivo <b>{CLP(r.efectivoContado)}</b> · {difTexto(r.efectivoContado, r.efectivoEsperado)}</p>}
              {r.cupoFinal != null && <p className="posx-hint">🏧 Cerró con cupo <b>{CLP(r.cupoFinal)}</b> · {difTexto(r.cupoFinal, r.cupoEsperado)}</p>}
              {waCierre && <a href={waCierre} target="_blank" rel="noreferrer" className="posx-btn-primary" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>📲 Enviar resumen por WhatsApp</a>}
            </div>
          )}

          {/* Apertura: parte de lo que quedó en el último cierre */}
          {cerrada ? (
            <form action={abrirVecinaPOS} className="posx-card">
              <h2>🔓 Abrir Caja Vecina</h2>
              {quedo ? (
                <p className="posx-hint">🔐 Quedó al cierre del {dia(quedo.fecha)}: efectivo <b>{quedo.efectivo != null ? CLP(quedo.efectivo) : "—"}</b> · cupo <b>{quedo.cupo != null ? CLP(quedo.cupo) : "—"}</b>. Ya está escrito abajo: confírmalo o corrígelo.</p>
              ) : (
                <p className="posx-hint">Con cuánto efectivo y cupo de la máquina partes hoy.</p>
              )}
              <label className="posx-lbl" htmlFor="efectivo">Efectivo disponible</label>
              <div className="posx-money"><span>$</span>
                <input id="efectivo" name="efectivo" type="number" inputMode="numeric" min="0" step="1" placeholder="0" defaultValue={quedo?.efectivo ?? undefined} />
              </div>
              <label className="posx-lbl" htmlFor="saldoMaquina">Cupo de la máquina</label>
              <div className="posx-money"><span>$</span>
                <input id="saldoMaquina" name="saldoMaquina" type="number" inputMode="numeric" min="0" step="1" placeholder="0" defaultValue={quedo?.cupo ?? undefined} />
              </div>
              <button type="submit" className="posx-btn-primary">Abrir Caja Vecina</button>
            </form>
          ) : (
            <div className="posx-badge">
              <span>🔓 Abierta {abiertaDesdeAntes ? `desde el ${dia(apertura!.fecha)} (quedó sin cerrar)` : "hoy"} · Partió con efectivo <b>{CLP(r.efectivoInicial)}</b> · cupo <b>{CLP(r.cupoInicial)}</b></span>
            </div>
          )}

          {/* Registrar movimiento */}
          {!cerrada && (
            <form action={movVecinaPOS} className="posx-card">
              <h2>Registrar movimiento</h2>
              <label className="posx-lbl" htmlFor="tipo">Tipo de movimiento</label>
              <select id="tipo" name="tipo" className="posx-input" defaultValue="giro">
                {TIPOS_MOV.map((t) => (
                  <option key={t} value={t}>{cvIcono[t]} {cvLabel[t]}</option>
                ))}
              </select>
              <label className="posx-lbl" htmlFor="monto">Monto</label>
              <div className="posx-money"><span>$</span>
                <input id="monto" name="monto" type="number" inputMode="numeric" min="0" step="1" placeholder="0" />
              </div>
              <label className="posx-lbl" htmlFor="detalle">Detalle (opcional)</label>
              <input id="detalle" name="detalle" className="posx-input" type="text" placeholder="Ej: cuenta de la luz" autoComplete="off" />
              <button type="submit" className="posx-btn-primary">Registrar</button>
            </form>
          )}

          {/* Cierre del día */}
          {!cerrada && (
            <form action={cerrarVecinaPOS} className="posx-card">
              <h2>🔒 Cerrar Caja Vecina</h2>
              <p className="posx-hint">Debería haber efectivo <b>{CLP(r.efectivoEsperado)}</b> y cupo <b>{CLP(r.cupoEsperado)}</b>. Cuenta y escribe lo real.</p>
              <label className="posx-lbl" htmlFor="efectivoContado">Efectivo contado</label>
              <div className="posx-money"><span>$</span>
                <input id="efectivoContado" name="efectivoContado" type="number" inputMode="numeric" min="0" step="1" placeholder="0" />
              </div>
              <label className="posx-lbl" htmlFor="saldoMaquinaFinal">Cupo que muestra la máquina</label>
              <div className="posx-money"><span>$</span>
                <input id="saldoMaquinaFinal" name="saldoMaquinaFinal" type="number" inputMode="numeric" min="0" step="1" placeholder="0" />
              </div>
              <label className="posx-lbl" htmlFor="notas">Notas (opcional)</label>
              <textarea id="notas" name="notas" className="posx-textarea" rows={2} placeholder="Observaciones…" />
              <button type="submit" className="posx-btn-primary posx-btn-danger">Cerrar caja del día</button>
            </form>
          )}

          {/* Movimientos de hoy */}
          <p className="posx-secc-tit">Movimientos del turno ({r.nMovs})</p>
          {movs.length === 0 ? (
            <p className="posx-vacio">Sin movimientos en este turno.</p>
          ) : (
            <ul className="posx-movs">
              {movs.map((m) => {
                const entra = signoCV(m.tipo) > 0;
                const neutro = signoCV(m.tipo) === 0;
                const borrable = abiertaAhora && m.tipo !== "cierre" && (m.tipo !== "apertura" || movs.length === 1);
                return (
                  <li key={m.id} className="posx-mov">
                    <span className="posx-mov-ic">{cvIcono[m.tipo]}</span>
                    <div className="posx-mov-body">
                      <b>{cvLabel[m.tipo]}</b>
                      <span>{hora(m.fecha)}{m.detalle ? ` · ${m.detalle}` : ""}{m.nombreUsuario ? ` · ${m.nombreUsuario}` : ""}</span>
                    </div>
                    {!neutro && (
                      <span className={`posx-mov-monto ${entra ? "posx-mov-mas" : "posx-mov-menos"}`}>
                        {entra ? "+" : "−"}{CLP(num(m.monto))}
                      </span>
                    )}
                    {borrable && (
                      <form action={eliminarMovCajaVecina} style={{ marginLeft: 10 }}>
                        <input type="hidden" name="id" value={m.id} />
                        <button className="posx-x" style={{ width: 36, height: 36, fontSize: 14 }}>✕</button>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="posx-kpi">
      <div className="posx-kpi-in">
        <b>{valor}</b>
        <span>{label}</span>
      </div>
    </div>
  );
}
