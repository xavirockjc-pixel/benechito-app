"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL, ROLES_TERRENO } from "@/lib/dominio/permisos";
import { confirmarPago, deshacerPago, llegoComprobante, mandarComoPagar, sinComprobante } from "@/lib/dominio/pagar-pedido";

const VOLVER = ["/caja/pedidos", "/caja/pos/pedidos", "/vendedor/pedidos-online", "/admin/pedidos-online"];

/** Los pasos de una transferencia: llegó el comprobante, se confirmó la plata, o se deshace. */
export async function moverPago(fd: FormData) {
  const u = await usuarioActual();
  if (!u || ![...ROLES_FULL, ...ROLES_CAJA, ...ROLES_TERRENO].includes(u.rol)) return;
  const id = String(fd.get("pedidoId") ?? ""), accion = String(fd.get("accion") ?? "");
  const v = String(fd.get("volver") ?? ""), volver = VOLVER.includes(v) ? v : VOLVER[0];
  let error: string | null = null;
  if (accion === "comprobante") await llegoComprobante(id, u.nombre);
  else if (accion === "sin") await sinComprobante(id);
  else if (accion === "confirmar") await confirmarPago(id, u.nombre);
  else if (accion === "deshacer") await deshacerPago(id);
  else if (accion === "mandar") error = await mandarComoPagar(id);
  VOLVER.forEach((r) => revalidatePath(r));
  redirect(error ? `${volver}?error=${error}` : volver);
}
