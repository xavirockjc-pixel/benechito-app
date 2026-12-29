// Lo que se dicta en la Caja. Funciones puras, sin dependencias de pantalla.
//   "dos paletas de leche tres trufas y una bebida" → tres líneas de la venta
//   "bebida cola 350 a mil doscientos, hay 24"      → un producto nuevo
// Nunca se elige a ciegas: si calzan varios productos se pregunta cuál, y si no calza ninguno se dice.
import { SECCIONES, SECCIONES_PRODUCTO, normal, seccionPorNombre } from "./secciones-local";

export type ProdDictado = { id: string; nombre: string; seccion?: string };
/** Una cosa dictada: qué se dijo, cuántos, el que entró solo (si no hubo duda) y todos los que calzan. */
export type GrupoDictado = { texto: string; n: number; id: string | null; opciones: ProdDictado[] };
export type Dictado = {
  grupos: GrupoDictado[];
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
    .replace(/\bmedio litro\b/gi, "500 ml")
    .replace(/(\p{L})-(?=\p{L})/gu, "$1 ") // "Coca-Cola" se dice y se oye "coca cola"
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

/** Una letra de diferencia en palabras largas: el micrófono oye "valeta" o "poste". Sirve para mostrar opciones, nunca para elegir solo. */
const parecida = (a: string, b: string) => {
  const x = raiz(a), y = raiz(b);
  if (calza(a, b)) return true;
  if (Math.min(x.length, y.length) < 5 || Math.abs(x.length - y.length) > 1 || /\d/.test(x + y)) return false;
  let i = 0; while (i < x.length && x[i] === y[i]) i++;
  return x.slice(i + 1) === y.slice(i + 1) || x.slice(i + 1) === y.slice(i) || x.slice(i) === y.slice(i + 1);
};

/** Los nombres con "y" adentro ("tú y yo") van pegados, para no partirlos al separar. */
const pegar = (s: string, pares: Set<string>) => [...pares].reduce((r, p) => r.replaceAll(` ${p} `, ` ${p.replaceAll(" ", "")} `), ` ${pares.has("tu y yo") ? comoSeOye(s) : s} `).trim();
/** "Tú y yo" llega del micrófono de muchas formas: tuyo, tú yo, tu i yo, tú y yos. */
export const comoSeOye = (s: string) => s.replace(/\b(?:tuyos?|tu (?:(?:y|i|e|ll?o y) )?(?:yos?|llos?))\b/g, "tu y yo");
/** Otras palabras para lo mismo. Valen solo si ningún producto se llama así. */
const SINONIMOS: Record<string, string> = { bote: "bacha", balde: "bacha", tarro: "bacha", gaseosa: "bebida", refresco: "bebida", oferta: "promo", promocion: "promo", promocione: "promo" };
/** El Tú y Yo de agua también se pide por su sabor: "un tú y yo de limón manzana". A secas, "limón" puede ser una paleta. */
const SABOR_TUYYO_AGUA = new Set(["limon", "manzana", "centella"]);
/** En la Caja hay un solo Tú y Yo: "surtido", "tradicional" o "de leche" es el mismo. */
const TIPO_TUYYO = new Set(["surtido", "tradicional", "leche", "vainilla", "chocolate", "sabor", "sabore", "color", "colore"]);
const SOLO_TIPO = new Set(["surtido", "tradicional"]); // "diez surtidos" también es él, si nada más se llama así
const sinTipo = (pal: string[], uno: boolean, otro: (w: string) => boolean) => uno && pal.length > 0 && pal.every((w) => SOLO_TIPO.has(raiz(w)) && !otro(w)) ? ["tuyyo"]
  : uno && pal.some((w) => raiz(w) === "tuyyo") && !pal.includes("agua") && !pal.some((w) => SABOR_TUYYO_AGUA.has(raiz(w))) ? pal.filter((w) => !TIPO_TUYYO.has(raiz(w))) : pal;
const conSabor = (pal: string[], hayDeAgua: boolean) =>
  hayDeAgua && pal.some((w) => raiz(w) === "tuyyo") && pal.some((w) => SABOR_TUYYO_AGUA.has(raiz(w))) ? [...pal.filter((w) => !SABOR_TUYYO_AGUA.has(raiz(w)) && w !== "agua"), "agua"] : pal;
const paresDe = (nombre: string) => normal(nombre).match(/\b[a-z]+ y [a-z]+\b/g) ?? [];

export function interpretarVenta(texto: string, productos: ProdDictado[]): Dictado {
  const pares = new Set(productos.flatMap((p) => paresDe(p.nombre)));
  const prods = productos.map((p) => ({
    ...p, pal: pegar(palabras(p.nombre.replaceAll("·", " ")).map((x) => x.w).join(" "), pares).split(" ").filter((w) => w && !RELLENO.has(w) && !UNIDAD.has(w)),
  }));
  const oido = palabras(texto);
  const conocida = (w: string) => prods.some((p) => p.pal.some((x) => calza(w, x)));
  const junto = pegar(oido.map((x) => x.w).join(" "), pares).split(" ").filter(Boolean).map((w) => (SINONIMOS[raiz(w)] && !conocida(w) ? SINONIMOS[raiz(w)] : w));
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

  const r: Dictado = { grupos: [], lineas: [], dudas: [], faltan: [] };
  const deAgua = (p: { pal: string[] }) => p.pal.includes("tuyyo") && p.pal.includes("agua"), hayDeAgua = prods.some(deAgua);
  const unTuyYo = prods.some((p) => p.pal.join() === "tuyyo");
  for (const { n, pal: dichas0, resta } of ordenes) {
    const pal = sinTipo(conSabor(dichas0, hayDeAgua), unTuyYo, conocida);
    const cuantos = Math.min(Math.max(n ?? 1, 0), 100_000) * (resta ? -1 : 1);
    if (cuantos === 0) continue;
    const puntos = prods.map((p) => {
      const dichas = pal.filter((w) => p.pal.some((x) => calza(w, x))).length;
      return { p, dichas: dichas / pal.length, nombre: p.pal.filter((x) => pal.some((w) => calza(w, x))).length / (p.pal.length || 1) };
    });
    const todas = puntos.filter((x) => x.dichas === 1).sort((a, b) => b.nombre - a.nombre || Number(deAgua(a.p)) - Number(deAgua(b.p))); // "tú y yo" a secas: el de agua, al final
    const corto = ({ id, nombre }: ProdDictado): ProdDictado => ({ id, nombre });
    const varias = (x: { p: ProdDictado }[]) => x.slice(0, 12).map((y) => corto(y.p));
    const exactas = todas.filter((x) => x.nombre === 1);
    // "Dos postres" es el postre y no la promo de postres, salvo que digan promo.
    const sueltas = todas.filter((x) => x.p.seccion !== "promos");
    const elegido = exactas.length === 1 ? exactas[0] : todas.length === 1 ? todas[0] : sueltas.length === 1 ? sueltas[0] : null;
    const texto = pal.map((w) => [...pares].find((p) => p.replaceAll(" ", "") === w) ?? w).join(" ");
    if (elegido) {
      const ya = r.lineas.find((l) => l.id === elegido.p.id);
      if (ya) ya.n += cuantos; else r.lineas.push({ ...corto(elegido.p), n: cuantos });
      // Entra solo, y detrás se muestran los demás que también calzan con lo que dijo.
      r.grupos.push({ texto, n: cuantos, id: elegido.p.id, opciones: varias([elegido, ...todas.filter((x) => x !== elegido)]) });
      continue;
    }
    // Varias calzan, o ninguna del todo pero algunas se parecen: que elija la persona.
    let cerca: { p: ProdDictado }[] = todas.length ? todas : puntos.filter((x) => x.dichas >= 0.5 && x.nombre > 0).sort((a, b) => b.dichas - a.dichas || b.nombre - a.nombre);
    // Nombró una sección entera ("helados"), o el micrófono oyó una letra cambiada.
    const seccion = pal.length === 1 && SECCIONES.find((x) => raiz(normal(x.nombre)) === raiz(pal[0]));
    if (seccion && !todas.length) cerca = prods.filter((p) => p.seccion === seccion.id).map((p) => ({ p }));
    if (!cerca.length) cerca = prods.map((p) => ({ p, k: pal.filter((w) => p.pal.some((x) => parecida(w, x))).length })).filter((x) => x.k >= pal.length / 2 && x.k > 0).sort((a, b) => b.k - a.k);
    if (cerca.length) {
      r.dudas.push({ texto, n: cuantos, opciones: cerca.slice(0, 6).map((x) => corto(x.p)) });
      r.grupos.push({ texto, n: cuantos, id: null, opciones: varias(cerca) });
    } else r.faltan.push(texto);
  }
  r.lineas = r.lineas.filter((l) => l.n !== 0);
  return r;
}

/** Lo que se va escribiendo en Buscar: calza por partes, sin tildes y en singular o plural. */
export function buscarProductos<T extends ProdDictado>(texto: string, productos: T[]): T[] {
  const q = normal(texto);
  if (!q) return [];
  const pares = new Set(productos.flatMap((p) => paresDe(p.nombre)));
  const de = (p: T) => pegar(normal(p.nombre), pares).split(" ");
  const pal = sinTipo(conSabor(pegar(q, pares).split(" ").filter((w, i, todas) => w && (todas.length === 1 || !RELLENO.has(w))), productos.some((p) => de(p).includes("tuyyo") && de(p).includes("agua"))), productos.some((p) => de(p).join() === "tuyyo"), (w) => productos.some((p) => de(p).some((x) => calza(w, x))));
  const directos = productos.filter((p) => normal(p.nombre).includes(q) || (pal.length > 0 && pal.every((w) => de(p).some((x) => x.startsWith(w) || calza(w, x)))));
  if (directos.length > 0) return directos;
  const seccion = SECCIONES.find((x) => raiz(normal(x.nombre)) === raiz(q));
  if (seccion) return productos.filter((p) => p.seccion === seccion.id);
  return interpretarVenta(texto, productos).grupos.flatMap((g) => g.opciones).map((o) => productos.find((p) => p.id === o.id)!).filter((p, i, a) => a.indexOf(p) === i);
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
