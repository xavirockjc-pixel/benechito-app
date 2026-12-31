/** Qué día se retira o se reparte un pedido, y lo que se le escribe al cliente. Funciones puras. */
import { HORARIO } from "./demora-pedido";
import { FERIADOS, diasDe, fechaEnPalabras, iso, proximasFechas } from "./reparto-zona";

const min = (h: string) => { const m = /^(\d{2}):(\d{2})$/.exec(h); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : -1; };
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const deFecha = (f: string) => (/^\d{4}-\d{2}-\d{2}$/.test(f) ? new Date(`${f}T00:00:00`) : null);

/** A qué hora abre y cierra el local ese día, o null si no abre. */
export function abreEl(fecha: string): { desde: string; hasta: string } | null {
  const d = deFecha(fecha), h = d && !isNaN(d.getTime()) && !FERIADOS.includes(fecha.slice(5)) ? HORARIO[d.getDay()] : undefined;
  return h ? { desde: hhmm(h[0]), hasta: hhmm(h[1]) } : null;
}

/** Los próximos días en que el local abre. Hoy cuenta si le queda más de una hora abierto. */
export function proximosDiasLocal(cuantos: number, ahora = new Date()): string[] {
  const r: string[] = [], d = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  for (let i = 0; i < 30 && r.length < cuantos; i++, d.setDate(d.getDate() + 1)) {
    const h = abreEl(iso(d));
    if (h && (i > 0 || ahora.getHours() * 60 + ahora.getMinutes() < min(h.hasta) - 60)) r.push(iso(d));
  }
  return r;
}

/** Los días que se ofrecen: los de su sector si es reparto, o los que abre el local si lo retira. */
export const opcionesDia = (reparto: boolean, comuna: string | null | undefined, ahora = new Date()): string[] =>
  reparto ? proximasFechas(diasDe(comuna) ?? [], 3, ahora) : proximosDiasLocal(3, ahora);

/** El momento que se guarda, o null si ese día u hora no sirve. El reparto no lleva hora. */
export function momento(reparto: boolean, fecha: string, hora: string, ahora = new Date()): Date | null {
  const d = deFecha(fecha);
  if (!d || isNaN(d.getTime()) || iso(d) !== fecha || fecha < iso(ahora)) return null;
  if (reparto) return new Date(`${fecha}T12:00:00`);
  const h = abreEl(fecha), m = min(hora);
  if (!h || m < min(h.desde) || m > min(h.hasta)) return null;
  const r = new Date(`${fecha}T${hora}:00`);
  return r.getTime() < ahora.getTime() - 15 * 60_000 ? null : r;
}

const hola = (n: string) => `Hola${n ? ` ${n}` : ""}, te escribimos de Benechito.`;
export const mensajeRetiro = (o: { nombre: string; fecha: string; hora: string; lugar: string }) =>
  `${hola(o.nombre)} Te esperamos el ${fechaEnPalabras(o.fecha)} a las ${o.hora} para que retires tu pedido en ${o.lugar}. Si no puedes ese día, responde este mensaje.`;
export const mensajeElige = (o: { nombre: string; reparto: boolean; enlace: string }) =>
  `${hola(o.nombre)} ${o.reparto ? "Elige aquí qué día te llevamos tu pedido" : "Elige aquí qué día vienes a buscar tu pedido"}: ${o.enlace}`;
export const mensajeElegido = (o: { nombre: string; reparto: boolean; fecha: string; hora: string }) =>
  `${hola(o.nombre)} Listo, ${o.reparto ? `te llevamos tu pedido el ${fechaEnPalabras(o.fecha)}` : `te esperamos el ${fechaEnPalabras(o.fecha)} a las ${o.hora}`}. Te lo recordamos un día antes.`;
export const mensajeManana = (o: { nombre: string; reparto: boolean; fecha: string; hora: string }) =>
  `Hola${o.nombre ? ` ${o.nombre}` : ""}, mañana ${fechaEnPalabras(o.fecha)} ${o.reparto ? "te llevamos tu pedido de Benechito" : `te esperamos a las ${o.hora} para que retires tu pedido de Benechito`}. Si no puedes, responde este mensaje.`;

/** "sábado 2" */
export const diaCorto = (d: Date) => d.toLocaleDateString("es-CL", { weekday: "long", day: "numeric" }).replace(",", "");
export const horaDe = (d: Date) => hhmm(d.getHours() * 60 + d.getMinutes());
/** "hoy jueves 31, 16:40" */
export function llegoEl(d: Date, ahora = new Date()): string {
  const dias = Math.round((new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
  const dia = dias > 6 ? d.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" }).replace(",", "") : diaCorto(d);
  return `${dias === 0 ? "hoy " : dias === 1 ? "ayer " : "el "}${dia}, ${horaDe(d)}`;
}
/** "9 1234 5678" */
export const telefonoBonito = (t: string) => { const n = t.replace(/\D/g, "").slice(-9); return n.length === 9 ? `${n[0]} ${n.slice(1, 5)} ${n.slice(5)}` : t; };
export const fechaDeHoy = () => iso(new Date());
