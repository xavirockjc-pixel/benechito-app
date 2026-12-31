/** Dónde hay reparto directo y qué días. Funciones puras: las usan la tienda y el servidor. */
import { DIAS_RUTA, rutaDeComuna } from "./sectores";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
/**
 * ¿Las promociones y box pueden ir con reparto? APAGADO: hoy se retiran en el local. Se cambia a
 * `true` solo cuando Javier lo diga. Antes hay que definir desde cuántas se reparten (`minReparto`
 * de cada promoción: hoy es 0, así que una sola alcanzaría para pedir reparto).
 */
export const PROMOS_CON_REPARTO: boolean = false;
export const ZONAS = ["Coronel", "Lota", "San Pedro"] as const;

/** Días de reparto de una comuna, o null si no hay reparto directo ahí. */
export function diasDe(comuna: string | null | undefined): number[] | null {
  return DIAS_RUTA[rutaDeComuna(comuna).clave] ?? null;
}
/** "lunes y jueves" */
export const diasEnPalabras = (dias: number[]) => dias.map((d) => DIAS[d]).join(" y ");

// Feriados en que no se trabaja: no se ofrecen como día de reparto.
export const FERIADOS = ["01-01", "05-01", "09-18", "09-19", "12-25"];

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Las próximas fechas de reparto (AAAA-MM-DD), desde mañana. */
export function proximasFechas(dias: number[], cuantas: number, desde = new Date()): string[] {
  const r: string[] = [];
  const d = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + 1);
  for (let i = 0; i < 60 && r.length < cuantas; i++, d.setDate(d.getDate() + 1)) if (dias.includes(d.getDay()) && !FERIADOS.includes(iso(d).slice(5))) r.push(iso(d));
  return r;
}
/** "viernes 2 de enero" */
export const fechaEnPalabras = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" }).replace(",", "");

/** El mensaje que avisa el día de reparto. */
export const mensajeDia = (o: { nombre: string; sector: string; fecha: string }) =>
  `Hola${o.nombre ? ` ${o.nombre}` : ""}, te escribimos de Benechito. El ${fechaEnPalabras(o.fecha)} andaremos por ${o.sector} y te llevamos tu pedido. ¿Nos confirmas que te acomoda?`;

/** Los días de cada sector, para mostrarlos en la tienda. */
export const DIAS_REPARTO = ZONAS.map((zona) => ({ zona, dias: diasEnPalabras(diasDe(zona) ?? []) }));
