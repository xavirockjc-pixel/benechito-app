"use client";

import { useRef, useState, useTransition } from "react";
import {
  MEDIOS_COMPRA, TIPOS_DOC, UNIDADES_INSUMO, factorAlTotal, ivaDe, pareceInsumo, revisarCompra,
  type CompraNueva, type LineaCompra, type MedioCompra, type TipoDoc,
} from "@/lib/dominio/compras-local";
import type { LineaPropuesta, Opcion, OpcionInsumo } from "@/lib/dominio/compras-local-datos";
import { buscarSalidas, guardar, leerFoto } from "./actions";

const pesos = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const N = (n: number) => n.toLocaleString("es-CL");
const inp = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-800 outline-none focus:border-[#1479c4]";
const chico = "w-20 rounded-lg border border-slate-300 bg-white px-2 py-2 text-center text-base font-bold text-slate-900 outline-none focus:border-[#1479c4]";
const lbl = "block text-xs font-bold text-slate-600";
const tarjeta = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const azul = "w-full rounded-xl bg-[#1479c4] py-3 text-base font-extrabold text-white active:brightness-110 disabled:opacity-50";
const borde = "w-full rounded-xl border-2 border-[#1479c4] bg-white py-2.5 text-sm font-extrabold text-[#0f5f9c] active:bg-slate-50";
const enlace = "py-2 text-sm font-bold text-[#0f5f9c] underline";

type Linea = LineaPropuesta & { key: number; lista: boolean; precio: string; unidad: string; esNuevo: boolean; aMano: boolean };
type Cabeza = { proveedor: string; rut: string; tipo: TipoDoc; numero: string; fecha: string; total: string; iva: number };
type Salida = { id: string; concepto: string; fecha: string };

const hoyISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Santiago" });
const entero = (v: string) => Number(v.replace(/\D/g, "")) || 0;
const decimal = (v: string) => Number(v.replace(",", ".").replace(/[^\d.]/g, "")) || 0;

/** Achica la foto en el teléfono antes de mandarla: se lee igual y pesa poco. */
function achicar(file: File): Promise<string> {
  return new Promise((si, no) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let max = 2000, q = 0.8, out = "";
      for (let i = 0; i < 6; i++) {
        const e = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * e); c.height = Math.round(img.height * e);
        const x = c.getContext("2d");
        if (!x) return no(new Error("sin canvas"));
        x.drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL("image/jpeg", q);
        if (out.length < 1_800_000) break;
        max *= 0.85; q = Math.max(0.6, q - 0.05);
      }
      si(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error("no es una foto")); };
    img.src = url;
  });
}

const AVISO_LECTURA = {
  sin_lector: "La lectura automática todavía no está activada. La foto queda guardada con la compra: escribe tú los productos.",
  limite: "Se llegó al límite de lecturas por ahora. La foto queda guardada: escribe tú los productos, o prueba más tarde.",
  no_se_lee: "No se alcanzó a leer. Saca la foto derecha, con luz y con todo el papel a la vista, o escribe los productos.",
  fallo: "No se pudo leer ahora. Prueba otra vez, o escribe los productos.",
};

/** Foto → lo que se leyó → la persona revisa → recién ahí suma al stock. */
export default function Documento({ productos, insumos, proveedores, hayLector }: {
  productos: Opcion[]; insumos: OpcionInsumo[]; proveedores: string[]; hayLector: boolean;
}) {
  const camara = useRef<HTMLInputElement>(null), galeria = useRef<HTMLInputElement>(null), clave = useRef(1);
  const [cab, setCab] = useState<Cabeza | null>(null);
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [foto, setFoto] = useState("");
  const [leida, setLeida] = useState(false);
  const [aviso, setAviso] = useState("");
  const [listo, setListo] = useState("");
  const [medio, setMedio] = useState<MedioCompra | "">("");
  const [salidas, setSalidas] = useState<Salida[]>([]);
  const [gastoId, setGastoId] = useState("");
  const [igual, setIgual] = useState(false); // sin número: ya hay una igual ese día
  const [leyendo, setLeyendo] = useState(false);
  const [pendiente, empezar] = useTransition();

  const nueva = (l?: Partial<Linea>): Linea => ({
    key: clave.current++, texto: "", destino: "local", cajas: 1, porCaja: 1, total: 0, productoId: "", materiaId: "", nombre: "",
    conocida: false, lista: false, precio: "", unidad: "kg", esNuevo: false, aMano: true, ...l,
  });
  const limpiar = () => { setCab(null); setLineas([]); setFoto(""); setLeida(false); setAviso(""); setMedio(""); setSalidas([]); setGastoId(""); setIgual(false); };
  const aMano = (f = "") => {
    setFoto(f); setLeida(false); setListo("");
    setCab({ proveedor: "", rut: "", tipo: "boleta", numero: "", fecha: hoyISO(), total: "", iva: 0 });
    setLineas([nueva()]);
  };
  const verSalidas = (total: number) => { if (total > 0) buscarSalidas(total).then(setSalidas).catch(() => setSalidas([])); };

  async function conFoto(file: File | undefined) {
    if (!file) return;
    limpiar(); setListo(""); setLeyendo(true);
    try {
      const f = await achicar(file);
      const r = await leerFoto(f);
      if (!r.ok) {
        setAviso(AVISO_LECTURA[r.motivo]);
        if (r.motivo !== "no_se_lee") aMano(f);
      } else if (r.repetida) {
        setAviso(`Ya está anotada: ${r.repetida}. No se suma otra vez.`);
      } else {
        const d = r.doc;
        setFoto(f); setLeida(true);
        setCab({ proveedor: d.proveedor, rut: d.rut, tipo: d.tipo, numero: d.numero, fecha: d.fecha || hoyISO(), total: d.total ? String(d.total) : "", iva: d.iva });
        setLineas(r.lineas.map((l) => nueva({ ...l, lista: l.conocida, aMano: false, esNuevo: l.destino === "local" ? !l.productoId : l.destino === "fabrica" && !l.materiaId })));
        verSalidas(d.total);
      }
    } catch {
      setAviso(AVISO_LECTURA.fallo);
    } finally {
      setLeyendo(false);
    }
  }

  const cambiar = (key: number, p: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.key === key ? { ...l, lista: false, ...p } : l)));

  const armar = (): CompraNueva | null => cab && ({
    proveedor: cab.proveedor, rut: cab.rut, tipo: cab.tipo, numero: cab.numero, fecha: cab.fecha, total: entero(cab.total),
    iva: cab.tipo === "factura" ? cab.iva || ivaDe(entero(cab.total)) : 0,
    medio: medio || "efectivo", gastoId, origen: leida ? "foto" : "mano", foto: foto || undefined, otraCompra: igual,
    lineas: lineas.map((l): LineaCompra => ({
      texto: l.texto || l.nombre || nombreDe(l), destino: l.destino, cajas: l.cajas, porCaja: l.porCaja, total: l.total,
      productoId: l.destino === "local" && !l.esNuevo ? l.productoId : undefined,
      materiaId: l.destino === "fabrica" && !l.esNuevo ? l.materiaId : undefined,
      nuevo: l.esNuevo && l.destino !== "nada" ? { nombre: l.nombre, precio: entero(l.precio), unidad: l.unidad } : undefined,
    })),
  });
  const nombreDe = (l: Linea) => (l.destino === "fabrica" ? insumos.find((m) => m.id === l.materiaId)?.nombre : productos.find((p) => p.id === l.productoId)?.nombre) ?? "";

  if (!cab) {
    return (
      <section className={tarjeta}>
        <h2 className="text-base font-extrabold text-slate-900">Con boleta, factura o vale</h2>
        <p className="mt-0.5 text-sm text-slate-500">{hayLector ? "Saca una foto derecha, con todo el papel a la vista. Después revisas antes de sumar." : "Saca una foto para guardarla y escribe los productos."}</p>
        {listo && <p role="status" className="mt-3 rounded-xl bg-green-100 px-4 py-3 text-sm font-bold text-green-800">{listo}</p>}
        {aviso && <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">{aviso}</p>}
        <button type="button" disabled={leyendo} onClick={() => camara.current?.click()} className={`mt-3 ${azul}`}>{leyendo ? "Leyendo la foto…" : "📷 Sacar foto"}</button>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" disabled={leyendo} onClick={() => galeria.current?.click()} className={borde}>Elegir de la galería</button>
          <button type="button" disabled={leyendo} onClick={() => { setAviso(""); aMano(); }} className={borde}>Escribirla</button>
        </div>
        <input ref={camara} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Sacar foto" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; conFoto(f); }} />
        <input ref={galeria} type="file" accept="image/*" className="hidden" aria-label="Elegir foto" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; conFoto(f); }} />
      </section>
    );
  }

  const total = entero(cab.total);
  const factor = factorAlTotal(lineas, { total, iva: cab.tipo === "factura" ? cab.iva || ivaDe(total) : 0 });
  const suma = lineas.reduce((s, l) => s + l.total, 0);
  const porRevisar = lineas.filter((l) => !l.lista).length;
  const compra = armar()!;
  const problema = porRevisar > 0 ? `Falta revisar ${porRevisar === 1 ? "un producto" : `${porRevisar} productos`}` : !medio ? "Falta cómo se pagó" : revisarCompra({ ...compra, medio });
  const alLocal = lineas.filter((l) => l.destino === "local").reduce((s, l) => s + l.cajas * l.porCaja, 0);
  const aFabrica = lineas.filter((l) => l.destino === "fabrica").length;

  const enviar = () => empezar(async () => {
    try {
      const r = await guardar(compra);
      if (r.ok) {
        limpiar();
        setListo(`Listo. ${alLocal > 0 ? `Sumaste ${N(alLocal)} ${alLocal === 1 ? "unidad" : "unidades"} al stock del local.` : "Quedó guardada."}${aFabrica > 0 ? ` ${aFabrica === 1 ? "Un insumo quedó" : `${aFabrica} insumos quedaron`} en la fábrica.` : ""}`);
      } else {
        setAviso(r.error);
        if (r.repetida && !cab.numero) setIgual(true);
      }
    } catch {
      setAviso("No se pudo guardar. Revisa el internet y toca de nuevo: si ya se guardó, la app te avisa.");
    }
  });

  return (
    <div className="space-y-3">
      <section className={tarjeta}>
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900">{leida ? "Revisa lo que se leyó" : "Escribe la compra"}</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {foto && <a href={foto} target="_blank" rel="noreferrer"><img src={foto} alt="Foto del documento" className="h-14 w-14 rounded-lg object-cover ring-1 ring-slate-200" /></a>}
        </div>
        {aviso && <p role="alert" className="mt-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">{aviso}</p>}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className={`${lbl} col-span-2`}>Proveedor
            <input list="proveedores" value={cab.proveedor} maxLength={80} onChange={(e) => setCab({ ...cab, proveedor: e.target.value })} className={inp} />
            <datalist id="proveedores">{proveedores.map((p) => <option key={p} value={p} />)}</datalist>
          </label>
          <label className={lbl}>Documento
            <select value={cab.tipo} onChange={(e) => setCab({ ...cab, tipo: e.target.value as TipoDoc, iva: 0 })} className={inp}>
              {Object.entries(TIPOS_DOC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className={lbl}>Número<input value={cab.numero} inputMode="numeric" maxLength={20} onChange={(e) => { setIgual(false); setCab({ ...cab, numero: e.target.value }); }} className={inp} /></label>
          <label className={lbl}>Fecha<input type="date" value={cab.fecha} onChange={(e) => setCab({ ...cab, fecha: e.target.value })} className={inp} /></label>
          <label className={lbl}>Total pagado
            <input value={cab.total && N(entero(cab.total))} inputMode="numeric" placeholder="Pesos" onChange={(e) => setCab({ ...cab, total: e.target.value, iva: 0 })} onBlur={() => verSalidas(entero(cab.total))} className={`${inp} font-bold`} />
          </label>
        </div>
        <p className="mt-2 text-xs text-slate-500">{cab.tipo === "factura" ? `Factura: ${pesos(cab.iva || ivaDe(total))} de IVA quedan anotados para el F29.` : cab.tipo === "vale" ? "Un vale suma stock y costo, pero no sirve para el IVA." : "Una boleta no sirve para recuperar el IVA."}</p>
      </section>

      {lineas.map((l, i) => (
        <FichaLinea key={l.key} l={l} n={i + 1} productos={productos} insumos={insumos} nombre={nombreDe(l)}
          cambiar={(p) => cambiar(l.key, p)} quitar={lineas.length > 1 ? () => setLineas((ls) => ls.filter((x) => x.key !== l.key)) : undefined} />
      ))}
      <button type="button" onClick={() => setLineas((ls) => [...ls, nueva()])} className={borde}>+ Agregar otro producto</button>

      <section className={tarjeta}>
        <div className="flex items-center justify-between text-sm"><span className="text-slate-600">Los productos suman</span><b className="text-slate-900">{pesos(suma)}</b></div>
        {total > 0 && suma > 0 && (factor != null
          ? <p className="mt-1 text-sm font-bold text-green-700">{factor === 1 ? "Calza con el total." : "Calza con el total, sumando el IVA."}</p>
          : <p className="mt-1 text-sm font-bold text-amber-800">No calza con el total de {pesos(total)}. Revisa las cantidades y los montos.</p>)}
        <p className="mt-4 text-sm font-extrabold text-slate-900">¿Cómo se pagó?</p>
        <div className="mt-2 grid gap-2">
          {salidas.map((s) => (
            <Opc key={s.id} marcado={medio === "ya_anotado" && gastoId === s.id} onClick={() => { setMedio("ya_anotado"); setGastoId(s.id); }}>
              Ya la anoté en la caja: {s.concepto}, {new Date(s.fecha).toLocaleDateString("es-CL", { day: "numeric", month: "short" })}
            </Opc>
          ))}
          {(["efectivo", "transferencia", "por_pagar"] as const).map((m) => (
            <Opc key={m} marcado={medio === m} onClick={() => { setMedio(m); setGastoId(""); }}>{MEDIOS_COMPRA[m]}</Opc>
          ))}
        </div>
        {medio === "efectivo" && <p className="mt-2 text-xs text-slate-500">Sale de la caja ahora. No la anotes otra vez como movimiento.</p>}
      </section>

      {igual && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 ring-1 ring-amber-200">Si de verdad son dos compras distintas, toca el botón otra vez.</p>}
      <button type="button" disabled={Boolean(problema) || pendiente} onClick={enviar} className={azul}>
        {pendiente ? "Guardando…" : problema ?? (alLocal > 0 ? `Sumar ${N(alLocal)} al stock${aFabrica ? ` y ${aFabrica} a insumos` : ""}` : aFabrica ? "Sumar a los insumos" : "Guardar la compra")}
      </button>
      <button type="button" onClick={() => { limpiar(); setListo(""); }} className={enlace}>Volver sin guardar</button>
    </div>
  );
}

function Opc({ marcado, onClick, children }: { marcado: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={marcado} onClick={onClick} className={`rounded-xl border-2 px-3 py-2.5 text-left text-sm font-bold ${marcado ? "border-[#1479c4] bg-sky-50 text-[#0d4f84]" : "border-slate-200 bg-white text-slate-700"}`}>{children}</button>
  );
}

/** Una línea del papel: a qué producto va, cuántas unidades son y si es para vender. */
function FichaLinea({ l, n, productos, insumos, nombre, cambiar, quitar }: {
  l: Linea; n: number; productos: Opcion[]; insumos: OpcionInsumo[]; nombre: string; cambiar: (p: Partial<Linea>) => void; quitar?: () => void;
}) {
  const fab = l.destino === "fabrica";
  const unidades = l.cajas * l.porCaja;
  const unidad = fab ? (l.esNuevo ? l.unidad : insumos.find((m) => m.id === l.materiaId)?.unidad ?? "unidad") : "unidad";
  const enUnidad = unidad === "unidad" ? "unidades" : unidad;
  const titulo = l.esNuevo ? l.nombre : nombre;

  if (l.lista) {
    return (
      <section className={`${tarjeta} flex items-center justify-between gap-3 py-3`}>
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold text-slate-900">{l.destino === "nada" ? l.texto : titulo}{l.esNuevo && l.destino !== "nada" && <span className="ml-1.5 rounded-full bg-sky-100 px-2 py-0.5 text-[11px] text-sky-800">Nuevo</span>}</p>
          <p className="text-xs text-slate-500">{l.destino === "nada" ? "No va al stock" : `${N(l.cajas)} de ${N(l.porCaja)}${fab ? ", insumo de la fábrica" : ""}`}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {l.destino !== "nada" && <b className="text-base text-slate-900">+{N(unidades)}{fab && unidad !== "unidad" ? ` ${unidad}` : ""}</b>}
          <button type="button" onClick={() => cambiar({ lista: false })} className={enlace} aria-label={`Cambiar ${titulo || l.texto}`}>Cambiar</button>
        </div>
      </section>
    );
  }

  const falta = l.destino === "nada" ? null
    : l.total <= 0 ? "Falta el monto"
    : !(unidades > 0) ? "Falta la cantidad"
    : l.esNuevo ? (!l.nombre.trim() ? "Falta el nombre" : !fab && entero(l.precio) <= 0 ? "Falta el precio de venta" : null)
    : (fab ? !l.materiaId : !l.productoId) ? "Falta elegir el producto" : null;
  const ops = fab ? insumos : productos;
  const elegido = fab ? l.materiaId : l.productoId;

  return (
    <section className={tarjeta} aria-label={`Producto ${n}`}>
      {l.aMano ? <p className="text-xs font-bold text-slate-500">Producto {n}</p> : <p className="text-sm text-slate-600">En el papel dice “<b>{l.texto}</b>”</p>}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Opc marcado={!fab} onClick={() => cambiar({ destino: "local", esNuevo: !l.productoId && !l.aMano })}>Para vender aquí</Opc>
        <Opc marcado={fab} onClick={() => cambiar({ destino: "fabrica", esNuevo: !l.materiaId && !l.aMano })}>Insumo de la fábrica</Opc>
      </div>
      <label className={`${lbl} mt-3`}>{fab ? "Insumo" : "Producto"}
        <select value={l.esNuevo ? "nuevo" : elegido} onChange={(e) => {
          const v = e.target.value;
          if (v === "nuevo") cambiar({ esNuevo: true, unidad: pareceInsumo(l.nombre) && fab ? l.unidad : "unidad" });
          else cambiar({ esNuevo: false, ...(fab ? { materiaId: v } : { productoId: v }) });
        }} className={inp}>
          <option value="">Elegir…</option>
          <option value="nuevo">+ No está: crearlo</option>
          {ops.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
        </select>
      </label>
      {l.esNuevo && (
        <div className="mt-2 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
          <p className="text-sm font-bold text-amber-900">No está en el inventario. Se crea al guardar.</p>
          <label className={`${lbl} mt-2`}>Nombre<input value={l.nombre} maxLength={80} onChange={(e) => cambiar({ nombre: e.target.value })} className={inp} /></label>
          {fab
            ? <label className={`${lbl} mt-2`}>Se cuenta en<select value={l.unidad} onChange={(e) => cambiar({ unidad: e.target.value })} className={inp}>{UNIDADES_INSUMO.map((u) => <option key={u} value={u}>{u === "unidad" ? "unidades" : u}</option>)}</select></label>
            : <label className={`${lbl} mt-2`}>Precio de venta de cada uno<input value={l.precio && N(entero(l.precio))} inputMode="numeric" placeholder="Pesos" onChange={(e) => cambiar({ precio: e.target.value })} className={inp} /></label>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-2">
        <label className={lbl}>Cajas o packs<input defaultValue={l.cajas} inputMode="decimal" onChange={(e) => cambiar({ cajas: decimal(e.target.value) })} className={`mt-1 block ${chico}`} /></label>
        <label className={lbl}>Cada una trae<input defaultValue={l.porCaja} inputMode="decimal" onChange={(e) => cambiar({ porCaja: decimal(e.target.value) })} className={`mt-1 block ${chico}`} /></label>
        <label className={lbl}>Monto de la línea<input value={l.total ? N(l.total) : ""} inputMode="numeric" placeholder="Pesos" onChange={(e) => cambiar({ total: entero(e.target.value) })} className={`mt-1 block ${chico} w-28`} /></label>
      </div>
      <p className="mt-2 text-sm text-slate-600">Son <b className="text-slate-900">{N(unidades)} {enUnidad}</b>. La próxima vez me acuerdo.</p>
      <button type="button" disabled={Boolean(falta)} onClick={() => cambiar({ lista: true })} className={`mt-2 ${borde} disabled:border-slate-300 disabled:text-slate-400`}>{falta ?? "Está bien"}</button>
      <div className="mt-1 flex justify-between">
        <button type="button" onClick={() => cambiar({ destino: "nada", lista: true, texto: l.texto || l.nombre || "Otro gasto" })} disabled={l.total <= 0} className={`${enlace} disabled:text-slate-400`}>No va al stock</button>
        {quitar && <button type="button" onClick={quitar} className={enlace}>Quitar</button>}
      </div>
    </section>
  );
}
