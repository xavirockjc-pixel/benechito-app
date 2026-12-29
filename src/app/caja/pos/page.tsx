import { cantidadesDe, familiaDe, ordenCaja } from "@/lib/dominio/cantidades-caja";
import { SE_VE_EN_CAJA, escalerasCaja, CANAL_CAJA } from "@/lib/dominio/catalogo-caja";
import { TUYYO, juntarTuyYo } from "@/lib/dominio/tuyyo-caja";
import { SECCIONES, seccionDe, seccionPorId } from "@/lib/dominio/secciones-local";
import { prisma } from "@/lib/prisma";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { MEDIO_SIMPLE, medioSimple } from "@/lib/dominio/ventas-local-dia";
import { promosQueAlcanzan } from "@/lib/dominio/venta-local";
import { sesionAbierta } from "../actions";
import { abrirCajaPOS, venderCajaPOS, cerrarCajaPOS } from "./actions";
import NavPOS from "./NavPOS";
import ArranquePOS from "./ArranquePOS";
import { textoFallo } from "@/lib/dominio/venta-en-curso";
import { POS_CSS } from "./estilos";
import { quedoUltimoCierre, ultimaSesionCerrada } from "@/lib/dominio/caja-local";
import { resumenCajaLocal } from "@/lib/dominio/caja-local-resumen";
import { turnoCajaVecinaHoy } from "@/lib/dominio/caja-vecina-hoy";
import { CUADRE_ACTIVO } from "@/lib/dominio/cuadre-caja";
import { cierreCompleto } from "@/lib/dominio/cuadre-caja-datos";

// Siempre datos frescos: al recargar tras vender/abrir/cerrar se ven stock y totales al día.
export const dynamic = "force-dynamic";

/*
  BENECHITO — Caja POS (versión ligera y compatible)
  --------------------------------------------------
  Pensada para el terminal TUU/SUNMI (Android 11 + Chrome 56), donde el /caja normal
  aparece "sin estilos" porque:
    1) Tailwind v4 envuelve TODAS las utilidades en @layer (reglas de cascada) que
       Chrome 56 no entiende, así que descarta el bloque completo -> sin estilos.
    2) La paleta de Tailwind v4 usa oklch() / color-mix() / @property, no soportados.
    3) El bundle de Next 16 + React 19 usa sintaxis moderna (?. y ??) que Chrome 56
       no puede ejecutar -> React no hidrata -> botones muertos.

  Esta página NO usa clases de Tailwind ni hidratación de React:
    - CSS propio en <style> (hex plano + flexbox, sin grid, sin oklch, sin @layer).
    - Interactividad con un <script> en JS clásico (sin ?. ni ??), no depende del bundle.
    - Se envía la venta con un <form> nativo (POST) a un Server Action reutilizado, que
      funciona por mejora progresiva aunque React no hidrate.
    - Un contenedor position:fixed cubre toda la pantalla, tapando la cabecera heredada.
*/

/** Pestaña de las promos de la página. */
const PROMOS = "🎉 Promos";

type ProdPOS = {
  id: string;
  nombre: string;
  formato: string | null;
  linea: string;
  /** Por lista: [desde cuántas unidades, precio], de menor a mayor cantidad. */
  precios: Record<string, [number, number][]>;
  /** 1, 10, 25, 50…: para dejar la cantidad de un toque. */
  cantidades: number[];
  stock: number;
};

export default async function CajaPOSPage({ searchParams }: { searchParams?: Promise<{ error?: string; ok?: string; fallo?: string }> }) {
  const sp = (await searchParams) ?? {};
  const sesion = await sesionAbierta();

  // ----- Sin caja abierta: pantalla de APERTURA -----
  if (!sesion) {
    // Parte de lo que quedó en el cajón al último cierre, y muestra ese cierre para enviarlo.
    const [quedo, ultima] = await Promise.all([quedoUltimoCierre(), ultimaSesionCerrada()]);
    const fechaUlt = ultima?.sesion.fechaCierre ? new Date(ultima.sesion.fechaCierre) : null;
    const diaTxt = (d: Date) => d.toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" });
    // Resumen del último cierre con Caja Vecina y cuadre automático (mismo texto que se envía).
    const cierreUlt = ultima ? await cierreCompleto(ultima.sesion) : null;
    const rUlt = cierreUlt ? cierreUlt.r : null;
    const cuadreUlt = cierreUlt ? cierreUlt.cuadre : null;
    const waUlt = cierreUlt && fechaUlt ? "https://wa.me/?text=" + encodeURIComponent(cierreUlt.texto) : null;
    return (
      <div className="posx-root">
        <StyleTag />
        <div className="posx-abrir">
          <div className="posx-abrir-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/marca/logo-caja.png" alt="Benechito" className="posx-logo-grande" />
            <h1>Abrir caja</h1>
            {rUlt && fechaUlt && (
              <div className="posx-card" style={{ textAlign: "left" }}>
                <p className="posx-hint"><b>Último cierre ({diaTxt(fechaUlt)})</b></p>
                <p className="posx-hint">Ventas {fmtCLP(rUlt.totalVentas)} · Débito {fmtCLP(rUlt.debito)}</p>
                {rUlt.contado != null && <p className="posx-hint">Contado {fmtCLP(rUlt.contado + rUlt.apartado)} · Se sacó {fmtCLP(rUlt.sacado ?? 0)} · Quedó {fmtCLP(rUlt.queda ?? 0)}</p>}
                {cuadreUlt && (
                  <div className={cuadreUlt.estado === "cuadra" && cuadreUlt.causas.length === 0 ? "posx-cuadre posx-cuadre-ok" : "posx-cuadre"}>
                    <p><b>🧮 Cuadre: {cuadreUlt.estado === "sin_conteo" ? "no se contó el efectivo" : cuadreUlt.difEfectivo === 0 ? "efectivo cuadra exacto" : (cuadreUlt.difEfectivo ?? 0) > 0 ? `sobran ${fmtCLP(cuadreUlt.difEfectivo ?? 0)}` : `faltan ${fmtCLP(-(cuadreUlt.difEfectivo ?? 0))}`}</b></p>
                    {cuadreUlt.causas.map((c, i) => <p key={i}>• {c}</p>)}
                  </div>
                )}
                {waUlt && <a href={waUlt} target="_blank" rel="noreferrer" className="posx-btn-primary" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>📲 Enviar resumen por WhatsApp</a>}
              </div>
            )}
            <p>{quedo ? <>Al último cierre quedaron <b>{fmtCLP(quedo.monto)}</b> en la caja. Ya está escrito abajo: confírmalo o corrígelo si no coincide.</> : "¿Con cuánto efectivo de cambio partes hoy?"}</p>
            <form action={abrirCajaPOS}>
              <label className="posx-lbl" htmlFor="fondo">Efectivo en la caja</label>
              <div className="posx-money">
                <span>$</span>
                <input id="fondo" name="fondo" type="number" inputMode="numeric" min="0" step="1" defaultValue={String(quedo ? Math.round(quedo.monto) : 0)} />
              </div>
              <button type="submit" className="posx-btn-primary">Abrir caja</button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ----- Caja abierta: cargar productos, precios, stock y totales (mismo backend) -----
  const salaUbic =
    (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ??
    (await prisma.ubicacion.findFirst());

  const [listas, prods, precios, stockSala, ventas, movsCaja] = await Promise.all([
    prisma.listaPrecio.findMany({ where: { activo: true, canal: { not: CANAL_CAJA } }, orderBy: { nombre: "asc" } }),
    // Todo lo que vende la página, siempre, y además lo propio del local.
    prisma.producto.findMany({ where: SE_VE_EN_CAJA, orderBy: { nombre: "asc" } }),
    prisma.precioProducto.findMany({ include: { lista: { select: { canal: true } } }, orderBy: { cantidadMinima: "asc" } }),
    salaUbic ? prisma.stock.findMany({ where: { ubicacionId: salaUbic.id } }) : Promise.resolve([]),
    prisma.venta.findMany({ where: { sesionCajaId: sesion.id }, include: { pagos: true } }),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: sesion.id } }),
  ]);
  // Lo que debería haber en el cajón y lo vendido con débito (para el cierre).
  const rCaja = resumenCajaLocal(sesion, ventas, movsCaja);
  // Caja Vecina abierta: se cuenta en el mismo cierre, con su plata aparte.
  const turnoCV = CUADRE_ACTIVO ? await turnoCajaVecinaHoy() : null;
  const cvAbierta = Boolean(turnoCV && turnoCV.abiertaAhora);

  const stockDe = new Map(stockSala.map((s) => [s.productoId, s.cantidad]));
  const stockPorSku = new Map(prods.flatMap((p) => (p.sku ? [[p.sku, stockDe.get(p.id) ?? 0] as const] : [])));

  const listaSalaId = listas.find((l) => l.canal === "sala")?.id ?? listas[0]?.id ?? "";
  // Los mismos precios por cantidad que la Caja. En otra lista manda lo que tenga esa lista;
  // si ahí no tiene precio, vale el del local (así se cobran las promos con cualquiera).
  const escaleraDe = escalerasCaja(precios);
  const deLista = new Map<string, [number, number][]>();
  for (const x of precios) {
    const k = `${x.productoId} ${x.listaId}`;
    deLista.set(k, [...(deLista.get(k) ?? []), [Math.max(1, x.cantidadMinima), Number(x.precio) - Number(x.descuento ?? 0)]]);
  }
  const preciosDe = (p: (typeof prods)[number]) => {
    const local = escaleraDe(p).map((e): [number, number] => [e.desde, e.precio]);
    return Object.fromEntries(listas.map((l) => [l.id, l.id === listaSalaId ? local : deLista.get(`${p.id} ${l.id}`) ?? local]));
  };
  // Un solo Tú y Yo, igual que en la Caja.
  const venta = juntarTuyYo(prods, stockDe);
  const productos: ProdPOS[] = venta.prods.map((p) => {
    const promo = p.seccion === "promo";
    return {
      id: p.id,
      nombre: p.nombre,
      formato: p.formato,
      linea: promo ? PROMOS : seccionPorId(seccionDe(p))?.nombre ?? "Otros",
      precios: preciosDe(p),
      cantidades: promo ? [] : cantidadesDe(escaleraDe(p)),
      // De una promo se muestra cuántas alcanzan con lo que trae.
      stock: promosQueAlcanzan(p.componentesPromo, stockPorSku) ?? venta.stockDe.get(p.id) ?? 0,
    };
  }).sort((a, b) => Number(b.linea === PROMOS) - Number(a.linea === PROMOS) || ordenCaja(a, b));

  // Las mismas secciones de la Caja, para las pestañas.
  const categorias = [PROMOS, ...SECCIONES.map((s) => s.nombre)].filter((c) => productos.some((p) => p.linea === c));

  const totalVendido = ventas.reduce((s, v) => s + Number(v.total), 0);
  const nVentas = ventas.length;
  // Venta recién guardada (para el aviso verde de arriba).
  const recien = sp.ok ? ventas.find((v) => v.id === sp.ok) : undefined;
  const recienMedio = recien ? MEDIO_SIMPLE[medioSimple(recien.pagos[0]?.medio)] : null;

  // Datos para el script (JSON embebido, escapado para no romper </script>).
  const payload = {
    productos: productos.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      formato: p.formato || "",
      linea: p.linea,
      precios: p.precios,
      cant: p.cantidades,
      fam: familiaDe(p.nombre),
      stock: p.stock,
    })),
    listaInicial: listaSalaId,
    // Las últimas guardadas: una venta anotada en el equipo que ya está aquí no vuelve.
    guardadas: ventas.map((v) => v.id),
  };
  const payloadJSON = JSON.stringify(payload).replace(/</g, "\\u003c");

  const precioInicial = (p: ProdPOS) => p.precios[listaSalaId]?.[0]?.[1] ?? 0;

  return (
    <div className="posx-root">
      <StyleTag />

      {/* Cabecera con totales de la sesión */}
      <header className="posx-head">
        <div className="posx-head-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/logo-icono-caja.png" alt="Benechito" className="posx-logo-img" />
          <span className="posx-title">Caja</span>
        </div>
        <div className="posx-stats">
          <div className="posx-stat"><b>{fmtCLP(totalVendido)}</b><span>Vendido</span></div>
          <div className="posx-stat"><b>{nVentas}</b><span>Ventas</span></div>
          <div className="posx-stat"><b>{fmtCLP(Number(sesion.fondoInicial))}</b><span>Fondo</span></div>
        </div>
        <button type="button" className="posx-close-btn" id="posxAbrirCierre">Cerrar caja</button>
      </header>

      {recien && recienMedio && (
        <div className="posx-hecho" id="posxHecho">✓ Venta guardada: {fmtCLP(Number(recien.total))} en {recienMedio.emoji} {recienMedio.label}</div>
      )}

      {textoFallo(sp.fallo) && <p className="posx-alerta" role="alert">{textoFallo(sp.fallo)}</p>}
      {/* La llena el script cuando quedó una venta sin guardar. */}
      <div id="posxVolvio" className="posx-alerta" style={{ display: "none" }} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "" }} />

      {/* Navegación entre pantallas del POS */}
      <NavPOS activa="vender" />

      {/* Selector de lista de precios (tipo de comprador) + buscador */}
      <div className="posx-tools">
        {listas.length > 1 && (
          <select id="posxLista" className="posx-select" defaultValue={listaSalaId}>
            {listas.map((l) => (
              <option key={l.id} value={l.id}>{l.nombre}</option>
            ))}
          </select>
        )}
        <input id="posxBuscar" className="posx-buscar" type="text" placeholder="Buscar producto…" autoComplete="off" />
      </div>

      {/* Secciones: se parte solo por ellas, en grande; al abrir una quedan arriba y salen sus productos. */}
      <div className="posx-cats posx-cats-ini" id="posxCats">
        {categorias.map((c) => (
          <button type="button" key={c} className="posx-cat" data-linea={c}>{c}</button>
        ))}
      </div>

      {/* Rejilla de productos (botones grandes) */}
      <div className="posx-prods" id="posxProds">
        {productos.map((p) => (
          <button
            type="button"
            key={p.id}
            className="posx-pbtn"
            data-id={p.id}
            data-linea={p.linea}
            data-buscar={p.nombre.toLowerCase() + (/t[uú] y yo/i.test(p.nombre) ? (p.nombre === TUYYO ? " tuyo surtido tradicional" : /agua/i.test(p.nombre) ? " tuyo limón manzana" : " tuyo") : "")}
            data-precio={precioInicial(p)}
          >
            <span className="posx-pcant">0</span>
            <span className="posx-pmenos" data-menos="1" aria-label={`Quitar uno de ${p.nombre}`}>{"\u2212"}</span>
            <span className="posx-pnom">{p.nombre}</span>
            <span className="posx-pmeta">{[p.formato, `stock ${p.stock}`].filter(Boolean).join(" · ")}</span>
            <span className="posx-pprecio">{fmtCLP(precioInicial(p))}</span>
          </button>
        ))}
        {productos.length === 0 && <p className="posx-vacio">No hay productos activos.</p>}
      </div>

      {/* Barra inferior: total + ver venta */}
      <div className="posx-barra" id="posxBarra">
        <div className="posx-barra-info">
          <span className="posx-barra-n" id="posxBarraN">0 ítems</span>
          <span className="posx-barra-total" id="posxBarraTotal">{fmtCLP(0)}</span>
        </div>
        <button type="button" className="posx-btn-ver" id="posxVer">Cobrar ›</button>
      </div>

      {/* Panel de la venta (carrito) */}
      <div className="posx-overlay" id="posxCarrito">
        <div className="posx-panel">
          <div className="posx-panel-head">
            <h2>Venta</h2>
            <button type="button" className="posx-x" id="posxCerrarCarrito">✕</button>
          </div>
          <div className="posx-lineas" id="posxLineas">
            <p className="posx-vacio">Toca productos para agregarlos.</p>
          </div>
          <button type="button" className="posx-btn-sec" id="posxOtro">+ Agregar otro producto</button>
          <div className="posx-desc">
            <label htmlFor="posxDesc">Descuento</label>
            <div className="posx-money posx-money-sm">
              <span>$</span>
              <input id="posxDesc" type="number" inputMode="numeric" min="0" step="1" placeholder="0" />
            </div>
          </div>
          <div className="posx-total-row">
            <span>Total</span>
            <span id="posxTotal">{fmtCLP(0)}</span>
          </div>

          <form action={venderCajaPOS} id="posxForm">
            <input type="hidden" name="items" id="posxItems" defaultValue="[]" />
            <input type="hidden" name="descuento" id="posxDescuentoHidden" defaultValue="0" />
            <input type="hidden" name="volver" defaultValue="/caja/pos" />
            {/* Al tocar cómo paga se guarda, sin otro paso. */}
            <input type="hidden" name="medio" id="posxMedio" defaultValue="" />
            <p className="posx-paga" id="posxPaga">Toca productos para vender</p>
            <div className="posx-medios">
              <button type="submit" data-medio="efectivo" className="posx-medio posx-medio-ef" disabled><i>💵</i>Efectivo</button>
              <button type="submit" data-medio="debito" className="posx-medio posx-medio-tj" disabled><i>💳</i>Tarjeta</button>
              <button type="submit" data-medio="transferencia" className="posx-medio posx-medio-tr" disabled><i>📲</i>Transferencia</button>
            </div>
            <input type="hidden" name="clave" id="posxClave" defaultValue="" />
            <p className="posx-hint">Al tocarlo, la venta queda guardada.</p>
          </form>
          <button type="button" className="posx-btn-vaciar" id="posxVaciar">Vaciar venta</button>
        </div>
      </div>

      {/* Panel de cierre de caja */}
      <div className="posx-overlay" id="posxCierre">
        <div className="posx-panel posx-panel-sm">
          <div className="posx-panel-head">
            <h2>Cerrar caja</h2>
            <button type="button" className="posx-x" id="posxCerrarCierre">✕</button>
          </div>
          <form action={cerrarCajaPOS} id="posxFormCierre" data-esperado={String(Math.round(rCaja.esperado))} data-debito={String(Math.round(rCaja.debito))}>
            <input type="hidden" name="sesionId" value={sesion.id} />
            {sp.error === "sin_contar" && (
              <p className="posx-alerta">No se cerró: falta contar el efectivo. Si sacaste la plata antes, escríbela en &quot;Dinero apartado&quot;.</p>
            )}
            <p className="posx-alerta" id="posxSinContar" style={{ display: "none" }}>Cuenta el efectivo del cajón antes de cerrar. Si sacaste la plata antes, escríbela en &quot;Dinero apartado&quot;.</p>
            <p className="posx-hint">Debería haber <b>{fmtCLP(rCaja.esperado)}</b> en efectivo. Débito del día: <b>{fmtCLP(rCaja.debito)}</b>.</p>
            {CUADRE_ACTIVO && (
              <>
                <label className="posx-lbl" htmlFor="maquinaTarjetas">Total que marca la máquina de tarjetas hoy</label>
                <div className="posx-money">
                  <span>$</span>
                  <input id="maquinaTarjetas" name="maquinaTarjetas" type="number" inputMode="numeric" min="0" step="1" placeholder="0" />
                </div>
                <p className="posx-hint" id="posxMaquinaDif"></p>
              </>
            )}
            <label className="posx-lbl" htmlFor="efectivoContado">Efectivo contado en el cajón</label>
            <div className="posx-money">
              <span>$</span>
              <input id="efectivoContado" name="efectivoContado" type="number" inputMode="numeric" min="0" step="1" placeholder="0" required />
            </div>
            <label className="posx-lbl" htmlFor="efectivoQueda">¿Cuánto dejas en la caja para mañana? (si lo dejas vacío, queda todo)</label>
            <div className="posx-money">
              <span>$</span>
              <input id="efectivoQueda" name="efectivoQueda" type="number" inputMode="numeric" min="0" step="1" placeholder="todo lo contado" />
            </div>
            <label className="posx-lbl" htmlFor="efectivoApartado">Dinero apartado (guardado aparte, opcional)</label>
            <div className="posx-money">
              <span>$</span>
              <input id="efectivoApartado" name="efectivoApartado" type="number" inputMode="numeric" min="0" step="1" defaultValue="0" />
            </div>
            {cvAbierta && turnoCV && (
              <div className="posx-cuadre">
                <p><b>🏧 Caja Vecina (su plata va aparte)</b></p>
                <p>Efectivo + cupo debe dar {fmtCLP(turnoCV.resumen.totalEsperado)}. Si no la cuentas, se cierra sola con lo registrado.</p>
                <label className="posx-lbl" htmlFor="cvEfectivoContado">Efectivo disponible de Caja Vecina</label>
                <div className="posx-money">
                  <span>$</span>
                  <input id="cvEfectivoContado" name="cvEfectivoContado" type="number" inputMode="numeric" min="0" step="1" placeholder="0" />
                </div>
                <label className="posx-lbl" htmlFor="cvSaldoMaquina">Cupo disponible en la máquina de Caja Vecina</label>
                <div className="posx-money">
                  <span>$</span>
                  <input id="cvSaldoMaquina" name="cvSaldoMaquina" type="number" inputMode="numeric" min="0" step="1" placeholder="0" />
                </div>
              </div>
            )}
            <label className="posx-lbl" htmlFor="notas">Notas (opcional)</label>
            <textarea id="notas" name="notas" className="posx-textarea" rows={2} placeholder="Observaciones del cierre…" />
            <button type="submit" className="posx-btn-primary posx-btn-danger">Cerrar caja del día</button>
          </form>
        </div>
      </div>

      <script id="posx-data" type="application/json" dangerouslySetInnerHTML={{ __html: payloadJSON }} />
      <script dangerouslySetInnerHTML={{ __html: POS_SCRIPT }} />
      <ArranquePOS script={POS_SCRIPT} />
    </div>
  );
}

/* ------------------------- CSS autocontenido (Chrome 56 OK) ------------------------- */
function StyleTag() {
  return <style dangerouslySetInnerHTML={{ __html: POS_CSS }} />;
}


/* ---------------------- JS clásico (sin ?. ni ??) para Chrome 56 --------------------- */
const POS_SCRIPT = `
(function(){
  var dataEl = document.getElementById('posx-data');
  if(!dataEl){ return; }
  // Una sola vez por pantalla: en un navegador nuevo ArranquePOS lo vuelve a llamar.
  if (dataEl.posxListo){ return; }
  dataEl.posxListo = true;
  var data;
  try { data = JSON.parse(dataEl.textContent || dataEl.innerHTML); } catch(e){ return; }
  var productos = data.productos || [];
  var listaId = data.listaInicial || '';

  var byId = {};
  for (var i=0;i<productos.length;i++){ byId[productos[i].id] = productos[i]; }

  var cart = {}; // id -> { id: , cantidad: , precioUnit: }

  function fmt(n){
    n = Math.round(Number(n)||0);
    var neg = n < 0; var s = String(Math.abs(n)); var out = '';
    while (s.length > 3){ out = '.' + s.slice(s.length-3) + out; s = s.slice(0, s.length-3); }
    out = s + out;
    return (neg ? '-$' : '$') + out;
  }
  function norm(s){
    s = (s||'').toLowerCase();
    if (s.normalize){ try { s = s.normalize('NFD').replace(/[\\u0300-\\u036f]/g, ''); } catch(e){} }
    return s;
  }
  // Precio de la lista según cuántos van: el del tramo que alcanza o, si no llega, el primero.
  function precioDe(p, cant, lista){
    var t = (p.precios || {})[lista || listaId] || [];
    var v = t.length ? t[0][1] : 0;
    for (var i=0;i<t.length;i++){ if ((cant || 1) >= t[i][0]){ v = t[i][1]; } }
    return Number(v) || 0;
  }
  // Los de una familia con la misma escala se suman para el precio: 50 surtidos y 10 tradicionales son 60.
  function escala(l){ return JSON.stringify((byId[l.id].precios || {})[l.lista] || []); }
  function juntos(l){
    var f = byId[l.id].fam; var keys = cartKeys(); var n = 0;
    for (var i=0;i<keys.length;i++){ var o = cart[keys[i]]; if (o === l || (f && byId[o.id].fam === f && escala(o) === escala(l))){ n += o.cantidad; } }
    return n;
  }
  function precios(){ var keys = cartKeys(); for (var i=0;i<keys.length;i++){ var l = cart[keys[i]]; l.precioUnit = precioDe(byId[l.id], juntos(l), l.lista); } }
  function cartKeys(){ return Object.keys(cart); }

  // --- Refrescar precios visibles al cambiar de lista ---
  function refreshPrecios(){
    var btns = document.getElementsByClassName('posx-pbtn');
    for (var i=0;i<btns.length;i++){
      var b = btns[i];
      var p = byId[b.getAttribute('data-id')];
      if(!p) continue;
      var pr = precioDe(p);
      b.setAttribute('data-precio', pr);
      var el = b.getElementsByClassName('posx-pprecio')[0];
      if(el){ el.textContent = fmt(pr); }
    }
  }

  function addItem(id, n){
    var p = byId[id];
    if(!p){ return; }
    var cur = cart[id];
    var cant = (cur ? cur.cantidad : 0) + n;
    if (cant <= 0){ delete cart[id]; }
    else { var li = cur ? cur.lista : listaId; cart[id] = { id: id, cantidad: cant, lista: li, precioUnit: 0 }; }
    precios(); renderCart();
  }
  function quitar(id){ delete cart[id]; precios(); renderCart(); }
  // Dejar justo 1, 10, 25, 50... de un toque.
  function saltos(p, l){
    var c = (p && p.cant) || []; if (c.length < 2){ return ''; }
    var h = '<div class="posx-saltos">';
    for (var i=0;i<c.length;i++){ h += '<button type="button" class="posx-salto' + (l.cantidad === c[i] ? ' posx-salto-on' : '') + '" data-act="poner" data-n="' + c[i] + '" data-id="' + l.id + '">' + c[i] + '</button>'; }
    return h + '</div><label class="posx-mas">¿Cuántos más? <input type="number" min="1" step="1" class="posx-qnum" data-mas="1" data-id="' + l.id + '"></label>';
  }
  function vaciar(){ cart = {}; clave = ''; renderCart(); }

  // Lo marcado queda anotado en el equipo hasta que se guarda: si la página se recarga, vuelve.
  var GUARDADA = 'ventaEnCursoPOS'; var clave = ''; var lista = false;
  function nuevaClave(){ return 'v' + new Date().getTime().toString(36) + (Math.random().toString(36).slice(2, 12) + '0000000000').slice(0, 10); }
  function anotar(){
    if (!lista){ return; }
    try {
      if (cartKeys().length === 0){ localStorage.removeItem(GUARDADA); return; }
      localStorage.setItem(GUARDADA, JSON.stringify({ cart: cart, desc: (document.getElementById('posxDesc') || {}).value || '', clave: clave, en: new Date().getTime() }));
    } catch(e){}
  }
  function recuperar(){
    lista = true;
    if (cartKeys().length > 0){ anotar(); return; }
    try {
      var v = JSON.parse(localStorage.getItem(GUARDADA) || 'null');
      if (!v || !v.cart || new Date().getTime() - v.en > 43200000 || (data.guardadas || []).indexOf(v.clave) !== -1){ localStorage.removeItem(GUARDADA); return; }
      var yaHabia = cartKeys().length > 0;
      for (var id in v.cart){ if (byId[id] && v.cart[id].cantidad > 0){ cart[id] = v.cart[id]; } }
      if (cartKeys().length === 0){ return; }
      clave = yaHabia ? '' : (v.clave || '');
      var d = document.getElementById('posxDesc'); if (d){ d.value = v.desc || ''; }
      precios(); renderCart();
      if (form){ form.posxFirma = firmaDe(); } // si le agregan algo, ya es otra venta y lleva otra clave
      var av = document.getElementById('posxVolvio');
      if (av){ av.textContent = 'Quedó una venta sin guardar: ' + fmt(totales().total) + '. Toca Cobrar para guardarla, o Vaciar venta si no va.'; av.style.display = ''; }
    } catch(e){}
  }

  function totales(){
    var keys = cartKeys(); var sub = 0; var n = 0;
    for (var i=0;i<keys.length;i++){ var l = cart[keys[i]]; sub += l.precioUnit * l.cantidad; n += l.cantidad; }
    var descEl = document.getElementById('posxDesc');
    var desc = descEl ? (Number(descEl.value)||0) : 0;
    if (desc < 0) desc = 0; if (desc > sub) desc = sub;
    return { sub: sub, desc: desc, total: sub - desc, n: n };
  }

  function renderCart(){
    var cont = document.getElementById('posxLineas');
    var keys = cartKeys();
    if (keys.length === 0){
      cont.innerHTML = '<p class="posx-vacio">Toca productos para agregarlos.</p>';
    } else {
      var html = '';
      for (var i=0;i<keys.length;i++){
        var l = cart[keys[i]];
        var p = byId[l.id];
        var nom = p ? p.nombre : '';
        html += '<div class="posx-linea" data-id="'+l.id+'">'
          + '<div class="posx-linea-top"><span class="posx-linea-nom"></span>'
          + '<span class="posx-linea-sub">'+fmt(l.precioUnit*l.cantidad)+'</span></div>'
          + '<div class="posx-linea-ctrl">'
          + '<button type="button" class="posx-qbtn" data-act="menos" data-id="'+l.id+'">\\u2212</button>'
          + '<input type="number" min="1" step="1" class="posx-qnum" aria-label="Cantidad" data-id="'+l.id+'" value="'+l.cantidad+'">'
          + '<button type="button" class="posx-qbtn" data-act="mas" data-id="'+l.id+'">+</button>'
          + '<button type="button" class="posx-linea-quitar" data-act="quitar" data-id="'+l.id+'">Quitar</button>'
          + '</div>' + saltos(p, l) + '</div>';
      }
      cont.innerHTML = html;
      // Poner nombres como texto (evita inyección desde el nombre del producto).
      var noms = cont.getElementsByClassName('posx-linea-nom');
      var j = 0;
      for (var k=0;k<keys.length;k++){ var pp = byId[keys[k]]; if(noms[j]){ noms[j].textContent = pp ? pp.nombre : ''; } j++; }
    }

    var t = totales();
    document.getElementById('posxTotal').textContent = fmt(t.total);
    document.getElementById('posxBarraTotal').textContent = fmt(t.total);
    document.getElementById('posxBarraN').textContent = t.n + (t.n === 1 ? ' ítem' : ' ítems');
    document.getElementById('posxItems').value = JSON.stringify(itemsParaEnviar());
    document.getElementById('posxDescuentoHidden').value = String(t.desc);
    var medios = document.getElementsByClassName('posx-medio');
    for (var mi=0; mi<medios.length; mi++){
      if (t.n === 0){ medios[mi].setAttribute('disabled','disabled'); } else { medios[mi].removeAttribute('disabled'); }
    }
    if (t.n === 0){ elegirMedio(''); var vol = document.getElementById('posxVolvio'); if (vol){ vol.style.display = 'none'; } } else { pintarMedio(); }
    anotar();
    var paga = document.getElementById('posxPaga');
    if (paga){ paga.textContent = t.n === 0 ? 'Toca productos para vender' : '¿Cómo paga los ' + fmt(t.total) + '?'; }
    // Burbuja con cuántos van de cada producto.
    var btns = document.getElementsByClassName('posx-pbtn');
    for (var bi=0; bi<btns.length; bi++){
      var l2 = cart[btns[bi].getAttribute('data-id')];
      var bub = btns[bi].getElementsByClassName('posx-pcant')[0];
      if (bub){ bub.textContent = l2 ? String(l2.cantidad) : '0'; }
      btns[bi].className = l2 ? 'posx-pbtn posx-pbtn-on' : 'posx-pbtn';
    }
  }

  // Cómo paga: el que se tocó queda marcado mientras guarda.
  function pintarMedio(){
    var m = document.getElementById('posxMedio').value;
    var bs = document.getElementsByClassName('posx-medio');
    for (var i=0;i<bs.length;i++){
      var es = m !== '' && bs[i].getAttribute('data-medio') === m;
      bs[i].className = bs[i].className.replace(/ posx-medio-on| posx-medio-off/g, '') + (es ? ' posx-medio-on' : (m !== '' ? ' posx-medio-off' : ''));
    }
  }
  function elegirMedio(m){ document.getElementById('posxMedio').value = m; pintarMedio(); }

  function firmaDe(){ return JSON.stringify(itemsParaEnviar()) + totales().desc; }
  function itemsParaEnviar(){
    var keys = cartKeys(); var arr = [];
    for (var i=0;i<keys.length;i++){ var l = cart[keys[i]]; arr.push({ productoId: l.id, cantidad: l.cantidad, precioUnit: l.precioUnit }); }
    return arr;
  }

  // Todas las palabras escritas deben estar en el nombre: "paletas de agua" encuentra Paleta de Agua.
  function calzaBusqueda(nombre, q){
    if (nombre.indexOf(q) !== -1){ return true; }
    var ps = q.split(/\\s+/);
    for (var i=0;i<ps.length;i++){
      var w = ps[i]; if (w.length > 3){ w = w.replace(/s$/, ''); }
      if (w && nombre.indexOf(w) === -1){ return false; }
    }
    return true;
  }

  // --- Categorías ---
  function filtrar(){
    var catOn = document.querySelector('.posx-cat-on');
    var linea = catOn ? catOn.getAttribute('data-linea') : '';
    var q = norm((document.getElementById('posxBuscar')||{}).value || '');
    var btns = document.getElementsByClassName('posx-pbtn');
    for (var i=0;i<btns.length;i++){
      var b = btns[i];
      // Al buscar se mira en todas las secciones; si no, solo en la que está abierta.
      var ok = q === '' ? (b.getAttribute('data-linea') === linea) : calzaBusqueda(norm(b.getAttribute('data-buscar')), q);
      b.style.display = ok ? '' : 'none';
    }
    var cats = document.getElementById('posxCats');
    if (cats){ cats.className = (linea === '' && q === '') ? 'posx-cats posx-cats-ini' : 'posx-cats'; }
  }

  // --- Overlays ---
  var abiertoEn = 0; // un doble toque en Cobrar no paga
  function abrir(id){ abiertoEn = new Date().getTime(); var el = document.getElementById(id); if(el){ el.className = 'posx-overlay posx-open'; } }
  function cerrar(id){ var el = document.getElementById(id); if(el){ el.className = 'posx-overlay'; } }

  // ===== Eventos =====
  // Click en producto
  var prodsCont = document.getElementById('posxProds');
  if (prodsCont){
    prodsCont.addEventListener('click', function(ev){
      var t = ev.target;
      var n = t && t.getAttribute && t.getAttribute('data-menos') ? -1 : 1;
      while (t && t !== prodsCont && (!t.className || String(t.className).indexOf('posx-pbtn') === -1)){ t = t.parentNode; }
      if (t && t.getAttribute){ var id = t.getAttribute('data-id'); if(id){ addItem(id, n); if (buscar && buscar.value){ yaEligio = true; } } }
    });
  }

  // Click en categoría
  var catsCont = document.getElementById('posxCats');
  if (catsCont){
    catsCont.addEventListener('click', function(ev){
      var t = ev.target;
      if (t && t.getAttribute && t.getAttribute('data-linea') !== null){
        var all = catsCont.getElementsByClassName('posx-cat');
        var estaba = t.className.indexOf('posx-cat-on') !== -1;
        for (var i=0;i<all.length;i++){ all[i].className = 'posx-cat'; }
        // Tocar la que ya está abierta la cierra y vuelve a las secciones.
        if (!estaba){ t.className = 'posx-cat posx-cat-on'; }
        if (buscar){ buscar.value = ''; }
        var prodsTop = document.getElementById('posxProds'); if (prodsTop){ prodsTop.scrollTop = 0; }
        filtrar();
      }
    });
  }

  // Buscar. Si de lo buscado ya se tocó algo, al volver al campo se parte de cero, con otro producto.
  var yaEligio = false;
  var buscar = document.getElementById('posxBuscar');
  var otraBusqueda = function(){ if (yaEligio){ yaEligio = false; buscar.value = ''; filtrar(); } };
  if (buscar){ buscar.addEventListener('focus', otraBusqueda); buscar.addEventListener('click', otraBusqueda); buscar.addEventListener('input', function(){ yaEligio = false; }); }
  if (buscar){ buscar.addEventListener('input', filtrar); buscar.addEventListener('keyup', filtrar); }

  // Lista de precios
  var selLista = document.getElementById('posxLista');
  if (selLista){ selLista.addEventListener('change', function(){ listaId = selLista.value; refreshPrecios(); }); }

  // Carrito: +/- / quitar
  var lineasCont = document.getElementById('posxLineas');
  if (lineasCont){
    lineasCont.addEventListener('click', function(ev){
      var t = ev.target; var act = t && t.getAttribute ? t.getAttribute('data-act') : null;
      if(!act){ return; }
      var id = t.getAttribute('data-id');
      if (act === 'mas'){ addItem(id, 1); }
      else if (act === 'menos'){ addItem(id, -1); }
      else if (act === 'quitar'){ quitar(id); }
      else if (act === 'poner' && cart[id]){ addItem(id, Number(t.getAttribute('data-n')) - cart[id].cantidad); }
    });
    // Escribir la cantidad, o cuántos más: el precio es el del tramo que alcanzan todos. Vacío o 0 deja la que había.
    lineasCont.addEventListener('change', function(ev){
      var t = ev.target; if (!t || String(t.className) !== 'posx-qnum'){ return; }
      var id = t.getAttribute('data-id'); var n = Math.floor(Number(t.value));
      if (cart[id] && n > 0){ addItem(id, t.getAttribute('data-mas') ? n : n - cart[id].cantidad); } else { renderCart(); }
    });
    lineasCont.addEventListener('keydown', function(ev){
      if (ev.keyCode === 13 && ev.target && String(ev.target.className) === 'posx-qnum'){ ev.preventDefault(); ev.target.blur(); }
    });
  }

  // Descuento -> recalcular
  var descEl = document.getElementById('posxDesc');
  if (descEl){ descEl.addEventListener('input', renderCart); descEl.addEventListener('keyup', renderCart); }

  // Botones de overlays
  var verBtn = document.getElementById('posxVer');
  if (verBtn){ verBtn.addEventListener('click', function(){ abrir('posxCarrito'); }); }
  var barra = document.getElementById('posxBarra');
  if (barra){ barra.addEventListener('click', function(ev){ if (ev.target === barra || (ev.target && String(ev.target.className).indexOf('posx-barra-info')!==-1) || (ev.target && ev.target.parentNode===barra)) { abrir('posxCarrito'); } }); }
  var cerrarCarrito = document.getElementById('posxCerrarCarrito');
  if (cerrarCarrito){ cerrarCarrito.addEventListener('click', function(){ cerrar('posxCarrito'); elegirMedio(''); }); }
  // Seguir agregando: lo marcado queda, y se vuelve a las secciones y al buscador.
  var otroBtn = document.getElementById('posxOtro');
  if (otroBtn){ otroBtn.addEventListener('click', function(){
    cerrar('posxCarrito'); elegirMedio(''); yaEligio = false; if (buscar){ buscar.value = ''; }
    var on = document.querySelector('.posx-cat-on'); if (on){ on.className = 'posx-cat'; }
    filtrar();
  }); }
  var vaciarBtn = document.getElementById('posxVaciar');
  if (vaciarBtn){ vaciarBtn.addEventListener('click', vaciar); }

  var abrirCierre = document.getElementById('posxAbrirCierre');
  if (abrirCierre){ abrirCierre.addEventListener('click', function(){ abrir('posxCierre'); }); }
  var cerrarCierre = document.getElementById('posxCerrarCierre');
  if (cerrarCierre){ cerrarCierre.addEventListener('click', function(){ cerrar('posxCierre'); }); }
  if (/[?&]error=sin_contar/.test(window.location.search)){ abrir('posxCierre'); }

  // Cierre: no se cierra con el efectivo en 0 si debería haber plata; y la máquina
  // de tarjetas se compara al tiro con lo anotado como débito.
  var formCierre = document.getElementById('posxFormCierre');
  if (formCierre){
    var esperadoCierre = Number(formCierre.getAttribute('data-esperado')) || 0;
    var debitoCierre = Number(formCierre.getAttribute('data-debito')) || 0;
    var valNum = function(id){ var el = document.getElementById(id); return el ? (Number(String(el.value).replace(/[^0-9]/g, '')) || 0) : 0; };
    var maqEl = document.getElementById('maquinaTarjetas');
    var maqDif = document.getElementById('posxMaquinaDif');
    var mostrarMaq = function(){
      if (!maqEl || !maqDif){ return; }
      if (String(maqEl.value) === ''){ maqDif.textContent = ''; return; }
      var d = valNum('maquinaTarjetas') - debitoCierre;
      maqDif.textContent = d === 0 ? 'Cuadra con las ventas con tarjeta ✓' : (d > 0 ? 'La máquina marca ' + fmt(d) + ' más que las ventas con tarjeta: ¿alguna se marcó como efectivo?' : 'La máquina marca ' + fmt(-d) + ' menos que las ventas con tarjeta.');
    };
    if (maqEl){ maqEl.addEventListener('input', mostrarMaq); maqEl.addEventListener('keyup', mostrarMaq); }
    formCierre.addEventListener('submit', function(ev){
      if (esperadoCierre > 0 && valNum('efectivoContado') === 0 && valNum('efectivoApartado') === 0){
        ev.preventDefault();
        var av = document.getElementById('posxSinContar');
        if (av){ av.style.display = ''; }
        var ef = document.getElementById('efectivoContado');
        if (ef && ef.focus){ ef.focus(); }
      }
    });
  }

  var mediosCont = document.getElementById('posxForm');
  if (mediosCont){
    mediosCont.addEventListener('click', function(ev){
      var t = ev.target;
      while (t && t !== mediosCont && !(t.getAttribute && t.getAttribute('data-medio'))){ t = t.parentNode; }
      if (!t || t === mediosCont || t.disabled){ return; }
      if (enviando || new Date().getTime() - abiertoEn < 600){ ev.preventDefault(); return; }
      elegirMedio(t.getAttribute('data-medio'));
    });
  }

  // Al enviar la venta: asegurar datos actualizados en los hidden.
  var form = document.getElementById('posxForm'); var enviando = false;
  if (form){
    form.addEventListener('submit', function(ev){
      var t = totales();
      // Sin productos, o ya se está guardando (doble toque): no se envía.
      if (t.n === 0 || enviando || document.getElementById('posxMedio').value === ''){ ev.preventDefault(); return; }
      // Siempre se manda como un formulario normal y la página vuelve de cero. Si lo tomaba React (en un
      // teléfono nuevo), la pantalla no se recargaba y desde la segunda venta no se guardaba nada.
      ev.stopPropagation();
      // Sin lo que manda el servidor no se guardaría: se recarga, y la venta vuelve sola con su aviso.
      if (!form.querySelector('input[name^="$ACTION"]')){ ev.preventDefault(); anotar(); window.location.reload(); return; }
      form.setAttribute('action', '/caja/pos'); // al refrescarse la pantalla, React lo deja sin destino
      enviando = true;
      // Misma venta, misma clave: mandada dos veces se anota una.
      var firma = firmaDe();
      if (!clave || form.posxFirma !== firma){ if (form.posxFirma || !clave){ clave = nuevaClave(); } form.posxFirma = firma; }
      document.getElementById('posxClave').value = clave;
      anotar();
      var paga = document.getElementById('posxPaga'); if (paga){ paga.textContent = 'Guardando\u2026'; }
      document.getElementById('posxItems').value = JSON.stringify(itemsParaEnviar());
      document.getElementById('posxDescuentoHidden').value = String(t.desc);
    });
  }

  // Si no había internet y se vuelve atrás, se puede tocar de nuevo.
  window.addEventListener('pageshow', function(ev){ if (ev.persisted){ enviando = false; elegirMedio(''); renderCart(); } });

  var hecho = document.getElementById('posxHecho');
  if (hecho){
    setTimeout(function(){
      hecho.style.display = 'none';
      if (window.history && window.history.replaceState){ window.history.replaceState(null, '', '/caja/pos'); }
    }, 6000);
  }

  renderCart();
  filtrar();
  // La recién guardada se borra del teléfono al tiro, sin esperar.
  try { var g0 = JSON.parse(localStorage.getItem(GUARDADA) || 'null'); if (g0 && (data.guardadas || []).indexOf(g0.clave) !== -1){ localStorage.removeItem(GUARDADA); } } catch(e){}
  setTimeout(recuperar, 700); // cuando la página ya terminó de armarse
})();
`;
