// Pedidos de reparto que llegan por WhatsApp y Javier marca con la palabra clave
// "lo agendo" (en su propia respuesta al cliente). n8n junta los últimos mensajes
// del chat y los manda a /api/reparto/whatsapp; aquí se sacan los datos con reglas
// simples (sin IA, sin costo): sector/ruta, cantidades, fecha y ubicación.

import { RUTAS, DIAS_RUTA, rutaDeComuna, claveSector, etiquetaSector } from "./sectores";
import { extraerCoords, extraerMapsUrl } from "./reparto";

export type MensajeChat = { de: "cliente" | "yo"; texto: string; t?: number };

export type LineaCantidad = { producto: string; cantidad: number; unidades: number | null; texto: string };

export type PedidoWhatsapp = {
  sector: string | null;
  ruta: string | null; // label de la ruta (Lota, Coronel, San Pedro…)
  rutaClave: string | null;
  cantidades: LineaCantidad[];
  totalUnidades: number | null;
  fecha: string; // YYYY-MM-DD (hora Chile)
  fechaElegida: boolean; // true si salió del chat ("el jueves", "mañana", "24/12")
  lat: number | null;
  lng: number | null;
  mapsUrl: string | null;
  resumen: string; // texto corto para la lista de pendientes
};

/** Normaliza para buscar: minúsculas, sin acentos, espacios simples. */
export const norm = (s: string) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

/** ¿El texto trae la palabra clave? Acepta "lo agendo", "Lo agendó", "lo agendamos". */
export function traePalabraClave(texto: string, clave = "lo agendo"): boolean {
  const t = norm(texto);
  const k = norm(clave);
  if (t.includes(k)) return true;
  return k === "lo agendo" && /\blo agendamos\b/.test(t);
}

// Comunas y sectores que la gente escribe y que no están (o están distinto) en RUTAS.
const SECTORES_EXTRA: { claves: string[]; comuna: string }[] = [
  { claves: ["conce", "concepcion", "ccp"], comuna: "Concepción" },
  { claves: ["hualqui"], comuna: "Hualqui" },
  { claves: ["tome"], comuna: "Tomé" },
  { claves: ["arauco"], comuna: "Arauco" },
  { claves: ["curanilahue"], comuna: "Curanilahue" },
  { claves: ["florida"], comuna: "Florida" },
  { claves: ["schwager"], comuna: "Coronel" },
  { claves: ["lagunillas"], comuna: "Coronel" },
  { claves: ["villa mora"], comuna: "Coronel" },
  { claves: ["candelaria"], comuna: "San Pedro de la Paz" },
  { claves: ["boca sur"], comuna: "San Pedro de la Paz" },
  { claves: ["huertos familiares"], comuna: "San Pedro de la Paz" },
];

/** Busca la comuna/sector nombrado en el texto. Devuelve la etiqueta tal como conviene mostrarla. */
export function detectarSector(texto: string): string | null {
  const t = ` ${norm(texto).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ")} `;
  const candidatos: { comuna: string; pos: number; largo: number }[] = [];
  const probar = (clave: string, comuna: string) => {
    const k = ` ${clave} `;
    const pos = t.lastIndexOf(k); // la última mención suele ser la que vale
    if (pos >= 0) candidatos.push({ comuna, pos, largo: clave.length });
  };
  for (const r of RUTAS) for (const c of r.comunas) probar(c, etiquetaSector(c));
  for (const s of SECTORES_EXTRA) for (const c of s.claves) probar(c, s.comuna);
  if (!candidatos.length) return null;
  // Prefiere la mención más reciente; a igual posición, la más específica (más larga).
  candidatos.sort((a, b) => b.pos - a.pos || b.largo - a.largo);
  return candidatos[0].comuna;
}

// Productos Benechito y cuántas unidades trae una bolsa.
const PRODUCTOS: { re: RegExp; nombre: string; porBolsa: number | null }[] = [
  { re: /^(tu y yo|tuyyo|tu yo|tuyo|tu&yo)/, nombre: "Tú y Yo", porBolsa: 50 },
  { re: /^(paletas? de leche|paletas? leche)/, nombre: "Paleta de leche", porBolsa: 50 },
  { re: /^(paletas? de agua|paletas? agua)/, nombre: "Paleta de agua", porBolsa: 50 },
  { re: /^(paletas?)/, nombre: "Paleta", porBolsa: 50 },
  { re: /^(postres?|potes?)/, nombre: "Postre 500 ml", porBolsa: null },
  { re: /^(bachas?|baldes?)/, nombre: "Bacha 5 L", porBolsa: null },
  { re: /^(trufas?)/, nombre: "Trufa", porBolsa: null },
  { re: /^(cuchuflis?)/, nombre: "Cuchuflí", porBolsa: null },
  { re: /^(helados?|unidades|unid|u\b)/, nombre: "Helados", porBolsa: null },
];

const NUM_PALABRA: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8,
  nueve: 9, diez: 10, quince: 15, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, cien: 100,
};

/**
 * Saca cantidades del texto del cliente: "50 tú y yo", "2 bolsas de paletas de agua",
 * "una bacha", "100 helados". Una bolsa = 50 unidades (Tú y Yo y paletas).
 */
export function extraerCantidades(texto: string): LineaCantidad[] {
  const t = norm(texto).replace(/[^a-z0-9&.,\s]/g, " ").replace(/\s+/g, " ");
  const out: LineaCantidad[] = [];
  const re = /\b(\d{1,4}|un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte|treinta|cuarenta|cincuenta|cien)\s+(bolsas?\s+(?:de\s+)?)?([a-z&][a-z& ]{1,30})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    const n = /^\d/.test(m[1]) ? parseInt(m[1], 10) : NUM_PALABRA[m[1]];
    if (!n) continue;
    const bolsa = !!m[2];
    const resto = m[3].trim().replace(/^(de|del|los|las)\s+/, "");
    const prod = PRODUCTOS.find((p) => p.re.test(resto));
    if (!prod) {
      // "2 bolsas" sin producto: se guarda igual, sin saber de qué.
      if (bolsa) out.push({ producto: "Bolsa (sin especificar)", cantidad: n, unidades: n * 50, texto: `${n} ${n === 1 ? "bolsa" : "bolsas"}` });
      continue;
    }
    // Evita leer horas o montos como cantidad ("a las 5", "15 mil")
    if (/^(mil|lucas?|pesos)/.test(resto)) continue;
    const unidades = bolsa ? (prod.porBolsa ? n * prod.porBolsa : null) : n;
    const texto = bolsa ? `${n} ${n === 1 ? "bolsa" : "bolsas"} de ${prod.nombre}` : `${n} ${prod.nombre}`;
    out.push({ producto: prod.nombre, cantidad: n, unidades, texto });
  }
  // Une repetidos (el cliente suele repetir el pedido): se queda con la última mención por producto.
  const porProducto = new Map<string, LineaCantidad>();
  for (const l of out) porProducto.set(l.producto, l);
  return [...porProducto.values()];
}

const DIAS: Record<string, number> = {
  domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6,
};

/** Fecha de hoy en Chile como YYYY-MM-DD. */
export function hoyChile(ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

function sumarDias(ymd: string, dias: number): string {
  const d = new Date(ymd + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function diaSemana(ymd: string): number {
  return new Date(ymd + "T12:00:00Z").getUTCDay();
}

/** Próximo día (desde hoy, incluido si `incluirHoy`) que cae en alguno de `dias`. */
function proximoDia(hoy: string, dias: number[], incluirHoy: boolean): string {
  for (let i = incluirHoy ? 0 : 1; i <= 7; i++) {
    const f = sumarDias(hoy, i);
    if (dias.includes(diaSemana(f))) return f;
  }
  return hoy;
}

/**
 * Fecha pedida en el chat: "hoy", "mañana", "pasado mañana", "el jueves", "24/12".
 * Mira primero la frase de Javier ("lo agendo para el jueves") y luego el chat.
 */
export function extraerFecha(textos: string[], hoy = hoyChile()): string | null {
  for (const texto of textos) {
    const t = norm(texto);
    if (/\bpasado manana\b/.test(t)) return sumarDias(hoy, 2);
    const fm = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
    if (fm) {
      const d = parseInt(fm[1], 10), mo = parseInt(fm[2], 10);
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
        let y = parseInt(hoy.slice(0, 4), 10);
        if (fm[3]) y = fm[3].length === 2 ? 2000 + parseInt(fm[3], 10) : parseInt(fm[3], 10);
        let f = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        if (!fm[3] && f < hoy) f = `${y + 1}${f.slice(4)}`; // "05/01" en diciembre = enero que viene
        return f;
      }
    }
    for (const [nombre, n] of Object.entries(DIAS)) {
      if (new RegExp(`\\b${nombre}\\b`).test(t)) return proximoDia(hoy, [n], false);
    }
    if (/\bmanana\b/.test(t) && !/\b(en|por|de|esta|la) manana\b/.test(t)) return sumarDias(hoy, 1);
    if (/\bhoy\b/.test(t)) return hoy;
  }
  return null;
}

/** Arma el pedido completo a partir de los mensajes del chat. */
export function analizarChat(
  mensajes: MensajeChat[],
  textoClave: string,
  opciones: { sectorConocido?: string | null; hoy?: string } = {},
): PedidoWhatsapp {
  const hoy = opciones.hoy ?? hoyChile();
  const delCliente = mensajes.filter((m) => m.de === "cliente").map((m) => m.texto).filter(Boolean);
  const todo = mensajes.map((m) => m.texto).join("\n");
  const textoCliente = delCliente.join("\n");

  const sector = detectarSector(textoClave) ?? detectarSector(todo) ?? opciones.sectorConocido ?? null;
  const ruta = sector ? rutaDeComuna(sector) : null;

  // Cantidades: primero lo que escribió el cliente; si no hay, lo que confirmó Javier.
  let cantidades = extraerCantidades(textoCliente);
  if (!cantidades.length) cantidades = extraerCantidades(textoClave);
  const conUnidades = cantidades.filter((c) => c.unidades != null);
  const totalUnidades = conUnidades.length ? conUnidades.reduce((s, c) => s + (c.unidades ?? 0), 0) : null;

  // Fecha: lo que dijo Javier al agendar manda; si no, lo del chat (más nuevo primero);
  // si no, el próximo día fijo de esa ruta (desde mañana); si la ruta no tiene día fijo, hoy (queda por juntar).
  const textosFecha = [textoClave, ...[...mensajes].reverse().map((m) => m.texto)];
  let fecha = extraerFecha(textosFecha, hoy);
  const fechaElegida = !!fecha;
  if (!fecha) {
    const dias = ruta ? DIAS_RUTA[ruta.clave] : undefined;
    fecha = dias?.length ? proximoDia(hoy, dias, false) : hoy;
  }

  // Ubicación: el último link/coordenada que mandó el cliente.
  let lat: number | null = null, lng: number | null = null, mapsUrl: string | null = null;
  for (const t of [...delCliente].reverse()) {
    const c = extraerCoords(t);
    const u = extraerMapsUrl(t);
    if (c || u) { lat = c?.lat ?? null; lng = c?.lng ?? null; mapsUrl = u; break; }
  }

  const partes: string[] = [];
  if (cantidades.length) partes.push(cantidades.map((c) => `${c.texto}${c.unidades && c.unidades !== c.cantidad ? ` (${c.unidades} u)` : ""}`).join(", "));
  else partes.push("(cantidad por confirmar)");
  const resumen = `📲 ${partes.join(" · ")}`;

  return {
    sector,
    ruta: ruta?.label ?? null,
    rutaClave: ruta?.clave ? claveSector(ruta.clave) : null,
    cantidades,
    totalUnidades,
    fecha,
    fechaElegida,
    lat, lng, mapsUrl,
    resumen,
  };
}

/** Últimos 9 dígitos de un teléfono chileno, para comparar números escritos distinto. */
export const cola9 = (tel?: string | null) => (tel ?? "").replace(/\D/g, "").slice(-9);
