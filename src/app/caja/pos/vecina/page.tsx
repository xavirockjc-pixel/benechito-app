import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import { mensajeCierreCV, difTexto } from "@/lib/dominio/caja-vecina";
import { POS_CSS } from "../estilos";
import { abrirVecinaPOS, cerrarVecinaPOS } from "../actions";
import { ajustarEfectivoCV, anularAjusteCV } from "../../vecina/actions";

// Caja Vecina para el POS de la TUU (Chrome viejo): solo abrir y cerrar con dos montos,
// efectivo disponible y cupo de la máquina, con formularios planos. Mismo backend que
// la Caja Vecina normal.
export const dynamic = "force-dynamic";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const hora = (d: Date | string) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });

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
        <a href="/caja/pos/pedidosya">🛵 PedidosYa</a>
        <a href="/caja/pos/nuevo">➕ Producto</a>
        <a href="/caja/pos/vecina" className="posx-nav-on">🏧 Caja Vecina</a>
      </nav>

      <div className="posx-sub">
        <div className="posx-sub-inner">
          {!cerrada && apertura ? (
            <>
              <div className="posx-badge">
                <span>🔓 Abierta desde el {dia(apertura.fecha)} a las {hora(apertura.fecha)}{abiertaDesdeAntes ? " (quedó de un día anterior)" : ""}</span>
              </div>
              <div className="posx-kpis">
                <Kpi label="Abrió con efectivo" valor={CLP(r.efectivoInicial)} />
                <Kpi label="Abrió con cupo" valor={CLP(r.cupoInicial)} />
                <Kpi label="Total" valor={CLP(r.totalInicial)} />
              </div>
              <form action={ajustarEfectivoCV} className="posx-card">
                <h2>💵 ¿Agregaste o sacaste efectivo?</h2>
                <input type="hidden" name="volver" value="/caja/pos/vecina" />
                <label className="posx-lbl"><input type="radio" name="accion" value="agregar" defaultChecked /> Agregué efectivo</label>
                <label className="posx-lbl"><input type="radio" name="accion" value="sacar" /> Saqué efectivo</label>
                <div className="posx-money"><span>$</span>
                  <input name="monto" type="number" inputMode="numeric" min="1" step="1" placeholder="0" required />
                </div>
                <input name="detalle" className="posx-input" type="text" placeholder="Motivo (opcional)" autoComplete="off" />
                <button type="submit" className="posx-btn-primary">Guardar</button>
                {r.agregado > 0 && <p className="posx-hint">➕ Agregado hoy: <b>{CLP(r.agregado)}</b></p>}
                {r.sacado > 0 && <p className="posx-hint">➖ Sacado hoy: <b>{CLP(r.sacado)}</b></p>}
              </form>
              {movs.filter((m) => m.tipo === "ajuste" || m.tipo === "retiro").map((m) => (
                <form key={m.id} action={anularAjusteCV} className="posx-badge">
                  <input type="hidden" name="volver" value="/caja/pos/vecina" />
                  <input type="hidden" name="id" value={m.id} />
                  <span>{m.tipo === "ajuste" ? "➕ Agregado" : "➖ Sacado"} {CLP(Number(m.monto))} · {hora(m.fecha)}{m.detalle ? " · " + m.detalle : ""}</span>
                  <button className="posx-x" style={{ width: 32, height: 32, fontSize: 13, marginLeft: 8 }}>✕</button>
                </form>
              ))}
              <form action={cerrarVecinaPOS} className="posx-card">
                <h2>🔒 Cerrar Caja Vecina</h2>
                <p className="posx-hint">Efectivo + cupo debe dar <b>{CLP(r.totalEsperado)}</b> (lo de la apertura{r.agregado || r.sacado ? ", más lo agregado y menos lo sacado" : ""}).</p>
                <label className="posx-lbl" htmlFor="efectivoContado">Efectivo disponible ahora</label>
                <div className="posx-money"><span>$</span>
                  <input id="efectivoContado" name="efectivoContado" type="number" inputMode="numeric" min="0" step="1" placeholder="0" required />
                </div>
                <label className="posx-lbl" htmlFor="saldoMaquinaFinal">Cupo disponible en la máquina ahora</label>
                <div className="posx-money"><span>$</span>
                  <input id="saldoMaquinaFinal" name="saldoMaquinaFinal" type="number" inputMode="numeric" min="0" step="1" placeholder="0" required />
                </div>
                <label className="posx-lbl" htmlFor="notas">Notas (opcional)</label>
                <textarea id="notas" name="notas" className="posx-textarea" rows={2} placeholder="Observaciones…" />
                <button type="submit" className="posx-btn-primary posx-btn-danger">Cerrar Caja Vecina</button>
              </form>
            </>
          ) : (
            <>
              {apertura && cierre && (
                <div className="posx-card">
                  <h2>🔒 Caja Vecina cerrada</h2>
                  <p className="posx-hint">{dia(cierre.fecha)} a las {hora(cierre.fecha)}. No hay que cerrarla otra vez.</p>
                  <p className="posx-hint">Abrió con efectivo <b>{CLP(r.efectivoInicial)}</b> + cupo <b>{CLP(r.cupoInicial)}</b></p>
                  {r.agregado > 0 && <p className="posx-hint">➕ Agregado {CLP(r.agregado)}</p>}
                  {r.sacado > 0 && <p className="posx-hint">➖ Sacado {CLP(r.sacado)}</p>}
                  {r.efectivoContado != null && r.cupoFinal != null && <p className="posx-hint">Cerró con efectivo <b>{CLP(r.efectivoContado)}</b> + cupo <b>{CLP(r.cupoFinal)}</b></p>}
                  {r.totalFinal != null && <p className="posx-hint"><b>{difTexto(r.totalFinal, r.totalEsperado)}</b></p>}
                  {waCierre && <a href={waCierre} target="_blank" rel="noreferrer" className="posx-btn-primary" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>📲 Enviar resumen por WhatsApp</a>}
                </div>
              )}
              {cierre ? (
                <details className="posx-card">
                  <summary><b>🔓 Abrir de nuevo</b> (otro día, o si agregaste efectivo después de cerrar)</summary>
                  <FormAbrir quedo={quedo} dia={dia} />
                </details>
              ) : (
                <div className="posx-card"><FormAbrir quedo={quedo} dia={dia} /></div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function FormAbrir({ quedo, dia }: { quedo: { efectivo: number | null; cupo: number | null; fecha: Date } | null; dia: (d: Date | string) => string }) {
  return (
    <form action={abrirVecinaPOS}>
      <h2>🔓 Abrir Caja Vecina</h2>
      {quedo ? (
        <p className="posx-hint">Quedó al cierre del {dia(quedo.fecha)}: efectivo <b>{quedo.efectivo != null ? CLP(quedo.efectivo) : "—"}</b> · cupo <b>{quedo.cupo != null ? CLP(quedo.cupo) : "—"}</b>. Ya está escrito abajo; si agregaste o sacaste efectivo, corrígelo.</p>
      ) : (
        <p className="posx-hint">Escribe el efectivo que hay y el cupo que muestra la máquina.</p>
      )}
      <label className="posx-lbl" htmlFor="efectivo">Efectivo disponible</label>
      <div className="posx-money"><span>$</span>
        <input id="efectivo" name="efectivo" type="number" inputMode="numeric" min="0" step="1" placeholder="0" required defaultValue={quedo?.efectivo ?? undefined} />
      </div>
      <label className="posx-lbl" htmlFor="saldoMaquina">Cupo disponible en la máquina</label>
      <div className="posx-money"><span>$</span>
        <input id="saldoMaquina" name="saldoMaquina" type="number" inputMode="numeric" min="0" step="1" placeholder="0" required defaultValue={quedo?.cupo ?? undefined} />
      </div>
      <button type="submit" className="posx-btn-primary">Abrir Caja Vecina</button>
    </form>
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
