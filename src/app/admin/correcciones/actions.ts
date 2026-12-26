"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { deshacerVentaEntera } from "@/lib/dominio/deshacer-venta";
import { revertirStockOP } from "../produccion/actions";

const val = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function refrescar() {
  revalidatePath("/admin/correcciones");
  revalidatePath("/admin/ventas");
  revalidatePath("/admin/inventario");
  revalidatePath("/admin/produccion");
  revalidatePath("/admin/finanzas");
  revalidatePath("/admin/panorama");
}

/** Deshace una venta: devuelve el stock y borra la venta (con sus pagos y documento). */
export async function deshacerVenta(formData: FormData) {
  const id = val(formData, "id");
  if (!id) return;
  const u = await usuarioActual();
  const r = await deshacerVentaEntera({ ventaId: id, accion: "deshacer", por: u?.nombre ?? u?.sub });
  refrescar();
  if (!r.ok) redirect(`/admin/correcciones?error=${r.motivo}`);
}

/** Deshace una orden de producción: revierte el stock ingresado y borra la orden. */
export async function deshacerOP(formData: FormData) {
  const id = val(formData, "id");
  if (!id) return;
  await revertirStockOP(id);
  await prisma.auditoria.create({ data: { accion: "deshacer", entidad: "OrdenProduccion", entidadId: id, detalle: "" } });
  await prisma.ordenProduccion.delete({ where: { id } });
  refrescar();
}

/** Deshace un gasto registrado. */
export async function deshacerGasto(formData: FormData) {
  const id = val(formData, "id");
  if (!id) return;
  await prisma.gasto.delete({ where: { id } });
  refrescar();
}

/** Deshace un pago/movimiento al equipo. */
export async function deshacerPagoEquipo(formData: FormData) {
  const id = val(formData, "id");
  if (!id) return;
  await prisma.movimientoTrabajador.delete({ where: { id } });
  refrescar();
}
