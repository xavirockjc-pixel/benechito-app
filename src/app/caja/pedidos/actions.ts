"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { cobrarPedido } from "@/lib/dominio/cobro-pedido";
import { leerDatosFactura } from "@/lib/dominio/facturas";
import { cambiarEstadoPedido } from "@/app/admin/pedidos/actions";
import { cancelarPedido, cerrarEntregado, deshacerCierre, preguntarCliente, quitarPedido } from "@/lib/dominio/estado-pedido";
import { marcarArmada } from "@/lib/dominio/promos-vendedor";
import { sesionAbierta } from "../actions";
import { pedidosDelLocal } from "./datos";

const PANTALLAS = ["/caja/pedidos", "/caja/pos/pedidos"];

async function volverDe(formData: FormData) {
  const v = String(formData.get("volver") ?? "");
  return PANTALLAS.includes(v) ? v : PANTALLAS[0];
}
async function esDelLocal() {
  const u = await usuarioActual();
  return Boolean(u && [...ROLES_FULL, ...ROLES_CAJA].includes(u.rol));
}

/** Cobra el pedido en la caja abierta y lo entrega: queda como venta del turno. */
export async function cobrarYEntregar(formData: FormData) {
  if (!(await esDelLocal())) return;
  const volver = await volverDe(formData);
  const sesion = await sesionAbierta();
  if (!sesion) redirect(`${volver}?error=caja`);

  const r = await cobrarPedido({
    pedidoId: String(formData.get("pedidoId") ?? "").trim(),
    medio: String(formData.get("medio") ?? "").trim(),
    tipoDocumento: String(formData.get("tipoDocumento") ?? "").trim(),
    sesion: { id: sesion.id, ubicacionId: sesion.ubicacionId },
    factura: leerDatosFactura(formData), pedidaPor: (await usuarioActual())?.nombre,
  });
  for (const ruta of [...PANTALLAS, "/caja", "/caja/pos", "/caja/pos/ventas", "/admin/pedidos", "/admin/pedidos-online", "/admin/pedidos-online/fondo", "/admin/ventas", "/admin"]) revalidatePath(ruta);
  redirect(r.ok ? `${volver}?ok=${Math.round(r.total)}` : `${volver}?error=${r.error}`);
}

/** Avanza el pedido (preparar, listo, o entregar uno que ya se cobró) y vuelve a la lista. */
export async function avanzarPedido(formData: FormData) {
  if (!(await esDelLocal())) return;
  await cambiarEstadoPedido(formData);
  revalidatePath("/caja/pos/pedidos");
  redirect(await volverDe(formData));
}

const txt = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
async function quien() {
  return (await esDelLocal()) ? (await usuarioActual())?.nombre ?? "Local" : null;
}
/** Vuelve a la lista con lo que pasó. */
async function volverCon(fd: FormData, error: string | null, hecho: string): Promise<never> {
  for (const ruta of [...PANTALLAS, "/caja", "/caja/pos", "/admin/pedidos", "/admin/pedidos-online"]) revalidatePath(ruta);
  redirect(`${await volverDe(fd)}?${error ? `error=${error}` : `hecho=${hecho}`}`);
}

/** Cancela con motivo, avisándole o no al cliente. */
export async function cancelarDelLocal(fd: FormData) {
  const por = await quien();
  if (!por) return;
  await volverCon(fd, await cancelarPedido({ pedidoId: txt(fd, "pedidoId"), motivo: txt(fd, "motivo"), otro: txt(fd, "otro"), avisar: txt(fd, "avisar") === "si", por }), "cancelado");
}

/** Le pregunta al cliente si agenda o retira, cuando el pedido no puede salir como lo pidió. */
export async function preguntarDelLocal(fd: FormData) {
  if (!(await quien())) return;
  await volverCon(fd, await preguntarCliente({ pedidoId: txt(fd, "pedidoId"), motivo: txt(fd, "motivo"), producto: txt(fd, "producto") }), "preguntado");
}

/** Saca de la lista un pedido que ya pasó. No le escribe al cliente. */
export async function quitarDelLocal(fd: FormData) {
  const por = await quien();
  if (!por) return;
  await volverCon(fd, await quitarPedido(txt(fd, "pedidoId"), por), "quitado");
}

/** Quita de una vez los atrasados que nadie pagó. Cada uno se puede devolver a la lista. */
export async function quitarAtrasados(fd: FormData) {
  const por = await quien();
  if (!por) return;
  for (const p of await pedidosDelLocal()) if (p.atrasado && !p.pagadoYa) await quitarPedido(p.id, por);
  await volverCon(fd, null, "quitado");
}

/** Ya se había entregado y cobrado en la caja: se cierra sin sumar otra venta. */
export async function yaEntregado(fd: FormData) {
  const por = await quien();
  if (!por) return;
  await volverCon(fd, await cerrarEntregado(txt(fd, "pedidoId"), por), "entregado");
}

/** La promo que lleva el vendedor ya está armada, o se marcó por error. */
export async function promoArmada(fd: FormData) {
  const por = await quien();
  if (!por) return;
  const deshacer = txt(fd, "deshacer") === "si";
  await marcarArmada(txt(fd, "pedidoId"), deshacer ? null : por);
  revalidatePath("/vendedor/pedidos-online");
  revalidatePath("/admin/pedidos-online/calendario");
  await volverCon(fd, null, deshacer ? "sinarmar" : "armada");
}

export async function devolverALista(fd: FormData) {
  if (!(await quien())) return;
  await volverCon(fd, (await deshacerCierre(txt(fd, "pedidoId"))) ? null : "cerrado", "devuelto");
}
