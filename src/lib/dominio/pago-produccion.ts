import { prisma } from "@/lib/prisma";
import { LINEA_TUYYO_AGUA, UNICOS } from "./bodega-familias";

// Pago por producción (trato): cada turno registra lo que fabricó en la app de
// Producción y aquí se calcula lo que ganó cada persona, día a día, con la suma
// de la semana para pagar el VIERNES.
//
// - Precio por unidad: helados = "precio de pago" del producto; demás productos
//   (Tú y yo, paletas, postres…) = la tarifa de trato del panel (Pagos al equipo).
// - Si en el registro hay varios nombres, lo ganado se divide en partes iguales.
// - Semana de pago: de sábado a viernes (se paga el viernes con todo lo de la semana).
// - Solo LEE registros: no cambia stock, ventas ni nada de otras apps.

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

/** Nombres de tarifa que corresponden a cada tipo de producción (ya normalizados). */
const ALIAS_LINEA: Record<string, string[]> = {
  tuyyo: ["tuyyo", "tuyoyo", "tuyo", "tuyyos"],
  tuyyo_agua: ["tuyyodeagua", "tuyyoagua", "tuyoyodeagua", "tuyodeagua"],
  paletas: ["paleta", "paletas", "paletadeagua", "paletasdeagua", "paletaagua"],
  paletas_agua: ["paletadeagua", "paletasdeagua", "paletaagua", "paleta", "paletas"],
  paletas_premium: ["paletapremium", "paletaspremium"],
  cremas: ["crema", "cremas", "heladobatido"],
  postres_500: ["postre", "postres", "postre500", "postres500", "postre500ml", "postres500ml"],
  postre: ["postre", "postres"],
  cassatas: ["cassata", "cassatas", "casata", "casatas"],
  trufas: ["trufa", "trufas"],
  trufa: ["trufa", "trufas"],
  cuchufli: ["cuchufli", "cuchuflis"],
};

export type TarifaSimple = { nombre: string; valorUnit: number };

/** Tarifa ($ por unidad) para un tipo de producción, según el catálogo de tarifas de trato. */
export function tarifaDeLinea(linea: string, tarifas: TarifaSimple[]): TarifaSimple | null {
  const alias = ALIAS_LINEA[linea] ?? [norm(linea)];
  // Primero la coincidencia exacta con el primer alias (el más específico), luego el resto.
  for (const a of alias) {
    const t = tarifas.find((x) => norm(x.nombre) === a);
    if (t) return t;
  }
  return null;
}

/**
 * Las tarifas vigentes. El Tú y Yo de agua que no tiene tarifa propia usa el "precio de pago" de su
 * producto (Producción > Pagos), para que el valor se escriba una sola vez. Nunca toma la del Tú y Yo.
 */
export async function tarifasVigentes(): Promise<TarifaSimple[]> {
  const [filas, agua] = await Promise.all([
    prisma.tarifaTrato.findMany({ where: { activo: true }, select: { nombre: true, valorUnit: true } }),
    prisma.producto.findUnique({ where: { sku: UNICOS.agua.sku }, select: { precioTrato: true } }),
  ]);
  const tarifas = filas.map((t) => ({ nombre: t.nombre, valorUnit: Number(t.valorUnit) })), valor = Number(agua?.precioTrato ?? 0);
  if (valor > 0 && !tarifaDeLinea(LINEA_TUYYO_AGUA, tarifas)) tarifas.push({ nombre: UNICOS.agua.nombre, valorUnit: valor });
  return tarifas;
}

/** Semana de pago (sábado 00:00 → sábado siguiente 00:00) que contiene la fecha. */
export function semanaDePago(fecha: Date): { desde: Date; hasta: Date; viernes: Date } {
  const d = new Date(fecha);
  d.setHours(0, 0, 0, 0);
  const desdeSabado = (d.getDay() + 1) % 7; // sáb=0, dom=1, … vie=6
  const desde = new Date(d); desde.setDate(d.getDate() - desdeSabado);
  const hasta = new Date(desde); hasta.setDate(desde.getDate() + 7);
  const viernes = new Date(desde); viernes.setDate(desde.getDate() + 6);
  return { desde, hasta, viernes };
}

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Nombres escritos en el registro ("Ana, Pedro") → lista limpia. */
export function nombresDe(detalle: string | null | undefined): string[] {
  const lista = (detalle ?? "").split(/[,·]/).map((s) => s.trim()).filter(Boolean);
  return lista.length > 0 ? [...new Set(lista)] : ["Sin nombre"];
}

export type RegistroPago = {
  id: string; fecha: Date; nombre: string; cantidad: number; detalle: string | null;
  clase: string; refId: string; nombreUsuario?: string | null;
  turno?: string | null; maquina?: string | null;
};

/** Registros que NO son fabricación de un turno (cuadres y devoluciones): no se pagan. */
export function esAjusteInterno(r: { nombre: string; detalle: string | null }): boolean {
  const d = (r.detalle ?? "").toLowerCase();
  return r.nombre.startsWith("Ajuste cierre") || d.startsWith("cuadre de cierre") || d.startsWith("devuelto de bodega");
}

export type LineaGanancia = {
  registroId: string; dia: string; persona: string; producto: string;
  unidades: number;   // parte de la persona (si eran varios, dividido)
  precio: number;     // $ por unidad usado
  monto: number;      // parte de la persona en $
  sinPrecio: boolean; // no hay tarifa para ese producto (monto 0)
};

/** Precio por unidad de cada registro (helado → precio de pago; otros → tarifa por tipo). */
async function preciosDe(regs: RegistroPago[]) {
  const prodIds = [...new Set(regs.filter((r) => r.clase === "producto").map((r) => r.refId))];
  const saborIds = [...new Set(regs.filter((r) => r.clase === "sabor").map((r) => r.refId))];
  const [productos, sabores, tarifas] = await Promise.all([
    prodIds.length ? prisma.producto.findMany({ where: { id: { in: prodIds } }, select: { id: true, precioTrato: true } }) : Promise.resolve([]),
    saborIds.length ? prisma.sabor.findMany({ where: { id: { in: saborIds } }, select: { id: true, linea: true } }) : Promise.resolve([]),
    tarifasVigentes(),
  ]);
  const precioProd = new Map(productos.map((p) => [p.id, Number(p.precioTrato ?? 0)]));
  const lineaSabor = new Map(sabores.map((s) => [s.id, s.linea]));
  return (r: RegistroPago): number => {
    if (r.clase === "producto") return precioProd.get(r.refId) ?? 0;
    // El nombre guardado trae el tipo al final: "Frutilla (tuyyo)".
    const linea = lineaSabor.get(r.refId) ?? r.nombre.match(/\(([^)]+)\)\s*$/)?.[1] ?? "";
    return tarifaDeLinea(linea, tarifas)?.valorUnit ?? 0;
  };
}

/** Registros de fabricación de los turnos en el rango (sin cuadres ni devoluciones). */
async function registrosDeTurno(desde: Date, hasta: Date): Promise<RegistroPago[]> {
  const regs: RegistroPago[] = await prisma.movimientoBodega.findMany({
    where: { zona: "produccion", tipo: "entrada", fecha: { gte: desde, lt: hasta } },
    orderBy: { fecha: "asc" },
    select: { id: true, fecha: true, nombre: true, cantidad: true, detalle: true, clase: true, refId: true, nombreUsuario: true, turno: true, maquina: true },
  });
  return regs.filter((r) => !esAjusteInterno(r));
}

/** Lo que ganó cada persona por cada registro de producción del rango. */
export async function gananciasProduccion(desde: Date, hasta: Date): Promise<LineaGanancia[]> {
  const deTurno = await registrosDeTurno(desde, hasta);
  return repartirGanancias(deTurno, await preciosDe(deTurno));
}

export const NOMBRE_TURNO: Record<string, string> = { "1": "1er turno", "2": "2do turno", "3": "3er turno" };
export const NOMBRE_LUGAR: Record<string, string> = { yobilo: "🏭 Yobilo", villamora: "🏪 Villamora" };

export type FilaTurno = { producto: string; unidades: number; precio: number; monto: number };
export type PagoTurno = {
  clave: string; dia: string; turno: string | null; maquina: string | null;
  filas: FilaTurno[];          // lo fabricado, sumado por producto
  unidades: number;            // total fabricado en el turno
  monto: number;               // pago total del turno
  porPersona: { persona: string; unidades: number; monto: number }[];
  sinPrecio: boolean;          // algún producto del turno no tiene precio de pago
};

/**
 * Lo fabricado y el pago de cada TURNO (día + turno + lugar), con el detalle por
 * producto y la parte de cada persona. Mismos precios y reglas que el pago semanal.
 */
export async function pagoPorTurno(desde: Date, hasta: Date): Promise<PagoTurno[]> {
  const regs = await registrosDeTurno(desde, hasta);
  const precio = await preciosDe(regs);
  type Acc = PagoTurno & { filasM: Map<string, FilaTurno>; personasM: Map<string, { persona: string; unidades: number; monto: number }> };
  const grupos = new Map<string, Acc>();
  for (const r of regs) {
    const dia = ymd(new Date(r.fecha));
    const clave = `${dia}|${r.turno ?? "-"}|${r.maquina ?? "-"}`;
    let g = grupos.get(clave);
    if (!g) {
      g = { clave, dia, turno: r.turno ?? null, maquina: r.maquina ?? null, filas: [], unidades: 0, monto: 0, porPersona: [], sinPrecio: false, filasM: new Map(), personasM: new Map() };
      grupos.set(clave, g);
    }
    const p = precio(r);
    const monto = Math.round(r.cantidad * p);
    const f = g.filasM.get(r.nombre) ?? { producto: r.nombre, unidades: 0, precio: p, monto: 0 };
    f.unidades += r.cantidad; f.monto += monto;
    g.filasM.set(r.nombre, f);
    g.unidades += r.cantidad; g.monto += monto;
    if (p <= 0) g.sinPrecio = true;
    const personas = nombresDe(r.detalle?.trim() ? r.detalle : r.nombreUsuario);
    for (const persona of personas) {
      const e = g.personasM.get(persona) ?? { persona, unidades: 0, monto: 0 };
      e.unidades += r.cantidad / personas.length;
      e.monto += monto / personas.length;
      g.personasM.set(persona, e);
    }
  }
  const orden = (g: PagoTurno) => `${g.dia}|${g.turno ?? "9"}|${g.maquina ?? "~"}`;
  return [...grupos.values()]
    .map((g): PagoTurno => ({
      clave: g.clave, dia: g.dia, turno: g.turno, maquina: g.maquina,
      unidades: g.unidades, monto: g.monto, sinPrecio: g.sinPrecio,
      filas: [...g.filasM.values()].sort((a, b) => b.unidades - a.unidades),
      porPersona: [...g.personasM.values()].sort((a, b) => b.monto - a.monto),
    }))
    .sort((a, b) => orden(a).localeCompare(orden(b)));
}

/** Reparte cada registro entre las personas que lo hicieron (en partes iguales). */
export function repartirGanancias(regs: RegistroPago[], precio: (r: RegistroPago) => number): LineaGanancia[] {
  const out: LineaGanancia[] = [];
  for (const r of regs) {
    // Quién(es) lo hicieron: los nombres escritos; si no hay, quien lo registró.
    const personas = nombresDe(r.detalle?.trim() ? r.detalle : r.nombreUsuario);
    const p = precio(r);
    for (const persona of personas) {
      const unidades = r.cantidad / personas.length;
      out.push({
        registroId: r.id, dia: ymd(new Date(r.fecha)), persona, producto: r.nombre,
        unidades, precio: p, monto: Math.round(unidades * p), sinPrecio: p <= 0,
      });
    }
  }
  return out;
}

/** Suma por persona: total y detalle por día. */
export function resumenPorPersona(lineas: LineaGanancia[]) {
  const m = new Map<string, { persona: string; unidades: number; monto: number; porDia: Map<string, { unidades: number; monto: number }>; sinPrecio: number }>();
  for (const l of lineas) {
    const e = m.get(l.persona) ?? { persona: l.persona, unidades: 0, monto: 0, porDia: new Map(), sinPrecio: 0 };
    e.unidades += l.unidades;
    e.monto += l.monto;
    if (l.sinPrecio) e.sinPrecio += l.unidades;
    const d = e.porDia.get(l.dia) ?? { unidades: 0, monto: 0 };
    d.unidades += l.unidades; d.monto += l.monto;
    e.porDia.set(l.dia, d);
    m.set(l.persona, e);
  }
  return [...m.values()].sort((a, b) => b.monto - a.monto || a.persona.localeCompare(b.persona));
}

export const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
export const fmtU = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1)).replace(".", ",");
