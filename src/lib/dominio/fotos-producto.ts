/**
 * Foto de un producto para la Caja. Primero la que subieron; si no hay, el recorte de la
 * marca según el nombre. `recorte` = imagen sin fondo, va entera sobre un color suave.
 */
export type FotoProducto = { src: string; recorte: boolean; fondo: string };

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const RECORTES: [RegExp, string, string][] = [
  [/premi/, "premium", "#fbdfe6"],
  [/paletas? de agua/, "agua", "#d8f3e1"],
  [/paletas? de leche/, "leche", "#ffe0dc"],
  [/tu y yo/, "tuyyo-grande", "#ffe3b8"],
  [/postre/, "postres", "#ecdfd0"],
  [/bacha|balde|5 litros/, "bacha", "#d6ecfb"],
];
const FOTOS: [RegExp, string][] = [
  [/cuchufli.*banad/, "cuchufli-b"], [/cuchufli/, "cuchufli-a"], [/cocada/, "cocadas"], [/trufa/, "trufas"],
];

/**
 * Dirección corta de la foto subida. Las fotos se guardan dentro de la base (data:...),
 * y mandarlas todas en cada pantalla la haría pesada: se piden de a una por su ruta.
 */
export function fotoCorta(id: string, fotoUrl: string | null): string | null {
  return fotoUrl?.startsWith("data:") ? `/api/producto-foto/${id}?v=${fotoUrl.length}` : fotoUrl;
}

/** La foto que se ve en la Caja: la que puso quien atiende y, si no hay, la del producto. */
export function fotoDeCaja(p: { id: string; fotoUrl: string | null; fotoCaja: string | null }): string | null {
  return p.fotoCaja ? `/api/producto-foto/${p.id}?caja=1&v=${p.fotoCaja.length}` : fotoCorta(p.id, p.fotoUrl);
}

export function fotoProducto(nombre: string, subida?: string | null): FotoProducto | null {
  if (subida) return { src: subida, recorte: false, fondo: "#fff" };
  const n = norm(nombre);
  const r = RECORTES.find(([re]) => re.test(n));
  if (r) return { src: `/flotantes/${r[1]}.webp`, recorte: true, fondo: r[2] };
  const f = FOTOS.find(([re]) => re.test(n));
  return f ? { src: `/productos/${f[1]}.jpg`, recorte: false, fondo: "#fff" } : null;
}

// Afiches de las promos en /public/promos-web (los mismos de la portada de la página) y el precio que traen escrito.
const AFICHES = new Map([["promo-postres-coronel", 10000], ["promo-1", 10000], ["promo-2", 10000], ["promo-3", 10000], ["promo-4", 10000], ["promo-6", 10000], ["promo-7", 10000], ["box-clasica", 12500], ["box-postre-y-paleta", 11500], ["box-fiesta", 17000]]);

/** El afiche de una promo y su precio escrito, o null si no tiene. */
export function afichePromo(nombre: string): { src: string; precio: number } | null {
  const s = norm(nombre).trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const precio = AFICHES.get(s);
  return precio ? { src: `/promos-web/${s}.webp`, precio } : null;
}
