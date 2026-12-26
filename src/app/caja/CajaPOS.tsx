"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { TIPOS_DOCUMENTO, tipoDocumentoLabel } from "@/lib/dominio/ventas";
import { afichePromo, fotoProducto } from "@/lib/dominio/fotos-producto";
import { SECCIONES } from "@/lib/dominio/secciones-local";
import DictarVenta from "./DictarVenta";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import Link from "next/link";
import { venderCaja } from "./actions";

type Escalon = { desde: number; precio: number; label: string };
type Prod = { id: string; nombre: string; formato: string | null; promo: boolean; seccion: string; escalera: Escalon[]; stock: number; fotoUrl?: string | null };
/** En el carrito solo guardamos cantidad y (opcional) un precio forzado a mano. */
type Item = { cantidad: number; precioManual?: number };
type Cliente = { id: string; nombreNegocio: string; comuna: string; rut: string | null };

const EN_CURSO = "ventaEnCurso";
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Escalón que aplica según la cantidad (el de mayor "desde" alcanzado). */
function escalonActivo(esc: Escalon[], cantidad: number): Escalon | null {
  let activo: Escalon | null = null;
  for (const e of esc) if (cantidad >= e.desde) activo = e; // escalera ordenada asc
  return activo ?? esc[0] ?? null;
}
const precioAuto = (p: Prod, cantidad: number) => escalonActivo(p.escalera, cantidad)?.precio ?? 0;

export default function CajaPOS({ productos, clientes = [], errorFactura = false, seccionInicial = "", vendido = "", aviso = "" }: {
  productos: Prod[]; clientes?: Cliente[]; errorFactura?: boolean; seccionInicial?: string;
  /** La venta recién guardada y lo que se dice de ella. */ vendido?: string; aviso?: string;
}) {
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, Item>>({});
  const [descuento, setDescuento] = useState("");
  // Cliente y documento tributario de la venta.
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [qCliente, setQCliente] = useState("");
  const [nuevoCliente, setNuevoCliente] = useState(false);
  const [tipoDoc, setTipoDoc] = useState("boleta");
  const [medio, setMedio] = useState("efectivo");
  const [seccion, setSeccion] = useState(seccionInicial); // vacía = se ven solo las secciones, sin productos
  const [editando, setEditando] = useState(""); // producto cuyo precio se está cambiando
  const [abrirExtras, setAbrirExtras] = useState(errorFactura);
  const ventaRef = useRef<HTMLElement>(null);
  const [ventaALaVista, setVentaALaVista] = useState(false);
  const hayVenta = Object.keys(cart).length > 0;
  // Tras cobrar se vuelve a esta misma pantalla: la venta anterior se limpia y queda lista para otra.
  const [ultima, setUltima] = useState(vendido);
  if (vendido && vendido !== ultima) {
    setUltima(vendido); setCart({}); setDescuento(""); setCliente(null); setQCliente(""); setNuevoCliente(false);
    setTipoDoc("boleta"); setMedio("efectivo"); setSeccion(""); setQuery(""); setEditando(""); setAbrirExtras(false);
  }
  useEffect(() => { if (ultima) window.scrollTo({ top: 0 }); }, [ultima]);
  const abrirSeccion = (id: string) => { setSeccion((s) => (s === id ? "" : id)); window.scrollTo({ top: 0 }); };
  useEffect(() => {
    const el = ventaRef.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => setVentaALaVista(e.isIntersecting), { rootMargin: "0px 0px -140px 0px" });
    o.observe(el);
    return () => { o.disconnect(); setVentaALaVista(false); };
  }, [hayVenta]);

  const clientesFiltrados = useMemo(() => {
    const t = qCliente.trim().toLowerCase();
    if (!t) return [];
    return clientes
      .filter((c) => c.nombreNegocio.toLowerCase().includes(t) || (c.comuna ?? "").toLowerCase().includes(t) || (c.rut ?? "").toLowerCase().includes(t))
      .slice(0, 6);
  }, [qCliente, clientes]);

  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);

  const add = (id: string, n = 1) =>
    setCart((c) => {
      const p = porId.get(id);
      if (!p) return c;
      const prev = c[id];
      const cantidad = (prev?.cantidad ?? 0) + n;
      if (cantidad <= 0) {
        const next = { ...c };
        delete next[id];
        return next;
      }
      return { ...c, [id]: { cantidad, precioManual: prev?.precioManual } };
    });
  const setCantidad = (id: string, val: number) =>
    setCart((c) => {
      const prev = c[id];
      if (!prev) return c;
      if (!Number.isFinite(val) || val <= 0) {
        const next = { ...c };
        delete next[id];
        return next;
      }
      return { ...c, [id]: { ...prev, cantidad: Math.floor(val) } };
    });
  const setPrecioManual = (id: string, val: number) =>
    setCart((c) => (c[id] ? { ...c, [id]: { ...c[id], precioManual: Math.max(0, val) } } : c));
  const vaciar = () => setCart({});
  // Si en medio de una venta se sale a crear un producto, lo que ya iba marcado vuelve solo.
  const guardarVenta = () => { try { sessionStorage.setItem(EN_CURSO, JSON.stringify(cart)); } catch { /* sin memoria: parte de cero */ } };
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const v = JSON.parse(sessionStorage.getItem(EN_CURSO) ?? "null") as Record<string, Item> | null;
        sessionStorage.removeItem(EN_CURSO);
        if (v) setCart((c) => (Object.keys(c).length ? c : Object.fromEntries(Object.entries(v).filter(([id, i]) => porId.has(id) && i.cantidad > 0))));
      } catch { /* nada que recuperar */ }
    }, 0);
    return () => clearTimeout(t);
  }, [porId]);

  const resultados = query.trim()
    ? productos.filter((p) => norm(p.nombre).includes(norm(query.trim()))).slice(0, 12)
    : [];
  // Una sección por tipo de producto. Dentro vienen ordenados: primero lo que más se vende hoy.
  const secciones = useMemo(() => SECCIONES.map((x) => ({ ...x, productos: productos.filter((p) => p.seccion === x.id && precioAuto(p, 1) > 0) })).filter((x) => x.productos.length > 0), [productos]);
  const abierta = secciones.find((x) => x.id === seccion);

  // Líneas: precio unitario automático por cantidad (o el forzado a mano).
  const lineas = Object.entries(cart).filter(([id]) => porId.has(id)).map(([id, it]) => {
    const p = porId.get(id)!;
    const auto = escalonActivo(p.escalera, it.cantidad);
    const precioUnit = it.precioManual ?? auto?.precio ?? 0;
    return {
      productoId: id,
      nombre: p.nombre,
      cantidad: it.cantidad,
      precioUnit,
      manual: it.precioManual != null,
      tramoLabel: auto?.label ?? "",
      porMayor: p.escalera.some((e) => e.desde >= 50),
    };
  });
  const itemsVenta = lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad, precioUnit: l.precioUnit }));

  const subtotal = lineas.reduce((s, l) => s + l.precioUnit * l.cantidad, 0);
  const desc = Math.max(0, Math.min(Number(descuento) || 0, subtotal));
  const total = subtotal - desc;
  // Lo elegido se ve aunque la sección esté cerrada.
  const resumenExtras = [tipoDoc !== "boleta" ? tipoDocumentoLabel[tipoDoc] ?? tipoDoc : "", cliente?.nombreNegocio ?? "", desc > 0 ? `Descuento ${fmtCLP(desc)}` : ""].filter(Boolean).join(", ") || "Factura, cliente o descuento";

  const unidades = lineas.reduce((s, l) => s + l.cantidad, 0);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5">
        <DictarVenta productos={productos} agregar={add} alSalir={guardarVenta}>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar" aria-label="Buscar producto" className="l-in min-w-0 flex-1" />
        </DictarVenta>

        {/* Se parte por las secciones, sin fotos. Al abrir una pasan a una fila y abajo van solo sus productos. */}
        {!query.trim() && (
          <div role="group" aria-label="Secciones" className={abierta ? "l-secciones sticky top-[60px] z-[5] -mx-4 flex gap-2 overflow-x-auto px-4 py-2 lg:mx-0 lg:px-1" : "grid grid-cols-2 gap-3 sm:grid-cols-3"}>
            {secciones.map((x) => (
              <button key={x.id} type="button" aria-pressed={abierta?.id === x.id} onClick={() => abrirSeccion(x.id)} className={abierta ? "l-sec" : `l-puerta l-puerta-${x.id}`}>{x.nombre}</button>
            ))}
            {!abierta && <Link href="/caja/inventario" onClick={guardarVenta} className="l-puerta l-puerta-mas">Productos y fotos</Link>}
          </div>
        )}

        {query.trim() ? (
          resultados.length > 0 ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{resultados.map((p) => <Ficha key={p.id} p={p} van={cart[p.id]?.cantidad} tocar={() => add(p.id)} menos={() => add(p.id, -1)} />)}</div> : (
            <p className="flex items-center justify-between gap-3">
              <span>No está <b>{query.trim()}</b></span>
              <Link href={`/caja/nuevo-producto?nombre=${encodeURIComponent(query.trim())}`} onClick={guardarVenta} className="shrink-0 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Agregarlo</Link>
            </p>
          )
        ) : abierta && (
          <section aria-label={abierta.nombre} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <h2 className="sr-only">{abierta.nombre}</h2>
            {abierta.productos.map((p) => p.promo
              ? <Afiche key={p.id} p={p} van={cart[p.id]?.cantidad} tocar={() => add(p.id)} menos={() => add(p.id, -1)} />
              : <Ficha key={p.id} p={p} van={cart[p.id]?.cantidad} tocar={() => add(p.id)} menos={() => add(p.id, -1)} />)}
            {abierta.id !== "promos" && <Link href={`/caja/nuevo-producto?seccion=${abierta.id}`} onClick={guardarVenta} className="grid min-h-[150px] place-items-center rounded-[18px] border-2 border-dashed border-slate-300 p-3 text-center font-extrabold text-[#0f5f9c] dark:text-[#8ccbf5]">+ Agregar</Link>}
          </section>
        )}
        {!query.trim() && abierta && <Link href={`/caja/inventario?seccion=${abierta.id}`} onClick={guardarVenta} className="block py-2 text-center font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">{abierta.id === "promos" ? "Quitar promos" : "Quitar productos o poner fotos"}</Link>}
      </div>

      {/* La venta: aparece recién cuando hay algo que cobrar. */}
      {lineas.length > 0 && (
        <section ref={ventaRef} className="scroll-mb-4 lg:sticky lg:top-20 lg:self-start">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl">Venta</h2>
            <button type="button" onClick={vaciar} className="py-1 font-bold text-slate-500 underline">Vaciar</button>
          </div>
          <ul className="l-carta mt-2 divide-y divide-slate-200 py-1">
            {lineas.map((l) => (
              <li key={l.productoId} className="py-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 flex-1 font-bold leading-tight">{l.nombre}</span>
                  <b className="l-num shrink-0 text-lg">{fmtCLP(l.precioUnit * l.cantidad)}</b>
                  <button type="button" aria-label={`Quitar ${l.nombre}`} onClick={() => setCantidad(l.productoId, 0)} className="-mr-1 -mt-1.5 grid h-10 w-10 shrink-0 place-items-center rounded-full text-red-700 active:bg-red-50 dark:text-red-300"><Equis /></button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <button type="button" aria-label={`Uno menos de ${l.nombre}`} onClick={() => add(l.productoId, -1)} className="l-op w-12 px-0 text-xl">−</button>
                  <input type="number" min="1" step="1" inputMode="numeric" aria-label={`Cantidad de ${l.nombre}`} value={l.cantidad}
                    onChange={(e) => setCantidad(l.productoId, Number(e.target.value))} className="l-in !w-20 !px-1 text-center" />
                  <button type="button" aria-label={`Uno más de ${l.nombre}`} onClick={() => add(l.productoId, 1)} className="l-op w-12 px-0 text-xl">+</button>
                  {editando === l.productoId ? (
                    <input type="number" min="0" step="1" inputMode="numeric" autoFocus aria-label={`Precio de ${l.nombre}`} value={l.precioUnit}
                      onChange={(e) => setPrecioManual(l.productoId, Number(e.target.value))} onBlur={() => setEditando("")} className="l-in ml-auto !w-28 !px-2 text-right" />
                  ) : (
                    <button type="button" onClick={() => setEditando(l.productoId)} className="ml-auto whitespace-nowrap py-2 text-right text-[15px] font-bold text-slate-500 underline decoration-dotted underline-offset-4" title={l.manual ? "Precio puesto a mano" : l.tramoLabel}>a {fmtCLP(l.precioUnit)}</button>
                  )}
                </div>
                {l.porMayor && (
                  <div className="mt-2 flex gap-2">
                    {[50, 100, 200].map((n) => <button key={n} type="button" aria-pressed={l.cantidad === n} onClick={() => setCantidad(l.productoId, n)} className="l-op min-h-[42px] flex-1">{n}</button>)}
                  </div>
                )}
              </li>
            ))}
          </ul>

          <form action={venderCaja} className="mt-4 space-y-3">
            <input type="hidden" name="items" value={JSON.stringify(itemsVenta)} />
            <input type="hidden" name="descuento" value={String(desc)} />
            <input type="hidden" name="negocioId" value={cliente?.id ?? ""} />
            <input type="hidden" name="medio" value={medio} />
            {errorFactura && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm font-bold text-red-800">Para factura, el cliente necesita RUT, razón social y giro.</p>}

            {/* Lo que no se usa en cada venta queda guardado aquí. */}
            <details className="l-mas" open={abrirExtras} onToggle={(e) => setAbrirExtras(e.currentTarget.open)}>
              <summary>{resumenExtras}</summary>
              <div className="mt-2 space-y-2">
                <select name="tipoDocumento" aria-label="Documento" value={tipoDoc} onChange={(e) => setTipoDoc(e.target.value)} className="l-in">
                  {TIPOS_DOCUMENTO.map((t) => <option key={t} value={t}>{tipoDocumentoLabel[t]}</option>)}
                </select>

                {cliente ? (
                  <div className="flex items-center justify-between gap-2 py-1">
                    <span className="min-w-0 truncate font-bold">{cliente.nombreNegocio}{cliente.rut ? <span className="ml-1.5 font-normal text-slate-500">{cliente.rut}</span> : null}</span>
                    <button type="button" onClick={() => setCliente(null)} className="shrink-0 py-2 font-bold text-slate-500 underline">Quitar</button>
                  </div>
                ) : nuevoCliente ? (
                  <div className="space-y-2">
                    <input name="nuevoNombre" required placeholder="Nombre del cliente o negocio" defaultValue={qCliente.trim()} className="l-in" />
                    <input name="nuevoWhatsapp" inputMode="tel" placeholder="WhatsApp" className="l-in" />
                    {tipoDoc === "factura" && (
                      <>
                        <input name="nuevoRut" required placeholder="RUT" className="l-in" />
                        <input name="nuevaRazonSocial" required placeholder="Razón social" className="l-in" />
                        <input name="nuevoGiro" required placeholder="Giro" className="l-in" />
                      </>
                    )}
                    <button type="button" onClick={() => setNuevoCliente(false)} className="py-1 font-bold text-slate-500 underline">Cancelar</button>
                  </div>
                ) : (
                  <>
                    <input value={qCliente} onChange={(e) => setQCliente(e.target.value)} aria-label="Cliente" placeholder={tipoDoc === "factura" ? "Cliente con RUT" : "Cliente"} className="l-in" />
                    {clientesFiltrados.map((c) => (
                      <button key={c.id} type="button" onClick={() => { setCliente(c); setQCliente(""); }} className="l-op flex w-full items-center justify-between gap-2 text-left">
                        <span className="truncate">{c.nombreNegocio}</span>
                        <span className="shrink-0 text-sm font-normal text-slate-500">{c.rut ?? c.comuna}</span>
                      </button>
                    ))}
                    {(qCliente.trim().length >= 2 || tipoDoc === "factura") && (
                      <button type="button" onClick={() => setNuevoCliente(true)} className="l-g">Crear cliente{qCliente.trim() ? ` «${qCliente.trim()}»` : ""}</button>
                    )}
                  </>
                )}

                <label className="flex items-center justify-between gap-3 font-bold">Descuento
                  <input type="number" min="0" step="1" inputMode="numeric" value={descuento} onChange={(e) => setDescuento(e.target.value)} placeholder="0" className="l-in !w-32 text-right" />
                </label>
              </div>
            </details>

            <div className="grid grid-cols-3 gap-2">
              {([["efectivo", "Efectivo"], ["debito", "Débito"], ["transferencia", "Transferencia"]] as const).map(([m, lbl]) => (
                <button key={m} type="button" aria-pressed={medio === m} onClick={() => setMedio(m)} className="l-op px-1 text-[14px]">{lbl}</button>
              ))}
            </div>
            <div className="flex gap-5">
              {([["tarjeta", "Crédito"], ["otro", "Otro medio"]] as const).map(([m, lbl]) => (
                <button key={m} type="button" aria-pressed={medio === m} onClick={() => setMedio(m)} className={`py-1 font-bold underline-offset-4 ${medio === m ? "text-[#0f5f9c] underline dark:text-[#8ccbf5]" : "text-slate-500"}`}>{medio === m ? "✓ " : ""}{lbl}</button>
              ))}
            </div>

            <BotonEnviar disabled={tipoDoc === "factura" && !cliente && !nuevoCliente} className="l-b text-xl" enviando="Guardando…">Cobrar {fmtCLP(total)}</BotonEnviar>
          </form>
        </section>
      )}
      {/* En el computador, la columna de la venta se guarda para que nada salte al tocar el primer producto. */}
      {lineas.length === 0 && (
        <aside className="hidden self-start rounded-3xl border-2 border-dashed border-slate-300 p-8 text-center text-slate-500 lg:sticky lg:top-20 lg:block">Toca o dicta lo que vendes</aside>
      )}

      {/* En el teléfono, la venta queda siempre a un toque. */}
      {lineas.length > 0 && !ventaALaVista && (
        <button type="button" onClick={() => ventaRef.current?.scrollIntoView({ behavior: "smooth", block: "end" })}
          className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-[calc(48rem-1.5rem)] items-center justify-between rounded-2xl bg-[#13293d] px-5 py-3.5 text-white shadow-xl lg:hidden">
          <span className="font-bold">{unidades} {unidades === 1 ? "producto" : "productos"}</span>
          <span className="l-num text-xl">Cobrar {fmtCLP(total)}</span>
        </button>
      )}
      {aviso && <Guardada key={vendido} texto={aviso} />}
    </div>
  );
}

/** Confirma la venta recién cobrada y se va sola: no tapa ni mueve nada. */
function Guardada({ texto }: { texto: string }) {
  const [ver, setVer] = useState(true);
  useEffect(() => { const t = setTimeout(() => setVer(false), 6000); return () => clearTimeout(t); }, []);
  return <div role="status" className="pointer-events-none fixed inset-x-3 bottom-3 z-30 mx-auto max-w-[calc(48rem-1.5rem)]">{ver && <p className="rounded-2xl bg-[#125c30] px-5 py-3.5 text-center text-lg font-bold text-white shadow-xl">{texto}</p>}</div>;
}

/** Una promo, con el mismo afiche de la página. */
function Afiche({ p, van, tocar, menos }: { p: Prod; van?: number; tocar: () => void; menos: () => void }) {
  const afiche = afichePromo(p.nombre), precio = precioAuto(p, 1);
  return (
    <div className="relative grid">
    <button type="button" onClick={tocar} aria-pressed={Boolean(van)} aria-label={`${p.nombre}, ${fmtCLP(precio)}`} className="l-promo">
      {afiche
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={afiche.src} alt="" className="block aspect-[4/5] w-full object-cover" />
        : <span className="grid aspect-[4/5] w-full place-items-center bg-[#f28a1e] p-3 text-center font-display text-xl font-extrabold text-white">{p.nombre}</span>}
      {/* El afiche ya trae el precio: abajo va solo si cambió, o si falta stock. */}
      {(afiche?.precio !== precio || p.stock <= 0) && (
        <span className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-[#13293d] px-3 py-2 text-white">
          <b className="l-num text-lg">{fmtCLP(precio)}</b>
          {p.stock <= 0 && <span className="text-sm font-bold text-[#ffc27a]">No alcanza</span>}
        </span>
      )}
      {van && <span className="l-van">{van}</span>}
    </button>
    {van && <Menos nombre={p.nombre} quitar={menos} />}
    </div>
  );
}

/** Un producto, con su foto y su precio. */
function Ficha({ p, van, tocar, menos }: { p: Prod; van?: number; tocar: () => void; menos: () => void }) {
  const foto = fotoProducto(p.nombre, p.fotoUrl), precio = precioAuto(p, 1);
  return (
    <div className="relative grid">
    <button type="button" onClick={tocar} aria-pressed={Boolean(van)} className="l-tile">
      <span className="grid h-24 w-full place-items-center overflow-hidden" style={{ background: foto?.fondo ?? "#d6ecfb" }}>
        {foto
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={foto.src} alt="" loading="lazy" className={foto.recorte ? "h-[88px] w-auto object-contain" : "h-full w-full object-cover"} />
          : <span className="l-num text-4xl text-[#0f5e9c]">{p.nombre.slice(0, 1)}</span>}
      </span>
      <span className="flex flex-1 flex-col justify-between gap-1 px-3 py-2.5">
        <span className="text-[15px] font-bold leading-tight">{p.nombre}</span>
        <span className="flex items-baseline justify-between gap-1">
          <b className="l-num text-lg text-[#0f5e9c] dark:text-[#8ccbf5]">{precio > 0 ? fmtCLP(precio) : "Sin precio"}</b>
          {p.stock <= 0 && <span className="text-xs font-bold text-[#8a4a00] dark:text-[#ffc27a]">No queda</span>}
        </span>
      </span>
      {van && <span className="l-van">{van}</span>}
    </button>
    {van && <Menos nombre={p.nombre} quitar={menos} />}
    </div>
  );
}

/** Tocado por error: sale de la venta ahí mismo, sin bajar a la lista. */
function Menos({ nombre, quitar }: { nombre: string; quitar: () => void }) {
  return <button type="button" aria-label={`Quitar uno de ${nombre}`} onClick={quitar} className="l-menos">−</button>;
}
function Equis() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>;
}
