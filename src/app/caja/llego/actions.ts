"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { leerDocumento } from "@/lib/lector-boletas";
import { ivaDe, type CompraNueva, type DocLeido, type LineaCompra } from "@/lib/dominio/compras-local";
import {
  documentoRepetido, gastosParecidos, guardarCompra, pagarCompra, proponerLineas, recibirDeFabrica, tituloDoc, type LineaPropuesta, type Resultado,
} from "@/lib/dominio/compras-local-datos";

/** Solo quien atiende el local y la administración. */
async function quien() {
  const u = await usuarioActual();
  return u && (ROLES_CAJA.includes(u.rol) || ROLES_FULL.includes(u.rol)) ? u : null;
}
function refrescar() {
  for (const r of ["/caja", "/caja/llego", "/caja/stock", "/admin/compras-local", "/admin/inventario", "/admin/finanzas"]) revalidatePath(r);
}

export type RespuestaLectura =
  | { ok: true; doc: DocLeido; lineas: LineaPropuesta[]; repetida: string | null }
  | { ok: false; motivo: "sin_lector" | "limite" | "no_se_lee" | "fallo" };

const MAX_FOTO = 2_500_000; // caracteres del data URL

/** Lee la foto y propone a qué producto va cada línea. No guarda ni suma nada. */
export async function leerFoto(foto: string): Promise<RespuestaLectura> {
  if (!(await quien())) return { ok: false, motivo: "fallo" };
  if (typeof foto !== "string" || foto.length > MAX_FOTO) return { ok: false, motivo: "no_se_lee" };
  const r = await leerDocumento(foto);
  if (!r.ok) return r;
  const ya = r.doc.numero ? await documentoRepetido(prisma, r.doc) : null;
  return { ok: true, doc: r.doc, lineas: await proponerLineas(r.doc), repetida: ya ? tituloDoc(ya) : null };
}

/** Salidas de caja que podrían ser esta misma compra. */
export async function buscarSalidas(total: number) {
  if (!(await quien()) || !Number.isInteger(total)) return [];
  return gastosParecidos(total);
}

const t = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Guarda lo revisado. Aquí se arma de nuevo cada dato: no se confía en lo que manda la pantalla. */
export async function guardar(c: CompraNueva): Promise<Resultado> {
  const u = await quien();
  if (!u) return { ok: false, error: "Vuelve a entrar con tu usuario." };
  const total = Math.round(num(c?.total));
  const lineas: LineaCompra[] = (Array.isArray(c?.lineas) ? c.lineas : []).map((l) => ({
    texto: t(l.texto, 120).trim() || t(l.nuevo?.nombre, 80), destino: l.destino === "fabrica" || l.destino === "nada" ? l.destino : "local",
    cajas: num(l.cajas), porCaja: num(l.porCaja), total: Math.round(num(l.total)),
    productoId: t(l.productoId, 40) || undefined, materiaId: t(l.materiaId, 40) || undefined,
    nuevo: l.nuevo ? { nombre: t(l.nuevo.nombre, 80), precio: Math.round(num(l.nuevo.precio)), unidad: t(l.nuevo.unidad, 10) } : undefined,
  }));
  const foto = t(c?.foto, MAX_FOTO + 1);
  const r = await guardarCompra({
    proveedor: t(c?.proveedor, 80), rut: t(c?.rut, 14), tipo: c?.tipo, numero: t(c?.numero, 20), fecha: t(c?.fecha, 10),
    total, iva: c?.tipo === "factura" ? Math.round(num(c.iva)) || ivaDe(total) : 0,
    medio: c?.medio, gastoId: t(c?.gastoId, 40), origen: c?.origen === "foto" ? "foto" : "mano",
    foto: foto.length <= MAX_FOTO && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(foto) ? foto : undefined,
    otraCompra: c?.otraCompra === true, lineas,
  }, u);
  if (r.ok) refrescar();
  return r;
}

/** Recibe lo que mandó la fábrica, con lo que se contó de verdad. */
export async function recibirFabrica(formData: FormData) {
  const u = await quien();
  if (!u) redirect("/login");
  const crudo = String(formData.get("cantidad") ?? "").replace(/\D/g, "");
  const r = await recibirDeFabrica(String(formData.get("id") ?? ""), crudo === "" ? -1 : Number(crudo), String(formData.get("productoId") ?? ""), u);
  if (r.ok) refrescar();
  redirect(r.ok ? "/caja/llego?ok=fabrica" : `/caja/llego?error=${encodeURIComponent(r.error)}`);
}

/** Paga con efectivo de la caja un documento que quedó por pagar. */
export async function pagarConCaja(formData: FormData) {
  if (!(await quien())) redirect("/login");
  const r = await pagarCompra(String(formData.get("id") ?? ""), "efectivo");
  if (r.ok) refrescar();
  redirect(r.ok ? "/caja/llego?ok=pago" : `/caja/llego?error=${encodeURIComponent(r.error)}`);
}
