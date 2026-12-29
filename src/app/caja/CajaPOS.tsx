"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { TIPOS_DOCUMENTO, tipoDocumentoLabel } from "@/lib/dominio/ventas";
import DatosFactura from "@/app/_shared/facturas/DatosFactura";
import { afichePromo, fotoProducto } from "@/lib/dominio/fotos-producto";
import { cantidadesDe, imagenCantidad, juntos, unidadesDelNombre } from "@/lib/dominio/cantidades-caja";
import { SECCIONES } from "@/lib/dominio/secciones-local";
import { buscarProductos, type Dictado } from "@/lib/dominio/voz-local";
import DictarVenta from "./DictarVenta";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { FALLOS_VENTA, anotarEnCurso, leerEnCurso, nuevaClave, textoFallo } from "@/lib/dominio/venta-en-curso";
import { venderCaja } from "./actions";

type Escalon = { desde: number; precio: number; label: string };
type Prod = { id: string; nombre: string; formato: string | null; promo: boolean; seccion: string; escalera: Escalon[]; stock: number; fotoUrl?: string | null; trae?: string };
/** En el carrito solo guardamos cantidad y (opcional) un precio forzado a mano. */
type Item = { cantidad: number; precioManual?: number };
type Cliente = { id: string; nombreNegocio: string; comuna: string; rut: string | null };

/** Escalón que aplica según la cantidad (el de mayor "desde" alcanzado). */
function escalonActivo(esc: Escalon[], cantidad: number): Escalon | null {
  let activo: Escalon | null = null;
  for (const e of esc) if (cantidad >= e.desde) activo = e; // escalera ordenada asc
  return activo ?? esc[0] ?? null;
}
const precioAuto = (p: Prod, cantidad: number) => escalonActivo(p.escalera, cantidad)?.precio ?? 0;
/** Las cantidades del producto en orden, para llegar de un toque (1, 10, 25, 50… 1.000). */
const saltos = (p: Prod) => cantidadesDe(p.escalera);
/** La foto que identifica al producto: la que subieron o, si no, varios juntos (el surtido, de colores). */
const fotoGrupo = (p: Prod) => { const varios = p.fotoUrl ? null : imagenCantidad(p.nombre, 10); return varios ? { ...varios, recorte: true } : fotoProducto(p.nombre, p.fotoUrl); };
const firmaDe = (cart: Record<string, Item>, descuento: string) => JSON.stringify([cart, descuento]);
const miles = (n: number) => n.toLocaleString("es-CL");
/** Cuántos van de cada uno para el precio: 50 surtidos y 10 tradicionales son 60 Tú y Yo. */
const paraElPrecio = (p: Prod, cart: Record<string, Item>, porId: Map<string, Prod>) =>
  juntos(p, Object.entries(cart).flatMap(([id, i]): [Prod, number][] => { const x = porId.get(id); return x ? [[x, i.cantidad]] : []; }));
/**
 * El precio puesto a mano vale mientras no cambie el tramo. Si llevan más y por esa cantidad sale
 * más barato, manda la lista: así 2 a 400 que pasan a 100 no se quedan cobrando 400 cada uno.
 */
const soltarManuales = (antes: Record<string, Item>, ahora: Record<string, Item>, porId: Map<string, Prod>) =>
  Object.fromEntries(Object.entries(ahora).map(([id, i]) => {
    const p = porId.get(id);
    if (!p || i.precioManual == null || !antes[id]) return [id, i];
    const de = escalonActivo(p.escalera, paraElPrecio(p, antes, porId)), a = escalonActivo(p.escalera, paraElPrecio(p, ahora, porId));
    return [id, a && de !== a && a.precio < i.precioManual ? { cantidad: i.cantidad } : i];
  }));

const NINGUNA: string[] = [], SIN_DESCUENTOS: { id: string; motivo: string; monto: number }[] = [];

export default function CajaPOS({ productos, clientes = [], errorFactura = false, seccionInicial = "", vendido = "", aviso = "", guardadas = NINGUNA, descuentos = SIN_DESCUENTOS }: {
  productos: Prod[]; clientes?: Cliente[]; errorFactura?: boolean; seccionInicial?: string;
  /** La venta recién guardada y lo que se dice de ella. */ vendido?: string; aviso?: string;
  /** Las últimas ventas guardadas: si la que quedó anotada en el teléfono es una de ellas, no vuelve. */ guardadas?: string[];
  /** Los del local, para aplicarlos de un toque. */ descuentos?: { id: string; motivo: string; monto: number }[];
}) {
  const [query, setQuery] = useState("");
  const [dictado, setDictado] = useState<Dictado | null>(null); // lo último que se dictó: se ven solo esos productos
  const [cart, setCart] = useState<Record<string, Item>>({});
  const buscarRef = useRef<HTMLInputElement>(null);
  const [yaEligio, setYaEligio] = useState(false); // de lo que buscó ya tocó algo: lo próximo que escriba es otro producto
  const [descuento, setDescuento] = useState(""), [motivoDesc, setMotivoDesc] = useState("");
  // Cliente y documento tributario de la venta.
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [qCliente, setQCliente] = useState("");
  const [nuevoCliente, setNuevoCliente] = useState(false);
  const [tipoDoc, setTipoDoc] = useState("boleta");
  const claveRef = useRef(""), fueACobrar = useRef(0), guardando = useRef(false); // cuándo se tocó Cobrar: un doble toque ahí no paga
  const [seccion, setSeccion] = useState(seccionInicial); // vacía = se ven solo las secciones, sin productos
  const [producto, setProducto] = useState(""); // en una sección, de cuál se ven las cantidades
  const [editando, setEditando] = useState(""); // producto cuyo precio se está cambiando
  const [abrirExtras, setAbrirExtras] = useState(false);
  const [sello, setSello] = useState({ firma: "", clave: "" }); // la clave de esta venta: si llega dos veces al servidor, se anota una
  const [fallo, setFallo] = useState(""); // por qué no se guardó
  const [volvio, setVolvio] = useState(false); // quedó sin guardar y se recuperó
  const [leida, setLeida] = useState(false);
  const ventaRef = useRef<HTMLElement>(null);
  const pagoRef = useRef<HTMLDivElement>(null);
  const [pagoALaVista, setPagoALaVista] = useState(false), [cobrando, setCobrando] = useState(0);
  const hayVenta = Object.keys(cart).length > 0;
  // Tras cobrar se vuelve a esta misma pantalla: la venta anterior se limpia y queda lista para otra.
  const [ultima, setUltima] = useState(vendido);
  if (vendido && vendido !== ultima) {
    setUltima(vendido); setCart({}); setDescuento(""); setMotivoDesc(""); setCliente(null); setQCliente(""); setNuevoCliente(false);
    setTipoDoc("boleta"); setSeccion(""); setProducto(""); setQuery(""); setYaEligio(false); setDictado(null); setEditando(""); setAbrirExtras(false);
    setSello({ firma: "", clave: "" }); setFallo(""); setVolvio(false);
  }
  useEffect(() => { if (ultima) window.scrollTo({ top: 0 }); }, [ultima]);
  const abrirSeccion = (id: string) => { setSeccion((s) => (s === id ? "" : id)); window.scrollTo({ top: 0 }); };
  useEffect(() => {
    const el = pagoRef.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => setPagoALaVista(e.isIntersecting), { rootMargin: "0px 0px -140px 0px" });
    o.observe(el);
    return () => { o.disconnect(); setPagoALaVista(false); };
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
      return soltarManuales(c, { ...c, [id]: { ...prev, cantidad } }, porId);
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
      return soltarManuales(c, { ...c, [id]: { ...prev, cantidad: Math.floor(val) } }, porId);
    });
  const setPrecioManual = (id: string, val: number) =>
    setCart((c) => (c[id] ? { ...c, [id]: { ...c[id], precioManual: Math.max(0, val) } } : c));
  /** Vuelve al precio de la lista. */
  const quitarManual = (id: string) => setCart((c) => (c[id] ? { ...c, [id]: { cantidad: c[id].cantidad } } : c));
  const vaciar = () => { setCart({}); setDescuento(""); setMotivoDesc(""); setVolvio(false); setFallo(""); };
  // Lo marcado queda anotado en el teléfono hasta que se guarda: si se sale, se corta internet o se
  // apaga la pantalla, vuelve solo. La venta recién guardada no vuelve.
  useEffect(() => {
    if (leida) return;
    const t = setTimeout(() => {
      const v = leerEnCurso<Record<string, Item>>();
      const sigue = v && !guardadas.includes(v.clave) ? Object.fromEntries(Object.entries(v.cart).filter(([id, i]) => porId.has(id) && i.cantidad > 0)) : {};
      if (v && Object.keys(sigue).length > 0) { setCart((c) => (Object.keys(c).length ? c : sigue)); setDescuento((d) => d || v.descuento || ""); setSello({ firma: firmaDe(sigue, v.descuento || ""), clave: v.clave }); setVolvio(true); }
      setLeida(true);
    }, 0);
    return () => clearTimeout(t);
  }, [leida, porId, guardadas]);
  useEffect(() => { if (leida) anotarEnCurso({ cart, descuento, clave: sello.clave }); }, [leida, cart, descuento, sello]);
  /** Guarda la venta. Si no se pudo, lo dice ahí mismo y lo marcado sigue. */
  const vender = async (fd: FormData) => {
    fd.set("clave", claveRef.current);
    setFallo("");
    try {
      const f = await venderCaja(fd);
      if (f) setFallo(textoFallo(f));
    } catch (e) {
      unstable_rethrow(e); // guardada: el aviso verde lo muestra la página
      setFallo(FALLOS_VENTA.conexion);
    } finally {
      guardando.current = false;
    }
  };

  const resultados = query.trim() ? buscarProductos(query, productos).slice(0, 12) : [];
  const buscando = Boolean(query.trim() || dictado);
  const [elegidos, setElegidos] = useState<string[]>([]); // lo que se tocó desde el último dictado: ahí ya no se pregunta cuál
  // Lo que se entendió sin dudas entra solo; lo demás espera que lo toquen.
  // Lo que quedó sin elegir de antes ("¿cuál?") sigue ahí aunque se dicte o se busque otra cosa.
  const sinElegir = () => (dictado?.grupos ?? []).filter((g) => !g.id && !g.opciones.some((o) => elegidos.includes(o.id)));
  const soloSinElegir = (): Dictado | null => { const grupos = sinElegir(); return grupos.length ? { grupos, lineas: [], dudas: [], faltan: [] } : null; };
  /** Lo elegido ya está en la venta: se limpia la búsqueda y se sigue con el próximo. */
  const buscarOtro = () => { setQuery(""); setYaEligio(false); setDictado(soloSinElegir()); setElegidos([]); setEditando(""); setSeccion(""); window.scrollTo({ top: 0 }); buscarRef.current?.focus({ preventScroll: true }); };
  const alBuscar = () => { if (yaEligio) { setQuery(""); setYaEligio(false); } };
  const escribir = (t: string) => { setQuery(yaEligio && t.startsWith(query) ? t.slice(query.length) : t); setYaEligio(false); if (dictado) { setDictado(soloSinElegir()); setElegidos([]); } };
  const entender = (d: Dictado) => {
    d.lineas.forEach((l) => add(l.id, l.n));
    setDictado({ ...d, grupos: [...d.grupos, ...sinElegir()] });
    setElegidos([]);
    window.scrollTo({ top: 0 });
  };
  // Primero lo que ya entró, después lo que falta elegir, y al final los demás que también calzan. Cada producto una vez.
  const vistos = new Set<string>();
  const sinRepetir = <T extends { id: string }>(xs: T[]) => xs.filter((x) => !vistos.has(x.id) && vistos.add(x.id));
  const grupos = dictado?.grupos ?? [];
  const bloques = [
    ...(query.trim() ? [{ texto: query.trim(), titulo: "", n: 1, opciones: sinRepetir(resultados) }] : []),
    ...(dictado
    ? [
        ...grupos.filter((g) => g.id).map((g) => ({ texto: g.texto, titulo: "", n: g.n, opciones: sinRepetir(g.opciones.slice(0, 1)) })),
        ...grupos.filter((g) => !g.id).map((g) => ({ texto: g.texto, titulo: `${Math.abs(g.n) === 1 ? "" : `${Math.abs(g.n)} `}${g.texto}: ¿cuál?`, n: g.n, opciones: sinRepetir(g.opciones) })),
        ...grupos.filter((g) => g.id).map((g) => ({ texto: `Más ${g.texto}`, titulo: "", n: 1, opciones: sinRepetir(g.opciones.slice(1)) })),
      ]
    : []),
  ].filter((g) => g.opciones.length > 0);
  // Una sección por tipo de producto. Dentro vienen siempre en el mismo orden.
  const secciones = useMemo(() => SECCIONES.map((x) => ({ ...x, productos: productos.filter((p) => p.seccion === x.id && precioAuto(p, 1) > 0) })).filter((x) => x.productos.length > 0), [productos]);
  const abierta = secciones.find((x) => x.id === seccion);
  // Lo que se vende por cantidad muestra sus cantidades; lo demás, como siempre, de a uno.
  const porCantidad = (abierta?.productos ?? []).filter((p) => !p.promo && saltos(p).length > 1);
  const deAUno = (abierta?.productos ?? []).filter((p) => !porCantidad.includes(p));
  // Un recuadro por producto: al tocarlo se abren sus cantidades justo debajo, y al tocarlo de nuevo se cierran.
  const abierto = porCantidad.findIndex((p) => p.id === producto), elegido = porCantidad[abierto];
  const finFila = Math.min(porCantidad.length - 1, Math.floor(abierto / 3) * 3 + 2);

  // Líneas: precio unitario automático por cantidad (o el forzado a mano).
  const lineas = Object.entries(cart).filter(([id]) => porId.has(id)).map(([id, it]) => {
    const p = porId.get(id)!;
    const auto = escalonActivo(p.escalera, paraElPrecio(p, cart, porId));
    const precioUnit = it.precioManual ?? auto?.precio ?? 0;
    return {
      productoId: id,
      nombre: p.nombre,
      cantidad: it.cantidad,
      precioUnit,
      manual: it.precioManual != null,
      tramoLabel: auto?.label ?? "",
      lista: auto?.precio ?? 0,
      saltos: saltos(p),
    };
  });
  const conFactura = tipoDoc === "factura"; // el cliente sale del RUT, en su propio bloque
  /** Antes de guardarla lleva su clave: si llega dos veces al servidor, se anota una. */
  const sellar = () => {
    const firma = firmaDe(cart, descuento); // si cambió lo que llevan o el descuento, es otra venta
    const clave = sello.clave && sello.firma === firma ? sello.clave : nuevaClave();
    claveRef.current = clave;
    guardando.current = true;
    setCobrando((n) => n + 1);
    setSello({ firma, clave });
  };
  const irACobrar = () => { fueACobrar.current = Date.now(); setCobrando((n) => n + 1); ventaRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); };
  const itemsVenta = lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad, precioUnit: l.precioUnit }));

  const subtotal = lineas.reduce((s, l) => s + l.precioUnit * l.cantidad, 0);
  const desc = Math.max(0, Math.min(Number(descuento) || 0, subtotal));
  const total = subtotal - desc;
  // Lo elegido se ve aunque la sección esté cerrada.
  const resumenExtras = [tipoDoc === "sin_documento" ? tipoDocumentoLabel[tipoDoc] : "", conFactura ? "" : cliente?.nombreNegocio ?? "", desc > 0 ? `Descuento ${fmtCLP(desc)}` : ""].filter(Boolean).join(", ") || (conFactura ? "Descuento" : "Cliente o descuento");


  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-5">
        {errorFactura && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm font-bold text-red-800">No se vendió: a la factura le faltaba el RUT o a dónde mandarla.</p>}
        {volvio && lineas.length > 0 && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-[#ffe2bd] px-4 py-3 font-bold text-[#5a3000]">
            <span>Esta venta de {fmtCLP(total)} quedó sin guardar.</span>
            <button type="button" onClick={irACobrar} className="shrink-0 font-extrabold underline">Cobrarla</button>
            <button type="button" onClick={vaciar} className="shrink-0 font-extrabold underline">Borrarla</button>
          </div>
        )}
        <DictarVenta productos={productos} alPartir={() => { setQuery(""); setYaEligio(false); }} alEntender={entender} van={hayVenta} cobrando={cobrando}>
          <input ref={buscarRef} value={query} onFocus={alBuscar} onClick={alBuscar} onChange={(e) => escribir(e.target.value)} placeholder={hayVenta ? "Buscar otro" : "Buscar"} aria-label="Buscar producto" className="l-in min-w-0 flex-1" />
        </DictarVenta>

        {/* Se parte por las secciones, sin fotos. Al abrir una pasan a una fila y abajo van solo sus productos. */}
        {!buscando && (
          <div role="group" aria-label="Secciones" className={abierta ? "l-secciones sticky top-[60px] z-[5] -mx-4 flex gap-2 overflow-x-auto px-4 py-2 lg:mx-0 lg:px-1" : "grid grid-cols-2 gap-3 sm:grid-cols-3"}>
            {secciones.map((x) => (
              <button key={x.id} type="button" aria-pressed={abierta?.id === x.id} onClick={() => abrirSeccion(x.id)} className={abierta ? "l-sec" : `l-puerta l-puerta-${x.id}`}>{x.nombre}</button>
            ))}
            {!abierta && <Link href="/caja/inventario" className="l-puerta l-puerta-mas">Productos y fotos</Link>}
          </div>
        )}

        {buscando ? (
          <div role="group" aria-label="Encontrados" className="space-y-3">
            {bloques.map((g, i) => (
              <section key={`${g.texto}${i}`} aria-label={g.texto} className="space-y-3">
                {g.titulo && !g.opciones.some((o) => elegidos.includes(o.id)) && <h2 className="text-lg first-letter:uppercase">{g.titulo}</h2>}
                {g.opciones.map((o) => porId.get(o.id)).filter((p) => p != null).map((p) => (
                  <Encontrado key={p.id} p={p} linea={lineas.find((l) => l.productoId === p.id)} tocar={() => { setElegidos((xs) => [...xs, p.id]); setYaEligio(Boolean(query.trim())); add(p.id, cart[p.id] && g.n > 0 ? 1 : g.n); if (g.n > 0 && precioAuto(p, 1) <= 0) setEditando(`arriba ${p.id}`); }}
                    mover={(n) => add(p.id, n)} cantidad={(n) => setCantidad(p.id, n)} quitar={() => setCantidad(p.id, 0)}
                    editando={editando === `arriba ${p.id}`} editar={(si) => setEditando(si ? `arriba ${p.id}` : "")} precio={(n) => setPrecioManual(p.id, n)} aLista={() => quitarManual(p.id)} />
                ))}
              </section>
            ))}
            {[...(query.trim() && resultados.length === 0 ? [query.trim()] : []), ...(dictado?.faltan ?? [])].map((t, i) => (
              <p key={`${t}${i}`} className="flex items-center justify-between gap-3">
                <span>No está <b>{t}</b></span>
                <Link href={`/caja/nuevo-producto?nombre=${encodeURIComponent(t)}`} className="shrink-0 font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Agregarlo</Link>
              </p>
            ))}
            {dictado && !query.trim() && dictado.grupos.length + dictado.faltan.length === 0 && <p>No entendí. Prueba de nuevo.</p>}
            <button type="button" onClick={() => { setDictado(null); setQuery(""); setYaEligio(false); setEditando(""); }} className="block w-full py-2 text-center font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Ver las secciones</button>
          </div>
        ) : abierta && (
          <section aria-label={abierta.nombre} className="space-y-4">
            <h2 className="sr-only">{abierta.nombre}</h2>
            {porCantidad.length > 0 && (
              <div role="group" aria-label="Productos" className="grid grid-cols-3 gap-2">
                {porCantidad.map((p, i) => (
                  <Fragment key={p.id}>
                    <Elegir p={p} van={cart[p.id]?.cantidad} activo={p.id === elegido?.id} tocar={() => setProducto((x) => (x === p.id ? "" : p.id))} />
                    {elegido && i === finFila && (
                      <div className="col-span-3 rounded-[20px] border-2 border-[#1479c4] p-3">
                        <Cantidades key={elegido.id} p={elegido} linea={lineas.find((l) => l.productoId === elegido.id)} sumar={(n) => add(elegido.id, n)} poner={(n) => (cart[elegido.id] ? setCantidad(elegido.id, n) : add(elegido.id, n))} />
                      </div>
                    )}
                  </Fragment>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {deAUno.map((p) => p.promo
              ? <Afiche key={p.id} p={p} van={cart[p.id]?.cantidad} tocar={() => add(p.id)} menos={() => add(p.id, -1)} />
              : <Ficha key={p.id} p={p} van={cart[p.id]?.cantidad} tocar={() => add(p.id)} menos={() => add(p.id, -1)} />)}
            <Link href={abierta.id === "promos" ? "/caja/promos?nueva=1" : `/caja/nuevo-producto?seccion=${abierta.id}`} className="grid min-h-[150px] place-items-center rounded-[18px] border-2 border-dashed border-slate-300 p-3 text-center font-extrabold text-[#0f5f9c] dark:text-[#8ccbf5]">+ Agregar</Link>
            </div>
          </section>
        )}
        {!buscando && abierta && <Link href={abierta.id === "promos" ? "/caja/promos" : `/caja/inventario?seccion=${abierta.id}`} className="block py-2 text-center font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">{abierta.id === "promos" ? "Ver todas las promos" : "Quitar productos o poner fotos"}</Link>}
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
                  <Numero etiqueta={`Cantidad de ${l.nombre}`} valor={l.cantidad} alCambiar={(n) => setCantidad(l.productoId, n)} className="l-in !w-20 !px-1 text-center" />
                  <button type="button" aria-label={`Uno más de ${l.nombre}`} onClick={() => add(l.productoId, 1)} className="l-op w-12 px-0 text-xl">+</button>
                  {editando === l.productoId ? (
                    <Numero etiqueta={`Precio de ${l.nombre}`} valor={l.precioUnit} minimo={0} autoFocus alCambiar={(n) => setPrecioManual(l.productoId, n)} alSalir={() => setEditando("")} className="l-in ml-auto !w-28 !px-2 text-right" />
                  ) : (
                    <button type="button" onClick={() => setEditando(l.productoId)} className="ml-auto whitespace-nowrap py-2 text-right text-[15px] font-bold text-slate-500 underline decoration-dotted underline-offset-4" title={l.manual ? "Precio puesto a mano" : l.tramoLabel}>a {fmtCLP(l.precioUnit)}</button>
                  )}
                </div>
                {l.manual && l.lista > 0 && l.precioUnit !== l.lista && <button type="button" onClick={() => quitarManual(l.productoId)} className="block py-1 text-[15px] font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver a {fmtCLP(l.lista)}</button>}
                {l.saltos.length > 0 && (
                  <>
                    <Saltos nombre={l.nombre} hay={l.saltos} va={l.cantidad} poner={(n) => setCantidad(l.productoId, n)} />
                    <div className="mt-2 flex justify-end"><CuantosMas nombre={l.nombre} cantidad={l.cantidad} poner={(n) => setCantidad(l.productoId, n)} /></div>
                  </>
                )}
              </li>
            ))}
          </ul>

          {/* Se guarda al tocar cómo paga. Enter o "Ir" en un campo nunca vende: el primer botón está apagado. */}
          <form action={vender} className="mt-4 space-y-3"
            onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); e.target.blur(); } }}
            onSubmit={(e) => { if ((e.nativeEvent as SubmitEvent).submitter?.getAttribute("name") !== "medio" || guardando.current || Date.now() - fueACobrar.current < 700) e.preventDefault(); else sellar(); }}>
            <button type="submit" disabled hidden aria-hidden tabIndex={-1} />
            <input type="hidden" name="items" value={JSON.stringify(itemsVenta)} />
            <input type="hidden" name="descuento" value={String(desc)} />
            <input type="hidden" name="negocioId" value={conFactura ? "" : cliente?.id ?? ""} />
            <input type="hidden" name="motivoDescuento" value={motivoDesc} />

            <label className="l-op flex cursor-pointer items-center justify-between gap-3 text-lg !font-extrabold">Pide factura
              <input type="checkbox" checked={conFactura} onChange={(e) => setTipoDoc(e.target.checked ? "factura" : "boleta")} className="h-6 w-6 shrink-0 accent-[#1479c4]" />
            </label>
            {conFactura && <><input type="hidden" name="tipoDocumento" value="factura" /><DatosFactura clientes={clientes} clienteId={cliente?.id} /></>}

            {/* Lo que no se usa en cada venta queda guardado aquí. */}
            <details className="l-mas" open={abrirExtras} onToggle={(e) => setAbrirExtras(e.currentTarget.open)}>
              <summary>{resumenExtras}</summary>
              <div className="mt-2 space-y-2">
                {!conFactura && <select name="tipoDocumento" aria-label="Documento" value={tipoDoc} onChange={(e) => setTipoDoc(e.target.value)} className="l-in">
                  {TIPOS_DOCUMENTO.filter((t) => t !== "factura").map((t) => <option key={t} value={t}>{tipoDocumentoLabel[t]}</option>)}
                </select>}

                {conFactura ? null : cliente ? (
                  <div className="flex items-center justify-between gap-2 py-1">
                    <span className="min-w-0 truncate font-bold">{cliente.nombreNegocio}{cliente.rut ? <span className="ml-1.5 font-normal text-slate-500">{cliente.rut}</span> : null}</span>
                    <button type="button" onClick={() => setCliente(null)} className="shrink-0 py-2 font-bold text-slate-500 underline">Quitar</button>
                  </div>
                ) : nuevoCliente ? (
                  <div className="space-y-2">
                    <input name="nuevoNombre" required onInvalid={() => setAbrirExtras(true)} placeholder="Nombre del cliente o negocio" defaultValue={qCliente.trim()} className="l-in" />
                    <input name="nuevoWhatsapp" inputMode="tel" placeholder="WhatsApp" className="l-in" />
                    <button type="button" onClick={() => setNuevoCliente(false)} className="py-1 font-bold text-slate-500 underline">Cancelar</button>
                  </div>
                ) : (
                  <>
                    <input value={qCliente} onChange={(e) => setQCliente(e.target.value)} aria-label="Cliente" placeholder="Cliente" className="l-in" />
                    {clientesFiltrados.map((c) => (
                      <button key={c.id} type="button" onClick={() => { setCliente(c); setQCliente(""); }} className="l-op flex w-full items-center justify-between gap-2 text-left">
                        <span className="truncate">{c.nombreNegocio}</span>
                        <span className="shrink-0 text-sm font-normal text-slate-500">{c.rut ?? c.comuna}</span>
                      </button>
                    ))}
                    {qCliente.trim().length >= 2 && (
                      <button type="button" onClick={() => setNuevoCliente(true)} className="l-g">Crear cliente{qCliente.trim() ? ` «${qCliente.trim()}»` : ""}</button>
                    )}
                  </>
                )}

                {descuentos.length > 0 && (
                  <div role="group" aria-label="Descuentos del local" className="flex flex-wrap gap-2">
                    {descuentos.map((d) => { const va = motivoDesc === d.motivo && desc > 0; return <button key={d.id} type="button" aria-pressed={va} onClick={() => { setDescuento(va ? "" : String(d.monto)); setMotivoDesc(va ? "" : d.motivo); }} className="l-op text-[15px]">{d.motivo}, −{fmtCLP(d.monto)}</button>; })}
                  </div>
                )}
                <label className="flex items-center justify-between gap-3 font-bold">Descuento
                  <input type="number" min="0" step="1" inputMode="numeric" value={descuento} onChange={(e) => setDescuento(e.target.value)} placeholder="0" className="l-in !w-32 text-right" />
                </label>
                {desc > 0 && <label className="flex items-center justify-between gap-3 font-bold">Motivo
                  <input value={motivoDesc} onChange={(e) => setMotivoDesc(e.target.value)} maxLength={60} autoComplete="off" placeholder="Por qué" className="l-in !w-48" />
                </label>}
              </div>
            </details>

            {/* Primero el total y después cómo paga: con ese toque queda guardada. */}
            <div ref={pagoRef} className="space-y-3">
            <p className="flex items-baseline justify-between border-t-2 border-[#13293d] pt-3 dark:border-slate-500"><span className="text-xl font-bold">Total</span><b className="l-num text-4xl">{fmtCLP(total)}</b></p>
            {fallo && <p role="alert" className="rounded-2xl bg-red-100 px-4 py-3 text-lg font-bold text-red-800">{fallo}</p>}
            <ComoPaga />
            </div>
          </form>
        </section>
      )}
      {/* En el computador, la columna de la venta se guarda para que nada salte al tocar el primer producto. */}
      {lineas.length === 0 && (
        <aside className="hidden self-start rounded-3xl border-2 border-dashed border-slate-300 p-8 text-center text-slate-500 lg:sticky lg:top-20 lg:block">Toca o dicta lo que vendes</aside>
      )}

      {/* En el teléfono, la venta queda siempre a un toque. */}
      {lineas.length > 0 && !pagoALaVista && (
        <div className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-[calc(48rem-1.5rem)] rounded-2xl bg-[#13293d] p-2 text-white shadow-xl lg:hidden">
          {/* Lo que ya va, con lo último primero: se ve crecer mientras se busca o se dicta. */}
          <p role="status" aria-label="Van en la venta" className="truncate px-3 pb-2 pt-1 text-[15px] font-bold">{[...lineas].reverse().map((l) => `${miles(l.cantidad)} ${l.nombre}`).join(", ")}</p>
          <div className="flex gap-2">
            {buscando && <button type="button" onClick={buscarOtro} className="min-h-[52px] flex-1 rounded-xl border-2 border-white/40 px-2 font-extrabold">+ Otro producto</button>}
            <button type="button" onClick={irACobrar} className="flex min-h-[52px] flex-[1.3] items-center justify-center gap-2 rounded-xl bg-[#f7a348] px-3 text-[#13293d]"><span className="font-extrabold">Cobrar</span><span className="l-num text-xl">{fmtCLP(total)}</span></button>
          </div>
        </div>
      )}
      {aviso && <Guardada key={vendido} texto={aviso} />}
    </div>
  );
}

/** Cómo paga: al tocar uno, la venta queda guardada. Mientras guarda se apagan todos. */
function ComoPaga() {
  const { pending, data } = useFormStatus();
  const va = pending ? data?.get("medio") : null;
  const boton = (m: string, texto: string, clase: string) => <button key={m} type="submit" name="medio" value={m} disabled={pending} className={clase}>{va === m ? "Guardando…" : texto}</button>;
  return (
    <div data-no-recargar={pending || undefined} className="space-y-3">
      <div>
        <h3 className="text-lg">¿Cómo paga?</h3>
        <p className="text-[15px] text-slate-500">Al tocarlo, la venta queda guardada.</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {([["efectivo", "Efectivo"], ["debito", "Débito"], ["transferencia", "Transferencia"]] as const).map(([m, t]) => boton(m, t, "l-b !min-h-[64px] !px-1 !text-[15px]"))}
      </div>
      <div className="flex gap-5">
        {([["tarjeta", "Crédito"], ["otro", "Otro medio"]] as const).map(([m, t]) => boton(m, t, "py-1 font-bold text-slate-500 underline underline-offset-4"))}
      </div>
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
  const afiche = afichePromo(p.nombre), precio = precioAuto(p, 1), foto = p.trae ? fotoProducto(p.trae) : null;
  return (
    <div className="relative grid">
    <button type="button" onClick={tocar} aria-pressed={Boolean(van)} aria-label={`${p.nombre}, ${fmtCLP(precio)}`} className="l-promo">
      {afiche
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={afiche.src} alt="" className="block aspect-[4/5] w-full object-cover" />
        : (
          <span className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 bg-[#f7a348] p-3 pb-12 text-center font-display text-lg font-extrabold leading-tight text-[#13293d]">
            {foto
              // eslint-disable-next-line @next/next/no-img-element
              && <img src={foto.src} alt="" className="h-20 w-auto max-w-full object-contain" />}
            {p.nombre}
          </span>
        )}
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

/** Un producto que se vende por cantidad, en chico: al tocarlo se ven sus cantidades. */
function Elegir({ p, van, activo, tocar }: { p: Prod; van?: number; activo: boolean; tocar: () => void }) {
  const foto = fotoGrupo(p), ref = useRef<HTMLButtonElement>(null);
  // Al abrirlo sube hasta arriba: así sus cantidades se ven completas y no quedan bajo la barra de Cobrar.
  useEffect(() => { if (activo) ref.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, [activo]);
  return (
    <button ref={ref} type="button" onClick={tocar} aria-pressed={activo} aria-expanded={activo} className="l-elegir scroll-mt-[124px]">
      <span className="grid h-12 w-full place-items-center overflow-hidden rounded-xl" style={{ background: foto?.fondo ?? "#d6ecfb" }}>
        {foto
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={foto.src} alt="" className={foto.recorte ? "h-11 w-auto object-contain" : "h-full w-full object-cover"} />
          : <span className="l-num text-2xl text-[#0f5e9c]">{p.nombre.slice(0, 1)}</span>}
      </span>
      <span className="flex min-h-[34px] items-center text-[14px] font-bold leading-tight">{p.nombre}</span>
      {van && <span className="l-van !right-1 !top-1 !h-6 !min-w-6 !px-1.5 text-[13px]">{miles(van)}</span>}
    </button>
  );
}

/**
 * Las cantidades de un producto en orden, cada una con su imagen y lo que cuesta. Se elige una y, al lado, se
 * escribe cuántos más llevan: todo sale al precio de la cantidad que alcanza (50 y 10 más son 60 a precio de 50).
 */
function Cantidades({ p, linea, sumar, poner }: { p: Prod; linea?: { cantidad: number; precioUnit: number }; sumar: (n: number) => void; poner: (n: number) => void }) {
  return (
    <section aria-label={`Cantidades de ${p.nombre}`}>
      <div className="mb-1 flex min-h-[66px] items-center justify-between gap-3">
        <h3 className="min-w-0 text-lg leading-tight">{p.nombre}<span className={`block text-sm font-bold ${p.stock > 0 ? "text-slate-500" : "text-[#8a4a00] dark:text-[#ffc27a]"}`}>{p.stock > 0 ? `Quedan ${miles(p.stock)}` : "No queda"}</span></h3>
        {linea && (
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" aria-label={`Menos ${p.nombre}`} onClick={() => sumar(-1)} className="l-op w-11 !px-0 text-xl">−</button>
            <Numero etiqueta={`Cuántos ${p.nombre}`} valor={linea.cantidad} alCambiar={poner} className="l-in !w-[70px] !px-1 text-center" />
            <button type="button" aria-label={`Más ${p.nombre}`} onClick={() => sumar(1)} className="l-op w-11 !px-0 text-xl">+</button>
            <button type="button" aria-label={`Sacar ${p.nombre}`} onClick={() => poner(0)} className="-mr-2 grid h-11 w-9 place-items-center rounded-full text-red-700 active:bg-red-50 dark:text-red-300"><Equis /></button>
          </div>
        )}
      </div>
      {/* Siempre ocupa lo mismo: al elegir, las cantidades no se corren bajo el dedo. */}
      <div className="mb-3 flex h-[50px] items-center justify-between gap-2">
        {linea ? (
          <>
            <p role="status" className="min-w-0 leading-tight"><b className="l-num block text-2xl leading-none text-[#0f5e9c] dark:text-[#8ccbf5]">{fmtCLP(linea.precioUnit * linea.cantidad)}</b><span className="text-[15px] font-bold text-slate-500">{miles(linea.cantidad)} a {fmtCLP(linea.precioUnit)}</span></p>
            <CuantosMas nombre={p.nombre} cantidad={linea.cantidad} poner={poner} />
          </>
        ) : <p className="text-[15px] text-slate-500">Toca cuántos lleva. Después puedes agregar más.</p>}
      </div>
      {/* Las cuatro primeras van en una fila (1, 10, 25 y 50): el 50 se ve sin bajar y no queda bajo la barra de Cobrar. */}
      <div className="grid grid-cols-12 gap-2">
        {saltos(p).map((n, i, todas) => {
          const chica = i < 4 && todas.length > 3;
          const dibujo = imagenCantidad(p.nombre, n), foto = dibujo ? { ...dibujo, recorte: true } : fotoProducto(p.nombre, p.fotoUrl), cada = precioAuto(p, n);
          return (
            <button key={n} type="button" onClick={() => (n === 1 ? sumar(1) : poner(n))} aria-pressed={linea?.cantidad === n} aria-label={`${miles(n)} ${p.nombre}, ${fmtCLP(cada * n)}`} className={`l-cant ${chica ? "col-span-3" : "col-span-4"}`}>
              <span className="grid h-[72px] w-full place-items-center overflow-hidden" style={{ background: foto?.fondo ?? "#d6ecfb" }}>
                {foto
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={foto.src} alt="" className={foto.recorte ? "h-[68px] w-full object-contain" : "h-full w-full object-cover"} />
                  : <span className="l-num text-3xl text-[#0f5e9c]">{p.nombre.slice(0, 1)}</span>}
              </span>
              <span className={`pb-2 pt-1.5 leading-tight ${chica ? "px-1.5" : "px-2"}`}>
                <b className="l-num block text-2xl leading-none">{miles(n)}</b>
                <b className={`l-num mt-1 block ${chica ? "text-[15px]" : "text-[17px]"} text-[#0f5e9c] dark:text-[#8ccbf5]`}>{fmtCLP(cada * n)}</b>
                {n > 1 && <span className="text-[13px] text-slate-500">a {fmtCLP(cada)}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Dejar justo esa cantidad, de un toque. */
function Saltos({ nombre, hay, va, poner }: { nombre: string; hay: number[]; va: number; poner: (n: number) => void }) {
  return (
    <div role="group" aria-label={`Dejar en, ${nombre}`} className="mt-2 grid grid-cols-5 gap-1.5">
      {hay.map((n) => <button key={n} type="button" aria-pressed={va === n} onClick={() => poner(n)} className="l-op !min-h-[42px] min-w-0 !px-0 text-[15px]">{miles(n)}</button>)}
    </div>
  );
}

/** "¿Cuántos más?": lo que se escribe se suma a lo que ya iba. Al cambiar la cantidad por otro lado queda vacío. */
function CuantosMas({ nombre, cantidad, poner }: { nombre: string; cantidad: number; poner: (n: number) => void }) {
  const [mas, setMas] = useState({ base: 0, texto: "" });
  const vale = mas.texto !== "" && cantidad === mas.base + Number(mas.texto);
  return (
    <label className="flex shrink-0 items-center gap-2 text-[15px] font-bold leading-tight">¿Cuántos más?
      <input type="text" inputMode="numeric" maxLength={5} autoComplete="off" aria-label={`Cuántos más de ${nombre}`} placeholder="+" value={vale ? mas.texto : ""}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
        onChange={(e) => { const texto = e.target.value.replace(/\D/g, ""), base = vale ? mas.base : cantidad; setMas({ base, texto }); poner(base + Number(texto)); }}
        className="l-in !w-[70px] !px-1 text-center" />
    </label>
  );
}

/** Un producto, con su foto y su precio. */
function Ficha({ p, van, tocar, menos }: { p: Prod; van?: number; tocar: () => void; menos: () => void }) {
  // Un producto que ya viene armado ("x 50") lleva la imagen de esas unidades.
  const armado = p.fotoUrl ? 0 : unidadesDelNombre(p.nombre), dibujo = armado > 1 ? imagenCantidad(p.nombre, armado) : null;
  const foto = dibujo ? { ...dibujo, recorte: true } : fotoProducto(p.nombre, p.fotoUrl), precio = precioAuto(p, van ?? 1);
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
          <b className="l-num text-lg text-[#0f5e9c] dark:text-[#8ccbf5]">{precio > 0 ? fmtCLP(van ? precio * van : precio) : "Sin precio"}</b>
          {p.stock <= 0 && <span className="text-xs font-bold text-[#8a4a00] dark:text-[#ffc27a]">No queda</span>}
        </span>
      </span>
      {van && <span className="l-van">{van}</span>}
    </button>
    {van && <Menos nombre={p.nombre} quitar={menos} />}
    </div>
  );
}

/** Un número que se puede borrar y volver a escribir: mientras está vacío no cambia nada, y al salir vuelve el que había. */
function Numero({ etiqueta, valor, minimo = 1, autoFocus, alCambiar, alSalir, className }: {
  etiqueta: string; valor: number; minimo?: number; autoFocus?: boolean; alCambiar: (n: number) => void; alSalir?: () => void; className: string;
}) {
  const [texto, setTexto] = useState<string | null>(null);
  return (
    <input type="number" min={minimo} step="1" inputMode="numeric" autoFocus={autoFocus} aria-label={etiqueta} value={texto ?? String(valor)} onFocus={(e) => e.target.select()}
      onChange={(e) => { setTexto(e.target.value); const n = Number(e.target.value); if (e.target.value !== "" && n >= minimo) alCambiar(n); }}
      onBlur={() => { setTexto(null); alSalir?.(); }} className={className} />
  );
}

/**
 * Un producto dictado o buscado: ancho, con su foto y su precio a la vista. Al tocarlo entra a la
 * venta y ahí mismo se cambia cuántos van, el precio, o se quita, sin bajar a la lista.
 */
function Encontrado({ p, linea, tocar, mover, cantidad, quitar, editando, editar, precio, aLista }: {
  p: Prod; linea?: { cantidad: number; precioUnit: number; manual: boolean; lista: number; saltos: number[] }; tocar: () => void; mover: (n: number) => void; cantidad: (n: number) => void; quitar: () => void;
  editando: boolean; editar: (si: boolean) => void; precio: (n: number) => void; aLista: () => void;
}) {
  const afiche = p.promo ? afichePromo(p.nombre) : null, dibujo = saltos(p).length > 1 && linea ? imagenCantidad(p.nombre, linea.cantidad) : null;
  const foto = afiche ? null : dibujo ? { ...dibujo, recorte: true } : saltos(p).length > 1 ? fotoGrupo(p) : fotoProducto(p.nombre, p.fotoUrl);
  const src = afiche?.src ?? foto?.src, unit = linea?.precioUnit ?? precioAuto(p, 1);
  return (
    <div className="l-hallado" data-va={linea ? "" : undefined}>
      <button type="button" onClick={tocar} aria-pressed={Boolean(linea)} className="flex w-full items-center gap-4 text-left">
        <span className={`grid w-24 shrink-0 place-items-center overflow-hidden rounded-2xl ${afiche ? "aspect-[4/5]" : "h-24"}`} style={{ background: foto?.fondo ?? "#d6ecfb" }}>
          {src
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={src} alt="" className={foto?.recorte ? "h-[88px] w-full object-contain p-0.5" : "h-full w-full object-cover"} />
            : <span className="l-num text-4xl text-[#0f5e9c]">{p.nombre.slice(0, 1)}</span>}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold leading-tight">{p.nombre}</span>
          <b className="l-num mt-1 block text-2xl text-[#0f5e9c] dark:text-[#8ccbf5]">{linea ? fmtCLP(unit * linea.cantidad) : unit > 0 ? fmtCLP(unit) : "Sin precio"}</b>
          <span className={`text-sm font-bold ${p.stock > 0 ? "text-slate-500" : "text-[#8a4a00] dark:text-[#ffc27a]"}`}>{p.stock > 0 ? `Quedan ${p.stock.toLocaleString("es-CL")}` : p.promo ? "No alcanza" : "No queda"}</span>
        </span>
      </button>
      {linea && (
        <>
          <div className="mt-3 flex items-center gap-2">
            <button type="button" aria-label={`Menos ${p.nombre}`} onClick={() => mover(-1)} className="l-op w-12 px-0 text-xl">−</button>
            <Numero etiqueta={`Cuántos ${p.nombre}`} valor={linea.cantidad} alCambiar={cantidad} className="l-in !w-20 !px-1 text-center" />
            <button type="button" aria-label={`Más ${p.nombre}`} onClick={() => mover(1)} className="l-op w-12 px-0 text-xl">+</button>
            {editando
              ? <Numero etiqueta={`Precio de cada ${p.nombre}`} valor={unit} minimo={0} autoFocus alCambiar={precio} alSalir={() => editar(false)} className="l-in ml-auto !w-24 !px-2 text-right" />
              : <button type="button" onClick={() => editar(true)} className="ml-auto whitespace-nowrap py-2 text-[15px] font-bold text-slate-500 underline decoration-dotted underline-offset-4">a {fmtCLP(unit)}</button>}
            <button type="button" aria-label={`Sacar ${p.nombre}`} onClick={quitar} className="-mr-1 grid h-11 w-9 shrink-0 place-items-center rounded-full text-red-700 active:bg-red-50 dark:text-red-300"><Equis /></button>
          </div>
          {linea.manual && linea.lista > 0 && linea.precioUnit !== linea.lista && <button type="button" onClick={aLista} className="block py-1 text-[15px] font-bold text-[#0f5f9c] underline dark:text-[#8ccbf5]">Volver a {fmtCLP(linea.lista)}</button>}
          {linea.saltos.length > 0 && (
            <>
              <Saltos nombre={p.nombre} hay={linea.saltos} va={linea.cantidad} poner={cantidad} />
              <div className="mt-2 flex justify-end"><CuantosMas nombre={p.nombre} cantidad={linea.cantidad} poner={cantidad} /></div>
            </>
          )}
        </>
      )}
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
