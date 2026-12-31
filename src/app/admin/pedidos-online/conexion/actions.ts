"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { apagarConexion, crearClave } from "@/lib/dominio/conexion-pedidos";

async function dueno() {
  const u = await usuarioActual();
  if (!u || !ROLES_FULL.includes(u.rol)) redirect("/admin");
  return u;
}
/** Crea una clave nueva. La anterior deja de servir. Se devuelve una sola vez. */
export async function nuevaClave(): Promise<string> {
  const u = await dueno(), clave = await crearClave(u.nombre);
  revalidatePath("/admin/pedidos-online/conexion");
  return clave;
}
export async function apagar() {
  await dueno();
  await apagarConexion();
  revalidatePath("/admin/pedidos-online/conexion");
}
