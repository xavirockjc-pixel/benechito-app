"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { anularCompra, pagarCompra } from "@/lib/dominio/compras-local-datos";

async function dueno() {
  const u = await usuarioActual();
  if (!u || !ROLES_FULL.includes(u.rol)) redirect("/admin");
  return u;
}
function volver(id: string, r: { ok: true } | { ok: false; error: string }): never {
  for (const p of ["/admin/compras-local", "/admin/inventario", "/admin/finanzas", "/admin/iva", "/caja", "/caja/llego", "/caja/stock"]) revalidatePath(p);
  redirect(`/admin/compras-local/${id}${r.ok ? "" : `?error=${encodeURIComponent(r.error)}`}`);
}

export async function anular(formData: FormData) {
  const u = await dueno();
  const id = String(formData.get("id") ?? "");
  volver(id, formData.get("seguro") === "si" ? await anularCompra(id, u) : { ok: false, error: "Marca la casilla para anular." });
}

export async function pagada(formData: FormData) {
  await dueno();
  const id = String(formData.get("id") ?? "");
  volver(id, await pagarCompra(id, "transferencia"));
}
