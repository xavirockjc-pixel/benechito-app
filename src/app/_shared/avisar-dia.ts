"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL, ROLES_TERRENO } from "@/lib/dominio/permisos";
import { avisarDiaDeReparto } from "@/lib/dominio/resumen-sectores";

const VOLVER = ["/caja/pedidos", "/vendedor/pedidos-online", "/admin/pedidos-online"];

/** Le avisa el día de reparto a los pedidos marcados de un sector. */
export async function avisarDia(fd: FormData) {
  const u = await usuarioActual();
  if (!u || ![...ROLES_FULL, ...ROLES_CAJA, ...ROLES_TERRENO].includes(u.rol)) return;
  const v = String(fd.get("volver") ?? ""), volver = VOLVER.includes(v) ? v : VOLVER[0];
  const n = await avisarDiaDeReparto({ clave: String(fd.get("clave") ?? ""), fecha: String(fd.get("fecha") ?? ""), ids: fd.getAll("ids").map(String) });
  VOLVER.forEach((r) => revalidatePath(r));
  redirect(`${volver}?avisados=${n}`);
}
