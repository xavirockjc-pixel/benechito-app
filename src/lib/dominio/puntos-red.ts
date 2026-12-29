/**
 * Red de negocios Benechito y Puntos de distribución.
 *
 * Regla por cantidad (Javier, 18 dic): Benechito vende directo desde 50 unidades en día de ruta
 * (San Pedro a Lota) y desde 500 fuera de la ruta, en un día agendado. Con menos, el negocio
 * compra en el Punto de distribución más cercano, que gana la diferencia.
 *
 * Un Punto de distribución sale en la Red solo si aceptó aparecer (mostrarEnRed). Nunca se
 * muestran precios ni montos en la Red: el precio lo pone cada punto.
 */
import { prisma } from "@/lib/prisma";
import { rutaDeComuna } from "./sectores";
import { diasDe } from "./reparto-zona";

/** Estados en que un negocio NO se muestra aunque haya aceptado (aún sin revisar o dado de baja). */
export const OCULTOS_RED = ["nuevo", "inactivo"];

export const MIN_DIRECTO_RUTA = 50;
export const MIN_DIRECTO_FUERA = 500;

/** Desde cuántas unidades le vende Benechito directo a un negocio de esa comuna. */
export function minimoDirecto(comunaOSector: string | null | undefined): { enRuta: boolean; minimo: number } {
  const enRuta = diasDe(comunaOSector) != null;
  return { enRuta, minimo: enRuta ? MIN_DIRECTO_RUTA : MIN_DIRECTO_FUERA };
}

export type PuntoDistribucion = { id: string; nombre: string; lugar: string; whatsapp: string | null; km: number | null };

function distanciaKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (x: number) => (x * Math.PI) / 180;
  const d = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(d));
}

/** Puntos de distribución que aceptaron salir en la Red: los más cercanos primero (o los de su misma ruta). */
export async function puntosDistribucionCerca(
  desde: { id?: string; comuna: string | null; sector: string | null; latitud: number | null; longitud: number | null },
  n = 3,
): Promise<PuntoDistribucion[]> {
  const ds = await prisma.negocio.findMany({
    where: { puntoDistribucion: true, mostrarEnRed: true, estado: { notIn: OCULTOS_RED }, ...(desde.id ? { id: { not: desde.id } } : {}) },
    select: { id: true, nombreNegocio: true, comuna: true, sector: true, direccion: true, whatsapp: true, latitud: true, longitud: true },
  });
  const miRuta = rutaDeComuna(desde.sector || desde.comuna).clave;
  const yo = desde.latitud != null && desde.longitud != null ? { lat: desde.latitud, lng: desde.longitud } : null;
  return ds
    .map((d) => ({
      id: d.id,
      nombre: d.nombreNegocio,
      lugar: [d.direccion, d.comuna].filter(Boolean).join(" · "),
      whatsapp: (d.whatsapp || "").replace(/\D/g, "") || null,
      km: yo && d.latitud != null && d.longitud != null ? distanciaKm(yo, { lat: d.latitud, lng: d.longitud }) : null,
      mismaRuta: rutaDeComuna(d.sector || d.comuna).clave === miRuta,
    }))
    .sort((a, b) => (a.km != null && b.km != null ? a.km - b.km : Number(b.mismaRuta) - Number(a.mismaRuta) || (a.km ?? 1e9) - (b.km ?? 1e9)))
    .slice(0, n)
    .map(({ mismaRuta: _m, ...p }) => p);
}
