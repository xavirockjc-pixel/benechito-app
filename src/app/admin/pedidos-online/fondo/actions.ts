"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";

const txt = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
/** Pesos escritos con o sin puntos ("12.500" o "12500"). */
const pesos = (fd: FormData, k: string) => Number(txt(fd, k).replace(/\D/g, "")) || 0;

/** El fondo es del dueño: nadie más lo ve ni lo cambia. */
async function esDueno() {
  return ROLES_FULL.includes((await usuarioActual())?.rol ?? "");
}
function refrescar() {
  revalidatePath("/admin/pedidos-online/fondo");
  revalidatePath("/admin/pedidos-online/pedidosya");
}

/** Cuánto deja cada pedido. Vale desde el próximo: lo ya juntado no cambia. */
export async function guardarMontoFondo(formData: FormData) {
  if (!(await esDueno())) return;
  const fondoPedido = Math.min(100000, pesos(formData, "monto"));
  await prisma.ajustePedidosYa.upsert({ where: { id: "unico" }, update: { fondoPedido }, create: { id: "unico", fondoPedido } });
  refrescar();
}

/** Anota en qué se usó el fondo. */
export async function anotarUsoFondo(formData: FormData) {
  if (!(await esDueno())) return;
  const concepto = txt(formData, "concepto").slice(0, 120);
  const monto = pesos(formData, "monto");
  if (!concepto || monto <= 0 || monto > 100_000_000) return;
  await prisma.movimientoFondo.create({ data: { tipo: "uso", concepto, monto } });
  refrescar();
}

/** Borra un uso mal anotado (los aportes no se borran: se van al anular la venta). */
export async function borrarUsoFondo(formData: FormData) {
  if (!(await esDueno())) return;
  await prisma.movimientoFondo.deleteMany({ where: { id: txt(formData, "id"), tipo: "uso" } });
  refrescar();
}
