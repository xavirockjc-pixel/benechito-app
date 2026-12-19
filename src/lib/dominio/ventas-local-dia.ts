// Ventas del LOCAL para mirar después: la lista de ventas (hora, productos, medio,
// total), los totales por medio de pago, los movimientos de dinero de la caja y lo
// más vendido. Lo usan la caja (pestaña "Ventas del día" del POS) y el panel
// (/admin/caja, con calendario de día o rango). Solo lectura: no cambia datos.

import { prisma } from "@/lib/prisma";
import { pagoDelTurno } from "@/lib/dominio/caja-turno";

export type VentaLista = {
  id: string;
  fecha: Date;
  hora: string;
  total: number;
  medio: string; // efectivo | tarjeta | transferencia | fiado | otro
  medioRaw: string; // como quedó guardado (para Corregir)
  cliente: string | null;
  items: { nombre: string; tipo: string; cantidad: number; precioUnit: number }[];
};

export type MovLista = { id: string; fecha: Date; hora: string; tipo: string; concepto: string; monto: number };

export type MasVendido = { nombre: string; tipo: string; cantidad: number; total: number };

export type ResumenVentasLocal = {
  ventas: VentaLista[];
  movimientos: MovLista[];
  total: number;
  n: number;
  porMedio: { efectivo: number; tarjeta: number; transferencia: number; otros: number };
  productos: MasVendido[];
  tipos: { tipo: string; cantidad: number; total: number }[];
  dias: { dia: string; total: number; n: number }[];
};

const num = (v: unknown) => Number(v ?? 0) || 0;
const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", timeZone: "America/Santiago" });
const diaISO = (d: Date) => new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Santiago" });

/** Medio de pago agrupado como lo ve la cajera: la tarjeta junta débito y crédito. */
export function medioSimple(medio: string | undefined | null): string {
  if (!medio) return "fiado";
  if (medio === "efectivo" || medio === "transferencia") return medio;
  if (medio === "debito" || medio === "tarjeta") return "tarjeta";
  if (medio === "credito") return "fiado";
  return "otro";
}

export const MEDIO_SIMPLE: Record<string, { emoji: string; label: string }> = {
  efectivo: { emoji: "💵", label: "Efectivo" },
  tarjeta: { emoji: "💳", label: "Tarjeta" },
  transferencia: { emoji: "📲", label: "Transferencia" },
  fiado: { emoji: "📝", label: "Fiado" },
  otro: { emoji: "🧾", label: "Otro" },
};

type Filtro = { sesion: { id: string; fechaApertura: Date; fechaCierre?: Date | null } } | { desde: Date; hasta: Date };

/**
 * Junta las ventas del local. Con `sesion`: las de ese turno de caja (lo que ve la
 * cajera). Con `desde`/`hasta`: las del local en ese rango (lo que ve el panel).
 */
export async function ventasLocal(f: Filtro): Promise<ResumenVentasLocal> {
  const esSesion = "sesion" in f;
  const whereVentas = esSesion
    ? { sesionCajaId: f.sesion.id }
    : { fecha: { gte: f.desde, lt: f.hasta }, OR: [{ canal: "local" }, { sesionCajaId: { not: null } }] };
  const whereMovs = esSesion ? { sesionCajaId: f.sesion.id } : { fecha: { gte: f.desde, lt: f.hasta } };

  const [ventasDb, movsDb] = await Promise.all([
    prisma.venta.findMany({
      where: whereVentas,
      orderBy: { fecha: "desc" },
      take: 5000,
      include: {
        pagos: { select: { medio: true, monto: true, fecha: true } },
        negocio: { select: { nombreNegocio: true } },
        items: { select: { nombre: true, cantidad: true, precioUnit: true, productoId: true, producto: { select: { nombre: true, linea: true, categoria: true } } } },
      },
    }),
    prisma.movimientoCaja.findMany({ where: whereMovs, orderBy: { fecha: "desc" }, take: 2000 }),
  ]);

  const porMedio = { efectivo: 0, tarjeta: 0, transferencia: 0, otros: 0 };
  const prods = new Map<string, MasVendido>();
  const tipos = new Map<string, { tipo: string; cantidad: number; total: number }>();
  const dias = new Map<string, { dia: string; total: number; n: number }>();

  const ventas: VentaLista[] = ventasDb.map((v) => {
    for (const p of v.pagos) {
      // En un turno, solo la plata que entró en ese turno (un fiado pagado otro día no).
      if (esSesion && !pagoDelTurno(p, f.sesion)) continue;
      const m = medioSimple(p.medio);
      if (m === "efectivo" || m === "tarjeta" || m === "transferencia") porMedio[m] += num(p.monto);
      else porMedio.otros += num(p.monto);
    }
    const items = v.items.map((it) => {
      const nombre = it.producto?.nombre ?? it.nombre;
      const tipo = it.producto?.linea || it.producto?.categoria || "Otros";
      const cantidad = it.cantidad;
      const precioUnit = num(it.precioUnit);
      const kp = it.productoId ?? nombre;
      const rp = prods.get(kp) ?? { nombre, tipo, cantidad: 0, total: 0 };
      rp.cantidad += cantidad; rp.total += cantidad * precioUnit; prods.set(kp, rp);
      const rt = tipos.get(tipo) ?? { tipo, cantidad: 0, total: 0 };
      rt.cantidad += cantidad; rt.total += cantidad * precioUnit; tipos.set(tipo, rt);
      return { nombre, tipo, cantidad, precioUnit };
    });
    const dk = diaISO(v.fecha);
    const rd = dias.get(dk) ?? { dia: dk, total: 0, n: 0 };
    rd.total += num(v.total); rd.n += 1; dias.set(dk, rd);
    const cli = v.negocio?.nombreNegocio;
    return {
      id: v.id,
      fecha: v.fecha,
      hora: fmtHora(v.fecha),
      total: num(v.total),
      medio: medioSimple(v.pagos[0]?.medio),
      medioRaw: v.pagos[0]?.medio ?? "",
      cliente: cli && cli !== "Consumidor Final" ? cli : null,
      items,
    };
  });

  const movimientos: MovLista[] = movsDb.map((m) => ({
    id: m.id, fecha: m.fecha, hora: fmtHora(m.fecha), tipo: m.tipo, concepto: m.concepto, monto: num(m.monto),
  }));

  return {
    ventas,
    movimientos,
    total: ventas.reduce((s, v) => s + v.total, 0),
    n: ventas.length,
    porMedio,
    productos: [...prods.values()].sort((a, b) => b.cantidad - a.cantidad || b.total - a.total),
    tipos: [...tipos.values()].sort((a, b) => b.total - a.total),
    dias: [...dias.values()].sort((a, b) => a.dia.localeCompare(b.dia)),
  };
}

/** Rango [desde, hasta) desde textos "AAAA-MM-DD" (hora de Chile del servidor). */
export function rangoDesdeTexto(desde?: string, hasta?: string): { desde: Date; hasta: Date; dDesde: string; dHasta: string } {
  const valido = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
  const hoy = diaISO(new Date());
  let d1 = valido(desde) ?? hoy;
  let d2 = valido(hasta) ?? d1;
  if (d2 < d1) [d1, d2] = [d2, d1];
  const [y1, m1, a1] = d1.split("-").map(Number);
  const [y2, m2, a2] = d2.split("-").map(Number);
  // El servidor corre con TZ=America/Santiago: medianoche local = medianoche de Chile.
  return { desde: new Date(y1, m1 - 1, a1), hasta: new Date(y2, m2 - 1, a2 + 1), dDesde: d1, dHasta: d2 };
}

/** Atajos del calendario: hoy, ayer, últimos 7 días y este mes. */
export function atajosRango(): { label: string; desde: string; hasta: string }[] {
  const hoy = new Date(diaISO(new Date()) + "T12:00:00");
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const menos = (n: number) => { const d = new Date(hoy); d.setDate(d.getDate() - n); return d; };
  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1, 12);
  return [
    { label: "Hoy", desde: iso(hoy), hasta: iso(hoy) },
    { label: "Ayer", desde: iso(menos(1)), hasta: iso(menos(1)) },
    { label: "7 días", desde: iso(menos(6)), hasta: iso(hoy) },
    { label: "Este mes", desde: iso(inicioMes), hasta: iso(hoy) },
  ];
}
