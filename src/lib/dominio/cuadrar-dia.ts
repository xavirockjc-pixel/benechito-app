/**
 * Cuadrar el día en la Caja: encontrar qué venta no se anotó o quedó con el pago cambiado.
 * Funciones puras. Nunca deciden solas: proponen, y la persona confirma.
 */

export const MEDIOS_CUADRE = [["efectivo", "Efectivo"], ["debito", "Débito"], ["transferencia", "Transferencia"]] as const;
export const medioTxt = (m: string) => (MEDIOS_CUADRE.find(([k]) => k === m)?.[1] ?? m).toLowerCase();

export type VentaDia = {
  id: string; hora: string; total: number;
  /** Cómo se pagó, contando el cambio que esté marcado. `antes` es lo que dice la venta todavía. */
  medio: string; antes?: string;
  items: { id: string | null; nombre: string; n: number }[];
  /** Se agregó después con "lo que faltó" o desde un apunte. */
  faltaba: boolean;
  /** Tiene un solo pago: se puede marcar otro medio. */
  unPago: boolean;
};
export type Apunte = { id: string; tipo: "raya" | "nota"; productoId: string | null; texto: string | null; hora: string; noEs: string[] };
type Linea = { id: string; n: number };

/* ------------------------------ Que no se dupliquen ------------------------------ */

const MIN = 60_000, ANTES = 5, DESPUES = 20;
const entre = (apunte: string, otra: string, antes: number, despues: number) => {
  const d = (new Date(otra).getTime() - new Date(apunte).getTime()) / MIN;
  return d >= -antes && d <= despues;
};
/** La persona dijo que es otra venta: no se vuelve a cruzar con ninguna. */
export const ES_OTRA = "otra";
export type Cruce = { apuntes: Apunte[]; ventaId: string };

/**
 * Apuntes que son lo mismo que una venta ya hecha (hasta 20 minutos después). Una raya y una nota nunca se cruzan: son dos ventas.
 * Cada venta sirve para un solo apunte. `usadas` son las que ya se dieron por iguales o nacieron de un apunte.
 */
export function cruces(apuntes: Apunte[], ventas: VentaDia[], usadas: Iterable<string>, leer: (texto: string) => Linea[]): Cruce[] {
  const out: Cruce[] = [], tomadas = new Set(usadas), ya = new Set<string>();
  const libres = apuntes.filter((a) => !a.noEs.includes(ES_OTRA)), rayas = libres.filter((a) => a.tipo === "raya"), notas = libres.filter((a) => a.tipo === "nota");
  const vs = ventas.filter((v) => !tomadas.has(v.id)).sort((a, b) => a.hora.localeCompare(b.hora));
  const lineas = new Map(notas.map((n) => [n.id, leer(n.texto ?? "")]));
  for (const x of notas) {
    const q = lineas.get(x.id)!;
    if (q.length === 0) continue;
    const v = vs.find((y) => !tomadas.has(y.id) && !x.noEs.includes(y.id) && entre(x.hora, y.hora, ANTES, DESPUES) && q.every((l) => y.items.some((i) => i.id === l.id && i.n >= l.n)));
    if (v) { tomadas.add(v.id); ya.add(x.id); out.push({ apuntes: [x], ventaId: v.id }); }
  }
  for (const v of vs) {
    if (tomadas.has(v.id)) continue;
    const de = v.items.flatMap((i) => {
      const rs = rayas.filter((r) => r.productoId === i.id && !ya.has(r.id) && !r.noEs.includes(v.id) && entre(r.hora, v.hora, ANTES, DESPUES)).slice(-i.n);
      return rs.length === i.n ? rs : [];
    });
    if (de.length > 0) { tomadas.add(v.id); de.forEach((r) => ya.add(r.id)); out.push({ apuntes: de, ventaId: v.id }); }
  }
  return out;
}

/** Lo que de verdad falta en las ventas, y lo que ya está. No se pregunta: lo que ya está se puede revisar y devolver. */
export function separar(apuntes: Apunte[], ventas: VentaDia[], usadas: Iterable<string>, leer: (texto: string) => Linea[]): { faltan: Apunte[]; yaEstan: Cruce[] } {
  const yaEstan = cruces(apuntes, ventas, usadas, leer), en = new Set(yaEstan.flatMap((c) => c.apuntes.map((a) => a.id)));
  return { faltan: apuntes.filter((a) => !en.has(a.id)), yaEstan };
}

const MISMO_CLIENTE = 45_000;
/** Lo que valen las rayas de un producto: las seguidas son de un mismo cliente y llevan su precio por cantidad; las sueltas van una a una. */
export function montoRayas(rayas: Apunte[], precio: (n: number) => number): number {
  let total = 0, van = 0, ultima = -Infinity;
  for (const r of rayas) {
    const t = new Date(r.hora).getTime();
    if (van > 0 && t - ultima > MISMO_CLIENTE) { total += precio(van); van = 0; }
    van++; ultima = t;
  }
  return total + precio(van);
}

/** Las rayas juntas por producto, en el orden en que aparecen. */
export function porProducto(rayas: Apunte[]): { id: string; rayas: Apunte[] }[] {
  const m = new Map<string, Apunte[]>();
  for (const r of rayas) if (r.productoId) m.set(r.productoId, [...(m.get(r.productoId) ?? []), r]);
  return [...m].map(([id, rs]) => ({ id, rayas: rs.sort((a, b) => a.hora.localeCompare(b.hora)) }));
}

/* ------------------------------------- Plata ------------------------------------- */

/** La máquina no calza con el débito anotado: ventas de justo ese monto que pudieron quedar con el otro medio. */
export function pagoCambiado(difMaquina: number, ventas: VentaDia[]): { de: string; a: string; ventas: VentaDia[] } {
  const de = difMaquina > 0 ? "efectivo" : "debito", a = difMaquina > 0 ? "debito" : "efectivo";
  return { de, a, ventas: difMaquina === 0 ? [] : ventas.filter((v) => v.unPago && v.medio === de && v.total === Math.abs(difMaquina)).slice(0, 4) };
}

/* ------------------------------------- Conteo ------------------------------------- */

/** Lo contado de un producto que por dentro son varios (el Tú y Yo): los demás se quedan con lo suyo y el primero con el resto. */
export function repartirConteo(hay: { id: string; cantidad: number }[], n: number): { id: string; cantidad: number }[] {
  let queda = n;
  const otros = hay.slice(1).map((h) => { const c = Math.min(queda, Math.max(0, h.cantidad)); queda -= c; return { id: h.id, cantidad: c }; });
  return hay.length === 0 ? [] : [{ id: hay[0].id, cantidad: queda }, ...otros];
}

/* -------------------------------------- Voz -------------------------------------- */

/**
 * Lo que se va oyendo en el local. Solo se apunta lo que va después de "venta", hasta "suma", "listo" o la venta
 * que sigue. Lo demás (la conversación con el cliente) se descarta y no se guarda en ninguna parte.
 */
export class OidoVentas {
  private abierta: string | null = null;
  /** Hay una venta empezada que todavía no termina. */
  get esperando() { return this.abierta !== null; }
  oir(texto: string): string[] {
    const listas: string[] = [];
    for (const t of texto.split(/\s+/)) {
      const w = t.toLowerCase().replace(/[^a-zñáéíóú]/g, "");
      if (w === "venta" || w === "ventas") { listas.push(...this.cerrar()); this.abierta = ""; }
      else if (w === "suma" || w === "listo") listas.push(...this.cerrar());
      else if (this.abierta !== null) this.abierta += ` ${t}`;
    }
    return listas;
  }
  cerrar(): string[] {
    const t = (this.abierta ?? "").replace(/\s+/g, " ").replace(/^[\s,.:;]+|[\s,.:;]+$/g, "");
    this.abierta = null;
    return t ? [t] : [];
  }
}

/* ------------------------------------ Apuntes ------------------------------------ */

export const CLAVE_APUNTE = /^a[a-z0-9]{12,40}$/;
export const claveApunte = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12).padEnd(10, "0")}`;
