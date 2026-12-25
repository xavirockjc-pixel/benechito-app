// Compras del local con boleta, factura o vale: reglas y cuentas, sin base de datos
// (lo usan la pantalla que revisa el documento y el servidor que lo guarda).

export const TIPOS_DOC = { factura: "Factura", boleta: "Boleta", vale: "Vale" } as const;
export type TipoDoc = keyof typeof TIPOS_DOC;

export const MEDIOS_COMPRA = {
  efectivo: "Efectivo de la caja",
  transferencia: "Transferencia o tarjeta",
  por_pagar: "Queda por pagar",
  ya_anotado: "Ya estaba anotado en la caja",
} as const;
export type MedioCompra = keyof typeof MEDIOS_COMPRA;

/** A dónde va cada línea: a vender en el local, a los insumos de la fábrica, o a ninguna parte. */
export type Destino = "local" | "fabrica" | "nada";
export const UNIDADES_INSUMO = ["kg", "l", "unidad"] as const;

/** Lo que se leyó del papel (o se escribió a mano), antes de revisarlo. */
export type LineaLeida = { texto: string; cajas: number; porCaja: number | null; total: number };
export type DocLeido = {
  proveedor: string; rut: string; tipo: TipoDoc; numero: string; fecha: string; // AAAA-MM-DD
  iva: number; total: number; lineas: LineaLeida[];
};

/** Línea ya revisada, como se manda a guardar. */
export type LineaCompra = {
  texto: string; destino: Destino; cajas: number; porCaja: number; total: number;
  productoId?: string; materiaId?: string;
  nuevo?: { nombre: string; precio?: number; unidad?: string };
};
export type CompraNueva = Omit<DocLeido, "lineas"> & {
  medio: MedioCompra; gastoId?: string; origen: "foto" | "mano"; foto?: string;
  otraCompra?: boolean; // la persona confirmó que no es repetida (solo si no trae número)
  lineas: LineaCompra[];
};

export const normalizar = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export const soloDigitos = (s: string) => s.replace(/\D/g, "").replace(/^0+/, "");
export const rutLimpio = (s: string) => s.toUpperCase().replace(/[^0-9K]/g, "").replace(/^0+/, "");

/** Clave que no se puede repetir entre documentos vigentes. Sin número no hay clave. */
export function claveDocumento(d: { tipo: string; numero: string; total: number }): string | null {
  const n = soloDigitos(d.numero);
  return n ? `${d.tipo}|${n}|${Math.round(d.total)}` : null;
}

/**
 * ¿Los productos suman lo que dice el papel? Las facturas traen las líneas sin IVA y las
 * boletas con IVA, así que se compara con los dos. Devuelve por cuánto multiplicar cada
 * línea para llegar a lo pagado (con IVA), o null si no calza.
 */
export function factorAlTotal(lineas: { total: number }[], d: { total: number; iva: number }): number | null {
  const suma = lineas.reduce((s, l) => s + l.total, 0);
  if (suma <= 0 || d.total <= 0) return null;
  const margen = Math.max(3, lineas.length); // redondeos de cada línea
  if (Math.abs(suma - d.total) <= margen) return 1;
  if (d.iva > 0 && Math.abs(suma - (d.total - d.iva)) <= margen) return d.total / suma;
  return null;
}

/** IVA incluido en un total (para las facturas anotadas a mano). */
export const ivaDe = (total: number) => Math.round((total * 19) / 119);

const INSUMOS = /\b(azucar|leche|crema|cacao|cocoa|glucosa|estabilizante|esencia|colorante|manteca|harina|envases?|tapas?|bowls?|pocillos?|vasos?|cucharas?|palitos?|bolsas?|etiquetas?|potes?|cajas? carton)\b/;
const ENVASES = /\b(envases?|tapas?|bowls?|pocillos?|vasos?|cucharas?|palitos?|bolsas?|etiquetas?|potes?|carton)\b/;

/** Por el nombre: ¿parece insumo de la fábrica? Es solo la primera propuesta. */
export const pareceInsumo = (texto: string) => INSUMOS.test(normalizar(texto));
export const categoriaInsumo = (texto: string) => (ENVASES.test(normalizar(texto)) ? "material" : "insumo");
export const lineaReventa = (texto: string) => {
  const t = normalizar(texto);
  if (/\b(beb|bebidas?|jugos?|agua|lata|cola|coca|energetica|nectar)\b/.test(t)) return "bebida";
  if (/\b(papas?|galletas?|snacks?|mani|chicles?|caramelos?|masticables?|chocolates?|alfajor(es)?|donuts?|dulces?)\b/.test(t)) return "snack";
  return "otro";
};

/**
 * Unidades por caja que se alcanzan a leer en el texto: "X 24", "12X", "CJ24", "(300 UxC)".
 * Es solo una propuesta (el papel a veces corta el número): la persona la confirma la primera vez.
 */
export function porCajaDelTexto(texto: string): number | null {
  const t = texto.toUpperCase();
  const par = t.match(/\b(\d{1,4})\s*X\s*(\d{1,4})/); // "12 X 600" = 12 de 600 ml; "350 X6" = 6 de 350 ml
  const m =
    t.match(/\b(\d{1,4})\s*UXC\b/) ?? (par ? [par[0], Number(par[1]) < 100 ? par[1] : par[2]] : null) ??
    t.match(/\b(?:CJ|CAJA|DP|DS|DISPLAY|PACK)\s*X?\s*(\d{1,3})\b/) ??
    t.match(/\bX\s?(\d{1,3})\b(?!\s*(?:G|GR|ML|CC|KG|L)\b)/) ?? t.match(/\b(\d{1,3})\s?X(?:\s|$)/);
  const n = m ? Number(m[1]) : 0;
  return n > 1 ? n : null;
}

/** Qué tanto se parecen dos nombres (0 a 1), por las palabras que comparten. */
export function parecido(a: string, b: string): number {
  const pal = (s: string) => normalizar(s).split(" ").filter((w) => w.length > 2 && !/^\d+$/.test(w));
  const x = pal(a), y = pal(b);
  if (x.length === 0 || y.length === 0) return 0;
  const igual = (p: string, q: string) => p === q || (p.length > 3 && q.length > 3 && (p.startsWith(q.slice(0, 5)) || q.startsWith(p.slice(0, 5))));
  const n = x.filter((p) => y.some((q) => igual(p, q))).length;
  return n / Math.min(x.length, y.length);
}

/** Problemas que impiden guardar, en palabras de quien atiende. Vacío = se puede guardar. */
export function revisarCompra(c: CompraNueva): string | null {
  if (!normalizar(c.proveedor)) return "Falta el nombre del proveedor.";
  if (!(c.tipo in TIPOS_DOC)) return "Falta el tipo de documento.";
  if (!(c.medio in MEDIOS_COMPRA)) return "Falta cómo se pagó.";
  if (!Number.isInteger(c.total) || c.total <= 0 || c.total > 100_000_000) return "Revisa el total del documento.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.fecha) || Number.isNaN(new Date(`${c.fecha}T12:00:00`).getTime())) return "Revisa la fecha del documento.";
  if (c.lineas.length === 0 || c.lineas.length > 80) return "Falta agregar los productos.";
  if (factorAlTotal(c.lineas, c) == null) return "Los productos no suman el total del documento. Revisa las cantidades y los montos.";
  for (const l of c.lineas) {
    const q = l.cajas * l.porCaja;
    if (!(l.total >= 0)) return `Revisa el monto de “${l.texto}”.`;
    if (l.destino === "nada") continue;
    if (!(q > 0) || q > 1_000_000) return `Revisa la cantidad de “${l.texto}”.`;
    if (l.destino === "local" && !Number.isInteger(q)) return `La cantidad de “${l.texto}” tiene que ser un número entero.`;
    if (l.destino === "local" && !l.productoId && !(l.nuevo?.nombre.trim() && (l.nuevo.precio ?? 0) > 0)) return `Falta el nombre o el precio de venta de “${l.texto}”.`;
    if (l.destino === "fabrica" && !l.materiaId && !l.nuevo?.nombre.trim()) return `Falta elegir el insumo de “${l.texto}”.`;
  }
  return null;
}
