// Lo que se dicta en la Caja. Funciones puras, sin dependencias de pantalla.
//   "dos paletas de leche tres trufas y una bebida" → tres líneas de la venta
//   "bebida cola 350 a mil doscientos, hay 24"      → un producto nuevo
// Nunca se elige a ciegas: si calzan varios productos se pregunta cuál, y si no calza ninguno se dice.
import { SECCIONES_PRODUCTO, normal, seccionPorNombre } from "./secciones-local";

export type ProdDictado = { id: string; nombre: string };
export type Dictado = {
  lineas: { id: string; nombre: string; n: number }[];
  dudas: { texto: string; n: number; opciones: ProdDictado[] }[];
  faltan: string[];
};

const NUM: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
  trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21,
  veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28,
  veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100,
  ...Object.fromEntries(["dos", "tres", "cuatro", "quin", "seis", "sete", "ocho", "nove"].flatMap((r, i) => ["os", "as"].map((f) => [`${r}${r === "quin" ? "ient" : "cient"}${f}`, [200, 300, 400, 500, 600, 700, 800, 900][i]]))),
};
const UNIDAD = new Set(["ml", "cc", "l", "lt", "litro", "litros", "g", "gr", "grs", "gramos", "kg", "kilo", "kilos"]);

/** Una palabra dictada: su texto tal cual, su forma para comparar y, si es número, cuánto vale. */
type Pal = { t: string; w: string; n: number | null; pesos?: boolean };

function palabras(texto: string): Pal[] {
  const crudas = texto
    .replace(/(\d)\.(\d{3})(?!\d)/g, "$1$2") // 1.200 → 1200
    .replace(/(\d)[.,](\d)/g, "$1p$2") // 1,5 → 1p5
    .replace(/\blitro y medio\b/gi, "1p5 litros")
    .replace(/\$\s*(\d+)/g, "$1 pesos")
    .replace(/(\d)(ml|cc|lt|l|gr|g|kg)\b/gi, "$1 $2")
    .split(/[\s,;:¿?¡!()"“”]+/).map((t) => ({ t: t.replace(/\.+$/, ""), w: normal(t).replace(/ /g, "") })).filter((x) => x.w);
  const out: Pal[] = [];
  for (let i = 0; i < crudas.length; i++) {
    const { t, w } = crudas[i];
    if (w === "media" && crudas[i + 1]?.w === "docena") { out.push({ t: "6", w: "6", n: 6 }); i++; continue; }
    const deLetras = w in NUM || w === "mil" || /^docenas?$/.test(w);
    if (!/^\d+$/.test(w) && !deLetras) { out.push({ t, w, n: null }); continue; }
    let n = w === "mil" ? 1000 : /^docena/.test(w) ? 12 : NUM[w] ?? Number(w), ultimo = i, enLetras = deLetras;
    // Se juntan solo los que forman un número: "doscientos cincuenta y tres", nunca "siete dos".
    for (let j = i + 1; j < crudas.length; j++) {
      const k = crudas[j].w === "y" ? j + 1 : j, s = crudas[k]?.w;
      if (s == null) break;
      if (k === j && s === "mil" && n < 1000) { n *= 1000; enLetras = true; ultimo = j; continue; }
      if (k === j && /^docenas?$/.test(s)) { n *= 12; ultimo = j; continue; }
      const v = NUM[s] ?? (/^\d+$/.test(s) ? Number(s) : 0);
      const cabe = v > 0 && n >= 20 && n % 10 ** String(v).length === 0;
      if (!cabe || !enLetras || (k > j && !(v < 10 && n % 100 >= 30))) break;
      n += v; ultimo = k; j = k;
    }
    const solo = ultimo === i;
    out.push({ t: solo && /^\d+$/.test(w) ? t : String(n), w: String(n), n });
    i = ultimo;
  }
  return out;
}

const RESTAR = new Set(["quita", "quitar", "quitame", "saca", "sacar", "sacame", "resta", "restar", "menos", "elimina", "borra", "borrar"]);
const SEPARA = new Set(["y", "mas", "ademas", "tambien", "luego", "despues"]);
const RELLENO = new Set([
  "de", "del", "el", "la", "los", "las", "unos", "unas", "con", "por", "favor", "en", "al", "a", "otra", "otro", "quiero", "dame", "lleva", "llevan",
  "agrega", "agregar", "agregame", "suma", "sumar", "pon", "poner", "ponme", "vende", "vender", "vendi", "cobra", "cobrar", "unidad", "unidades",
]);

/** Singular aproximado: trufas → trufa, postres → postre, tú y yos → tú y yo. */
const raiz = (w: string) => (w.length > 3 ? w.replace(/(?<=[lnrdz])es$/, "").replace(/s$/, "") : w);
const calza = (a: string, b: string) => {
  const x = raiz(a), y = raiz(b);
  return x === y || (x.length >= 5 && y.length >= 5 && !/\d/.test(x + y) && (x.startsWith(y) || y.startsWith(x)));
};

/** Los nombres con "y" adentro ("tú y yo") van pegados, para no partirlos al separar. */
const pegar = (s: string, pares: Set<string>) => [...pares].reduce((r, p) => r.replaceAll(` ${p} `, ` ${p.replaceAll(" ", "")} `), ` ${s} `).trim();
const paresDe = (nombre: string) => normal(nombre).match(/\b[a-z]+ y [a-z]+\b/g) ?? [];

export function interpretarVenta(texto: string, productos: ProdDictado[]): Dictado {
  const pares = new Set(productos.flatMap((p) => paresDe(p.nombre)));
  const prods = productos.map((p) => ({
    ...p, pal: pegar(palabras(p.nombre.replaceAll("·", " ")).map((x) => x.w).join(" "), pares).split(" ").filter((w) => w && !RELLENO.has(w) && !UNIDAD.has(w)),
  }));
  const oido = palabras(texto);
  const junto = pegar(oido.map((x) => x.w).join(" "), pares).split(" ").filter(Boolean);
  const esNum = (w: string) => /^\d+$/.test(w);

  type Orden = { n: number | null; pal: string[]; resta: boolean };
  const ordenes: Orden[] = [];
  let o: Orden = { n: null, pal: [], resta: false };
  const cerrar = () => { if (o.pal.length) ordenes.push(o); o = { n: null, pal: [], resta: false }; };
  junto.forEach((w, i) => {
    const sig = junto[i + 1];
    if (SEPARA.has(w)) return cerrar();
    if (RESTAR.has(w)) { cerrar(); o.resta = true; return; }
    if (RELLENO.has(w)) return;
    if (!esNum(w)) { if (!UNIDAD.has(w)) o.pal.push(w); return; }
    // ¿El número es parte del nombre ("promo 7", "cola 350") o la cantidad de lo que sigue?
    const delNombre = o.pal.length > 0 && ((sig && UNIDAD.has(sig)) || prods.some((p) => p.pal.includes(w) && o.pal.every((x) => p.pal.some((y) => calza(x, y)))));
    if (delNombre) { o.pal.push(w); return; }
    if (o.pal.length > 0) {
      if (o.n == null && (!sig || SEPARA.has(sig))) { o.n = Number(w); return cerrar(); } // "trufas tres"
      cerrar();
    }
    if (o.n == null) o.n = Number(w); else o.pal.push(w);
  });
  cerrar();

  const r: Dictado = { lineas: [], dudas: [], faltan: [] };
  for (const { n, pal, resta } of ordenes) {
    const cuantos = Math.min(Math.max(n ?? 1, 0), 100_000) * (resta ? -1 : 1);
    if (cuantos === 0) continue;
    const puntos = prods.map((p) => {
      const dichas = pal.filter((w) => p.pal.some((x) => calza(w, x))).length;
      return { p, dichas: dichas / pal.length, nombre: p.pal.filter((x) => pal.some((w) => calza(w, x))).length / (p.pal.length || 1) };
    });
    const todas = puntos.filter((x) => x.dichas === 1).sort((a, b) => b.nombre - a.nombre);
    const corto = ({ id, nombre }: ProdDictado): ProdDictado => ({ id, nombre });
    const exactas = todas.filter((x) => x.nombre === 1);
    const elegido = exactas.length === 1 ? exactas[0] : todas.length === 1 ? todas[0] : null;
    const texto = pal.map((w) => [...pares].find((p) => p.replaceAll(" ", "") === w) ?? w).join(" ");
    if (elegido) {
      const ya = r.lineas.find((l) => l.id === elegido.p.id);
      if (ya) ya.n += cuantos; else r.lineas.push({ ...corto(elegido.p), n: cuantos });
      continue;
    }
    // Varias calzan, o ninguna del todo pero algunas se parecen: que elija la persona.
    const cerca = todas.length ? todas : puntos.filter((x) => x.dichas >= 0.5 && x.nombre > 0).sort((a, b) => b.dichas - a.dichas || b.nombre - a.nombre);
    if (cerca.length) r.dudas.push({ texto, n: cuantos, opciones: cerca.slice(0, 6).map((x) => corto(x.p)) });
    else r.faltan.push(texto);
  }
  r.lineas = r.lineas.filter((l) => l.n !== 0);
  return r;
}

export type ProductoDictado = { nombre?: string; precio?: number; stock?: number; seccion?: string };

/** "bebida cola 350 a 1200 pesos, llegaron 24, en bebidas" → nombre, precio, cuántos hay y sección. */
export function leerProducto(texto: string): ProductoDictado {
  const p = palabras(texto), usada = p.map(() => false), r: ProductoDictado = {};
  const usar = (...is: number[]) => is.forEach((i) => { if (i >= 0 && i < p.length) usada[i] = true; });
  const es = (i: number, re: RegExp) => Boolean(p[i] && re.test(p[i].w));
  const libre = (i: number) => p[i]?.n != null && !usada[i] && !UNIDAD.has(p[i + 1]?.w ?? "");
  const PRECIO = /^(precio|vale|valen|cuesta|cuestan|valor|vendo|venta)$/, HAY = /^(hay|tengo|tenemos|llego|llegaron|queda|quedan|stock|son|cantidad)$/;

  p.forEach((x, i) => {
    if (x.n == null || r.precio != null) return;
    if (es(i + 1, /^pesos?$/)) r.precio = x.n; else if (es(i + 1, /^lucas?$/)) r.precio = x.n * 1000; else return;
    usar(i, i + 1); for (let j = i - 1; es(j, PRECIO) || es(j, /^(a|en|de|por)$/); j--) usar(j);
  });
  p.forEach((x, i) => {
    if (!libre(i)) return;
    if (r.stock == null && es(i + 1, /^unidad(es)?$/)) { r.stock = x.n!; usar(i, i + 1); if (es(i - 1, HAY)) usar(i - 1); }
    else if (r.stock == null && es(i - 1, HAY)) { r.stock = x.n!; usar(i, i - 1); }
    else if (r.precio == null && (es(i - 1, PRECIO) || (es(i - 1, /^(a|en|de|por)$/) && es(i - 2, PRECIO)))) { r.precio = x.n!; usar(i, i - 1); if (es(i - 2, PRECIO)) usar(i - 2); }
    else if (r.precio == null && es(i - 1, /^a$/)) { r.precio = x.n!; usar(i, i - 1); }
  });
  // "en abarrotes", "sección bebidas"
  for (let i = 1; i < p.length; i++) {
    const s = SECCIONES_PRODUCTO.find((x) => normal(x.nombre) === p[i].w || raiz(normal(x.nombre)) === p[i].w);
    if (s && !usada[i] && es(i - 1, /^(en|seccion|la)$/)) { r.seccion = s.id; usar(i); for (let j = i - 1; es(j, /^(en|la|seccion)$/); j--) usar(j); break; }
  }
  const nombre = p.filter((_, i) => !usada[i]).map((x) => x.t.replace(/(\d)p(\d)/, "$1.$2")).join(" ")
    .replace(/^(?:(?:agrega|agregar|agregame|crea|crear|pon|nuevo|producto|un|una|el|la)\s+)+/i, "").replace(/^(?:y|e|con|de|a|en|que|hay)$/i, "").replace(/(?:\s+(?:y|e|con|de|a|en|que|hay|cada(?:\s+(?:uno|una|1))?))+$/i, "").trim();
  if (nombre) { r.nombre = nombre.charAt(0).toUpperCase() + nombre.slice(1); r.seccion ??= seccionPorNombre(nombre); }
  return r;
}
