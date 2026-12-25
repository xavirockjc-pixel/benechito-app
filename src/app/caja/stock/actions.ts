"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { contarLocal } from "@/lib/dominio/compras-local-datos";

/** Guarda lo contado: `n_<producto>` = cuántos hay. Vacío = no se contó. */
export async function guardarConteo(formData: FormData) {
  const u = await usuarioActual();
  if (!u || !(ROLES_CAJA.includes(u.rol) || ROLES_FULL.includes(u.rol))) redirect("/login");
  const items = [...formData.entries()].flatMap(([k, v]) => {
    const crudo = String(v).replace(/\D/g, "");
    return k.startsWith("n_") && crudo !== "" ? [{ id: k.slice(2), cantidad: Number(crudo) }] : [];
  });
  if (items.length === 0) redirect("/caja/stock?contar=1");
  const r = await contarLocal(items, u);
  for (const p of ["/caja", "/caja/stock", "/caja/inventario", "/admin/compras-local", "/admin/inventario"]) revalidatePath(p);
  redirect(`/caja/stock?n=${r.contados}&faltan=${r.faltan}&sobran=${r.sobran}`);
}
