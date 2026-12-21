import { prisma } from "@/lib/prisma";
import { site } from "@/lib/config";
import { enviarWhatsApp } from "@/lib/whatsapp";
import { pagoPorTurno, NOMBRE_TURNO, NOMBRE_LUGAR, CLP, type PagoTurno } from "@/lib/dominio/pago-produccion";

// Registro diario de producción: el resumen de la tarde para el dueño (lo que se
// hizo, el pago y el stock) y el aviso al equipo cuando nadie anotó la producción.
// Solo LEE: lo que se anota en Producción ya suma al stock y al pago por sí solo.

const fmtN = (n: number) => Math.round(n).toLocaleString("es-CL");

/** Medianoche de hoy y de mañana (hora de Chile: el servidor corre con TZ=America/Santiago). */
export function rangoHoy(fecha = new Date()): { desde: Date; hasta: Date } {
  const desde = new Date(fecha); desde.setHours(0, 0, 0, 0);
  const hasta = new Date(desde); hasta.setDate(desde.getDate() + 1);
  return { desde, hasta };
}

/** Mensaje para el equipo cuando a la hora del aviso nadie ha anotado la producción del día. */
export function textoAvisoEquipo(): string {
  return [
    "🏭 *Benechito Producción*",
    "",
    "Hola equipo 👋 Falta actualizar la producción de hoy en la app.",
    "",
    "Antes de irse, anoten en el tablet lo que se hizo: producto, sabor, cantidad y los nombres de quienes trabajaron.",
    "",
    "Así queda al día el stock y el pago. ¡Gracias!",
  ].join("\n");
}

/** Stock actual en bodega de cada cosa fabricada en el rango (por sabor o producto). */
async function stockDeLoFabricado(desde: Date, hasta: Date) {
  const bodega = await prisma.ubicacion.findFirst({ where: { tipo: "bodega" }, select: { id: true } });
  if (!bodega) return [];
  const regs = await prisma.movimientoBodega.findMany({
    where: { zona: "produccion", tipo: "entrada", fecha: { gte: desde, lt: hasta } },
    select: { clase: true, refId: true, nombre: true },
  });
  const sabores = new Map<string, string>(), productos = new Map<string, string>();
  for (const r of regs) (r.clase === "producto" ? productos : sabores).set(r.refId, r.nombre);
  const [ss, sp] = await Promise.all([
    sabores.size ? prisma.stockSabor.findMany({ where: { ubicacionId: bodega.id, saborId: { in: [...sabores.keys()] } }, select: { saborId: true, cantidad: true } }) : Promise.resolve([]),
    productos.size ? prisma.stock.findMany({ where: { ubicacionId: bodega.id, productoId: { in: [...productos.keys()] } }, select: { productoId: true, cantidad: true } }) : Promise.resolve([]),
  ]);
  const cant = new Map<string, number>();
  for (const s of ss) cant.set(s.saborId, s.cantidad);
  for (const s of sp) cant.set(s.productoId, s.cantidad);
  return [...sabores.entries(), ...productos.entries()]
    .map(([id, nombre]) => ({ nombre, cantidad: cant.get(id) ?? 0 }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
}

function bloqueTurno(t: PagoTurno): string[] {
  const titulo = [NOMBRE_TURNO[t.turno ?? ""] ?? "Sin turno", NOMBRE_LUGAR[t.maquina ?? ""] ?? t.maquina].filter(Boolean).join(" · ");
  const out = [`*${titulo}*: ${fmtN(t.unidades)} u. · ${CLP(t.monto)}`];
  for (const f of t.filas) out.push(`• ${f.producto}: ${fmtN(f.unidades)} u.`);
  // Con lo que gana cada persona: el teléfono de la fábrica lo ve solo el dueño.
  if (t.porPersona.length) out.push(`👥 ${t.porPersona.map((p) => `${p.persona} ${CLP(p.monto)}`).join(" · ")}`);
  if (t.sinPrecio) out.push("⚠️ Algún producto no tiene valor de pago cargado.");
  return out;
}

/** Resumen de la tarde para el dueño: lo fabricado, el pago y el stock en bodega. */
export async function textoResumenDia(fecha = new Date()): Promise<{ texto: string; unidades: number; pago: number }> {
  const { desde, hasta } = rangoHoy(fecha);
  const [turnos, stock] = await Promise.all([pagoPorTurno(desde, hasta), stockDeLoFabricado(desde, hasta)]);
  const unidades = turnos.reduce((s, t) => s + t.unidades, 0);
  const pago = turnos.reduce((s, t) => s + t.monto, 0);
  const dia = desde.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "short" });

  const L: string[] = [`🏭 *Producción de hoy* (${dia})`, ""];
  if (turnos.length === 0) {
    L.push("⚠️ Falta actualizar la producción de hoy: nadie la ha anotado en la app.");
  } else {
    L.push(`Total: ${fmtN(unidades)} u. · Pago del día: ${CLP(pago)}`);
    for (const t of turnos) L.push("", ...bloqueTurno(t));
    if (stock.length) {
      L.push("", "📦 *Stock en bodega de lo fabricado hoy*");
      for (const s of stock) L.push(`• ${s.nombre}: ${fmtN(s.cantidad)} u.`);
    }
  }
  return { texto: L.join("\n"), unidades, pago };
}

const lista = (v?: string | null) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

/**
 * A quién llega el aviso de la tarde: el WhatsApp de la fábrica (965 813 188, el de
 * la empresa en config; o RESUMEN_WHATSAPP si se cambia) y, si se agregan, otros
 * números en PRODUCCION_WHATSAPP (separados por coma). Sin repetidos.
 */
export function destinosAviso(): string[] {
  const base = lista(process.env.RESUMEN_WHATSAPP);
  const todos = [...(base.length ? base : [site.whatsapp]), ...lista(process.env.PRODUCCION_WHATSAPP)];
  const vistos = new Set<string>();
  return todos.filter((n) => { const k = n.replace(/\D/g, "").slice(-9); if (vistos.has(k)) return false; vistos.add(k); return true; });
}

// ── Aviso diario automático (lo dispara el programador de src/instrumentation.ts) ──

/** Hora del aviso diario, "HH:MM" (variable PRODUCCION_AVISO_HORA; por defecto 17:30). "off" lo apaga. */
export function horaAvisoDiario(): string | null {
  const v = (process.env.PRODUCCION_AVISO_HORA ?? "17:30").trim();
  if (v.toLowerCase() === "off") return null;
  return /^\d{1,2}:\d{2}$/.test(v) ? v.padStart(5, "0") : "17:30";
}

const ACCION_AVISO = "aviso_produccion_diario";

/** ¿Ya salió el aviso de hoy? (queda anotado en Auditoría, así no se repite si la app se reinicia). */
export async function avisoDiarioYaEnviado(fecha = new Date()): Promise<boolean> {
  const { desde, hasta } = rangoHoy(fecha);
  const n = await prisma.auditoria.count({ where: { accion: ACCION_AVISO, createdAt: { gte: desde, lt: hasta } } });
  return n > 0;
}

/**
 * Aviso de la tarde: si hoy nadie anotó la producción, manda "falta actualizar la
 * producción de hoy"; si ya se anotó, manda el resumen de lo que se hizo. Un solo
 * mensaje a cada número de destinosAviso(). Deja registro en Auditoría.
 */
export async function textoAvisoDiario(): Promise<{ texto: string; unidades: number }> {
  const r = await textoResumenDia();
  return { texto: r.unidades === 0 ? textoAvisoEquipo() : r.texto, unidades: r.unidades };
}

export async function enviarAvisoDiario() {
  const { texto, unidades } = await textoAvisoDiario();
  const resultados: string[] = [];
  for (const telefono of destinosAviso()) resultados.push((await enviarWhatsApp({ telefono, mensaje: texto })).motivo);
  await prisma.auditoria.create({
    data: { accion: ACCION_AVISO, entidad: "Produccion", detalle: JSON.stringify({ unidades, resultados }) },
  });
  return { unidades, resultados };
}
