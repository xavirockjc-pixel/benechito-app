"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { PRODUCTOS_LOCAL } from "@/lib/dominio/catalogo-caja";
import { nombreCorto } from "@/lib/dominio/compras-local-datos";
import { ES_PROMO_LOCAL } from "@/lib/dominio/promos-local";

const RUTAS = ["/caja", "/caja/pos", "/caja/promos", "/caja/inventario"];
const refrescar = () => { for (const r of RUTAS) revalidatePath(r); };
async function quien() {
  const u = await usuarioActual();
  return u && (ROLES_CAJA.includes(u.rol) || ROLES_FULL.includes(u.rol)) ? u : null;
}
const numero = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(/\D/g, "")) || 0;

/**
 * Crea o cambia una promo del local: qué trae y a cuánto sale todo junto. Se vende en Promos y baja del
 * stock lo que trae. Es solo de la Caja: nunca sale en la página. Devuelve qué falta, o vuelve a la lista.
 */
export async function guardarPromo(_antes: string, formData: FormData): Promise<string> {
  const u = await quien();
  if (!u) return "Tu usuario no puede cambiar promos.";
  const id = String(formData.get("id") ?? ""), precio = numero(formData.get("precio"));
  let trae: { id: string; und: number }[] = [];
  try { trae = JSON.parse(String(formData.get("trae") ?? "[]")); } catch { return "Vuelve a elegir los productos."; }
  if (!Array.isArray(trae)) return "Vuelve a elegir los productos.";
  trae = trae.map((t) => ({ id: String(t?.id ?? ""), und: Math.floor(Number(t?.und)) })).filter((t) => t.id && t.und > 0 && t.und <= 1000).slice(0, 6);
  if (trae.length === 0) return "Falta qué trae.";
  if (precio <= 0 || precio > 10_000_000) return "Falta el precio.";

  const prods = await prisma.producto.findMany({ where: { AND: [PRODUCTOS_LOCAL, { id: { in: trae.map((t) => t.id) } }] }, select: { id: true, sku: true, nombre: true, formato: true } });
  if (trae.some((t) => !prods.some((p) => p.id === t.id))) return "Uno de los productos ya no está.";
  const de = new Map(prods.map((p) => [p.id, p]));
  const nombre = String(formData.get("nombre") ?? "").trim().slice(0, 80) || `Promo ${trae.map((t) => `${t.und} ${nombreCorto(de.get(t.id)!.nombre, de.get(t.id)!.formato)}`).join(" + ")}`;
  const actual = id ? await prisma.producto.findFirst({ where: { AND: [ES_PROMO_LOCAL, { id }] }, select: { id: true } }) : null;
  if (id && !actual) return "Esa promo ya no está.";
  const igual = await prisma.producto.findFirst({ where: { seccion: "promo", activo: true, nombre: { equals: nombre, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) }, select: { id: true } });
  if (igual) return "Ya hay una promo con ese nombre. Ponle otro.";

  const quedo = await prisma.$transaction(async (tx) => {
    const lista = (await tx.listaPrecio.findFirst({ where: { canal: "sala" } })) ?? (await tx.listaPrecio.findFirst({ where: { activo: true } }));
    if (!lista) return "";
    // Lo que trae una promo se reconoce por su código: lo creado en la Caja no traía, y se le pone aquí.
    for (const p of prods) if (!p.sku) { p.sku = `LOCAL-${p.id}`; await tx.producto.update({ where: { id: p.id }, data: { sku: p.sku } }); }
    const datos = { nombre, componentesPromo: JSON.stringify(trae.map((t) => ({ sku: de.get(t.id)!.sku, nombre: de.get(t.id)!.nombre, und: t.und, sabores: 1 }))) };
    const promo = actual
      ? await tx.producto.update({ where: { id: actual.id }, data: datos })
      : await tx.producto.create({ data: { ...datos, linea: "promo", tipo: "propio", seccion: "promo", soloLocal: true, publicarTienda: false, activo: true } });
    await tx.precioProducto.upsert({ where: { productoId_listaId_cantidadMinima: { productoId: promo.id, listaId: lista.id, cantidadMinima: 1 } }, update: { precio, descuento: null }, create: { productoId: promo.id, listaId: lista.id, cantidadMinima: 1, precio } });
    await tx.auditoria.create({ data: { usuarioId: u.sub, accion: actual ? "cambiar_promo_local" : "crear_promo_local", entidad: "Producto", entidadId: promo.id, detalle: JSON.stringify({ nombre, precio, trae: datos.componentesPromo }) } });
    return promo.id;
  });
  if (!quedo) return "Falta la lista de precios del local.";
  refrescar();
  redirect(`/caja/promos?listo=${quedo}`);
}

/** Prende o apaga una promo del local. Apagada no se vende, y queda para otra vez. */
export async function prenderPromo(formData: FormData) {
  if (!(await quien())) return;
  await prisma.producto.updateMany({ where: { AND: [ES_PROMO_LOCAL, { id: String(formData.get("id") ?? "") }] }, data: { ocultoCaja: formData.get("prender") !== "1" } });
  refrescar();
}

/** Un descuento con motivo: se aplica de un toque al cobrar. */
export async function guardarDescuento(_antes: string, formData: FormData): Promise<string> {
  const u = await quien();
  if (!u) return "Tu usuario no puede cambiar descuentos.";
  const motivo = String(formData.get("motivo") ?? "").trim().slice(0, 60), monto = numero(formData.get("monto"));
  if (!motivo) return "Falta el motivo.";
  if (monto <= 0 || monto > 10_000_000) return "Falta el monto.";
  const d = await prisma.descuentoLocal.create({ data: { motivo, monto } });
  await prisma.auditoria.create({ data: { usuarioId: u.sub, accion: "crear_descuento_local", entidad: "DescuentoLocal", entidadId: d.id, detalle: JSON.stringify({ motivo, monto }) } });
  refrescar();
  redirect("/caja/promos?listo=descuento");
}
export async function prenderDescuento(formData: FormData) {
  if (!(await quien())) return;
  await prisma.descuentoLocal.updateMany({ where: { id: String(formData.get("id") ?? "") }, data: { activo: formData.get("prender") === "1" } });
  refrescar();
}
