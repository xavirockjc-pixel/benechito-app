"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { cobrarPedido } from "@/lib/dominio/cobro-pedido";
import { cambiarEstadoPedido } from "@/app/admin/pedidos/actions";
import { sesionAbierta } from "../actions";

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
