"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { anotarFaltante } from "./anotar";

/** Los productos que mandó la pantalla, cada uno una vez. */
function leerLineas(json: string): { productoId: string; cantidad: number }[] {
  let xs: unknown = [];
  try { xs = JSON.parse(json || "[]"); } catch { /* sin productos */ }
  const van = new Map<string, number>();
  for (const x of Array.isArray(xs) ? xs.slice(0, 50) : []) {
    const id = String(x?.productoId ?? ""), n = Math.min(100_000, Math.max(0, Math.floor(Number(x?.cantidad) || 0)));
    if (id) van.set(id, (van.get(id) ?? 0) + n);
  }
  return [...van].map(([productoId, cantidad]) => ({ productoId, cantidad }));
}
/**
 * Anota una venta que no se alcanzó a pasar por la Caja: cuánto fue, cómo pagaron y de qué era (uno o
 * varios productos, o un motivo). Cuenta en las ventas y en el cuadre de esa caja, también si ya está cerrada.
 * Devuelve qué falta corregir, o vuelve con la venta anotada.
 */
export async function agregarFaltante(_antes: string, formData: FormData): Promise<string> {
  const u = await usuarioActual();
  if (!u || !(ROLES_CAJA.includes(u.rol) || ROLES_FULL.includes(u.rol))) return "Tu usuario no puede anotar ventas.";
  const texto = (k: string) => String(formData.get(k) ?? "").trim(), numero = (k: string) => Number(texto(k).replace(/\D/g, "")) || 0;
  const monto = numero("monto"), medio = texto("medio"), motivo = texto("motivo").slice(0, 80);
  const r = await anotarFaltante({ quien: u, caja: texto("caja"), clave: texto("clave"), monto, medio, motivo, lineas: leerLineas(texto("lineas")), apuntes: [] });
  if ("error" in r) return r.error;

  for (const ruta of ["/caja", "/caja/cuadrar", "/caja/pos", "/caja/stock", "/admin/caja", "/admin/cuadratura", "/admin/ventas"]) revalidatePath(ruta);
  redirect(`/caja/falto?caja=${r.caja}&listo=${r.id}`);
}
