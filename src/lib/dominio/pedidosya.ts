// Dominio: ventas hechas DENTRO de PedidosYa (la plataforma vende y cobra; después nos
// paga descontando su comisión). No confundir con Pedido.courier = "pedidosya", que es
// solo la moto de ellos llevando un pedido de nuestra página.
//
// Lógica pura (sin base de datos): porcentaje según la fecha, lo que queda, períodos de
// pago, cuadre de lo que llegó y precio para que quede lo mismo que en la página.

export const CANAL_PEDIDOSYA = "pedidosya";
/** Venta.estadoPago mientras PedidosYa no paga: así no sale como cliente que debe. */
export const POR_LIQUIDAR = "por_liquidar";
/** Pago.medio de lo que se da por cobrado al llegar la liquidación. */
export const MEDIO_PEDIDOSYA = "pedidosya";

const IVA = 0.19;

export type Acuerdo = {
  /** Primer día vendiendo en PedidosYa. */
  inicio: Date | null;
  /** Porcentaje de partida y cuántos meses dura. */
  pctInicial: number | null;
  meses: number | null;
  /** Porcentaje que queda después. */
  pctDespues: number | null;
  /** El porcentaje es "más IVA" (según el contrato). */
  masIva: boolean;
  /** Cobro fijo por pedido, en pesos (0 si no hay). */
  cobroFijo: number;
};

/** Suma meses sin pasarse de mes (31 ene + 1 mes = 28 o 29 feb). */
export function sumarMeses(f: Date, meses: number): Date {
  const ultimo = new Date(f.getFullYear(), f.getMonth() + meses + 1, 0).getDate();
  return new Date(f.getFullYear(), f.getMonth() + meses, Math.min(f.getDate(), ultimo));
}

/** Día en que empieza a correr el segundo porcentaje (null si no se puede saber). */
export function fechaCambio(a: Acuerdo): Date | null {
  if (!a.inicio || a.pctDespues == null || !a.meses || a.meses <= 0) return null;
  return sumarMeses(a.inicio, a.meses);
}

/** Porcentaje que corresponde a una venta de esa fecha (null si falta configurarlo). */
export function porcentajeDe(a: Acuerdo, fecha: Date): number | null {
  const cambio = fechaCambio(a);
  if (cambio && fecha >= cambio) return a.pctDespues;
  return a.pctInicial ?? (cambio ? null : a.pctDespues);
}

export type Desglose = { comision: number; iva: number; fijo: number; cobran: number; queda: number };

/** Cuánto cobran y cuánto queda de una venta. */
export function desglosar(total: number, pct: number, masIva: boolean, fijo = 0): Desglose {
  const comision = Math.round((total * pct) / 100);
  const iva = masIva ? Math.round(comision * IVA) : 0;
  const cobran = comision + iva + fijo;
  return { comision, iva, fijo, cobran, queda: total - cobran };
}

/**
 * Precio para publicar en PedidosYa y que, ya descontada la comisión, quede lo mismo
 * que en la página. Se redondea hacia arriba (de a 10 bajo mil pesos, de a 100 desde mil).
 */
export function precioParaIgualar(precioPagina: number, pct: number, masIva: boolean): number | null {
  const tasa = (pct / 100) * (masIva ? 1 + IVA : 1);
  if (tasa >= 1 || precioPagina <= 0) return null;
  const exacto = precioPagina / (1 - tasa);
  const paso = exacto < 1000 ? 10 : 100;
  return Math.ceil(exacto / paso - 1e-9) * paso;
}

/* ------------------------------- Períodos de pago ------------------------------- */

export const FRECUENCIAS = { semanal: "Cada semana", quincenal: "Cada quincena", mensual: "Cada mes" } as const;
export type Frecuencia = keyof typeof FRECUENCIAS;
export const esFrecuencia = (v: string): v is Frecuencia => v in FRECUENCIAS;

/** Período [desde, hasta] (días completos, ambos incluidos) al que pertenece una fecha. */
export function periodoDe(fecha: Date, frecuencia: Frecuencia): { desde: Date; hasta: Date } {
  const y = fecha.getFullYear(), m = fecha.getMonth(), d = fecha.getDate();
  if (frecuencia === "mensual") return { desde: new Date(y, m, 1), hasta: new Date(y, m + 1, 0) };
  if (frecuencia === "quincenal") {
    return d <= 15 ? { desde: new Date(y, m, 1), hasta: new Date(y, m, 15) } : { desde: new Date(y, m, 16), hasta: new Date(y, m + 1, 0) };
  }
  const lunes = d - ((fecha.getDay() + 6) % 7);
  return { desde: new Date(y, m, lunes), hasta: new Date(y, m, lunes + 6) };
}

export const diaISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "AAAA-MM-DD" a fecha local (null si no es válida). */
export function deISO(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const f = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return diaISO(f) === s.trim() ? f : null;
}

/* --------------------------------- Cuadre del pago --------------------------------- */

/** Diferencias de hasta este monto son redondeo. */
const REDONDEO = 10;

export type EstadoCuadre = "cuadra" | "falta" | "sobra";
export function cuadrarPago(esperado: number, llego: number): { dif: number; estado: EstadoCuadre } {
  const dif = llego - esperado;
  return { dif, estado: Math.abs(dif) <= REDONDEO ? "cuadra" : dif < 0 ? "falta" : "sobra" };
}

/** Lo que de verdad se llevaron, en porcentaje de lo vendido. */
export function porcentajeReal(vendido: number, llego: number): number | null {
  return vendido > 0 ? ((vendido - llego) / vendido) * 100 : null;
}

/**
 * Pasa un pago de PedidosYa a los números de la app:
 *  - `abonos`: cuánto se da por cobrado de cada venta (de la más antigua a la más nueva).
 *  - `gasto`: lo que se quedaron ellos.
 * Siempre abonos − gasto = lo que llegó (hasta el total vendido), así el flujo de Finanzas
 * muestra la plata real. Si falta plata, lo que falta queda sin cobrar en las últimas ventas.
 */
export function repartirPago(
  ventas: { id: string; total: number }[],
  cobran: number,
  llego: number,
): { abonos: { id: string; monto: number }[]; gasto: number } {
  const vendido = ventas.reduce((s, v) => s + v.total, 0);
  if (llego <= 0 || vendido <= 0) return { abonos: [], gasto: 0 };
  const { estado } = cuadrarPago(vendido - cobran, llego);
  // Si cuadra (o llegó de más), todo queda cobrado y el gasto es lo que faltó para el total.
  const cubierto = estado === "falta" ? Math.min(vendido, llego + cobran) : vendido;
  const gasto = Math.max(0, cubierto - llego);
  let resto = cubierto;
  const abonos: { id: string; monto: number }[] = [];
  for (const v of ventas) {
    const monto = Math.min(v.total, resto);
    if (monto > 0) abonos.push({ id: v.id, monto });
    resto -= monto;
  }
  return { abonos, gasto };
}

/* ------------------------------- Costo para el local ------------------------------- */

/** Precio de compra desde cierta cantidad de unidades. */
export type Tramo = { desde: number; precio: number };

/** El precio del tramo de mayor "desde" que alcanza la cantidad (null si no hay ninguno). */
export function precioDeCompra(tramos: Tramo[], cantidad: number): number | null {
  let mejor: Tramo | null = null;
  for (const t of tramos) if (t.desde <= cantidad && (!mejor || t.desde > mejor.desde)) mejor = t;
  return mejor && mejor.precio > 0 ? mejor.precio : null;
}

export type ProductoCosto = {
  id: string;
  sku: string | null;
  tipo: string; // propio | reventa
  costo: number | null; // Producto.costo: lo que se pagó por un producto de reventa
  tramos: Tramo[]; // a cuánto se lo vende la fábrica al local
  componentes: { sku?: string; und: number }[];
};

/**
 * Lo que le cuesta al LOCAL cada unidad en una venta de `cantidad`, o null si falta
 * cargarlo (nunca se inventa). El local es un negocio aparte que le compra a la fábrica:
 * aquí NO va el costo de fabricar. Orden: precio de compra a la fábrica; si es promo o
 * box, la suma de lo que trae; si es de reventa, su costo de compra.
 */
export function costoParaLocal(p: ProductoCosto, porSku: Map<string, ProductoCosto>, cantidad = 1): number | null {
  if (p.tramos.length > 0) return precioDeCompra(p.tramos, cantidad);
  if (p.componentes.length > 0) {
    let suma = 0;
    for (const c of p.componentes) {
      const comp = c.sku ? porSku.get(c.sku) : undefined;
      const unit = comp && comp.componentes.length === 0 ? costoParaLocal(comp, porSku, c.und * cantidad) : null;
      if (unit == null) return null;
      suma += unit * c.und;
    }
    return suma;
  }
  return p.tipo === "reventa" && p.costo != null && p.costo > 0 ? p.costo : null;
}
