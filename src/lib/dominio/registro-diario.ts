import { prisma } from "@/lib/prisma";
import { site } from "@/lib/config";
import { pagoPorTurno, NOMBRE_TURNO, NOMBRE_LUGAR, CLP, type PagoTurno } from "@/lib/dominio/pago-produccion";

// Registro diario de producción: lo que cada turno anotó hoy, el aviso al equipo
// cuando un turno no ha anotado y el resumen de la tarde para el dueño.
// Solo LEE: lo que se anota en Producción ya suma al stock y al pago por sí solo.

const fmtN = (n: number) => Math.round(n).toLocaleString("es-CL");

/** Medianoche de hoy y de mañana (hora de Chile: el servidor corre con TZ=America/Santiago). */
export function rangoHoy(fecha = new Date()): { desde: Date; hasta: Date } {
  const desde = new Date(fecha); desde.setHours(0, 0, 0, 0);
  const hasta = new Date(desde); hasta.setDate(desde.getDate() + 1);
  return { desde, hasta };
}

export type EstadoTurno = { turno: string; nombre: string; unidades: number; lugares: string[] };

/** Turnos 1, 2 y 3 de hoy: cuánto anotó cada uno (0 = no ha anotado). */
export async function estadoTurnosHoy(): Promise<EstadoTurno[]> {
  const { desde, hasta } = rangoHoy();
  const turnos = await pagoPorTurno(desde, hasta);
  return ["1", "2", "3"].map((t) => {
    const delTurno = turnos.filter((x) => x.turno === t);
    return {
      turno: t,
      nombre: NOMBRE_TURNO[t],
      unidades: delTurno.reduce((s, x) => s + x.unidades, 0),
      lugares: delTurno.map((x) => NOMBRE_LUGAR[x.maquina ?? ""] ?? x.maquina ?? "").filter(Boolean),
    };
  });
}

/** Mensaje para el equipo cuando un turno no ha anotado lo fabricado. */
export function textoAvisoTurno(turno: string): string {
  const nombre = NOMBRE_TURNO[turno] ?? `turno ${turno}`;
  return [
    "🏭 *Benechito Producción*",
    "",
    `Hola equipo 👋 El ${nombre} de hoy todavía no anota lo fabricado en la app.`,
    "",
    "Antes de irse, anótenlo en el tablet: producto, sabor, cantidad y los nombres de quienes trabajaron.",
    "",
    "Así queda al día el stock y el pago del turno. ¡Gracias!",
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
    L.push("Hoy no se anotó producción en la app.");
  } else {
    L.push(`Total: ${fmtN(unidades)} u. · Pago del día: ${CLP(pago)}`);
    for (const t of turnos) L.push("", ...bloqueTurno(t));
    const sinAnotar = ["1", "2", "3"].filter((n) => !turnos.some((t) => t.turno === n)).map((n) => NOMBRE_TURNO[n]);
    if (stock.length) {
      L.push("", "📦 *Stock en bodega de lo fabricado hoy*");
      for (const s of stock) L.push(`• ${s.nombre}: ${fmtN(s.cantidad)} u.`);
    }
    if (sinAnotar.length) L.push("", `Turnos sin anotar hoy: ${sinAnotar.join(", ")}.`);
  }
  return { texto: L.join("\n"), unidades, pago };
}

const lista = (v?: string | null) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

/** A quién va cada mensaje. Equipo: PRODUCCION_WHATSAPP (números separados por coma). Dueño: RESUMEN_WHATSAPP o el WhatsApp de la empresa. */
export function destinosEquipo(): string[] { return lista(process.env.PRODUCCION_WHATSAPP); }
export function destinosDueno(): string[] {
  const d = lista(process.env.RESUMEN_WHATSAPP);
  return d.length ? d : [site.whatsapp];
}
