"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { baseUrl } from "@/lib/base-url";
import { ROLES_CAJA, ROLES_FULL, ROLES_TERRENO } from "@/lib/dominio/permisos";
import { pedirQueElija, ponerDia } from "@/lib/dominio/agendar-pedido";

const VOLVER = ["/caja/pedidos", "/caja/pos/pedidos", "/vendedor/pedidos-online", "/admin/pedidos-online", "/admin/pedidos-online/calendario"];
const txt = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** Pone el día de un pedido o le manda al cliente el enlace para que lo elija. */
export async function guardarDia(fd: FormData) {
  const u = await usuarioActual();
  if (!u || ![...ROLES_FULL, ...ROLES_CAJA, ...ROLES_TERRENO].includes(u.rol)) return;
  const v = txt(fd, "volver"), volver = VOLVER.includes(v) ? v : VOLVER[0], elige = txt(fd, "accion") === "elige", pedidoId = txt(fd, "pedidoId");
  const error = elige ? await pedirQueElija({ pedidoId, base: await baseUrl() }) : await ponerDia({ pedidoId, fecha: txt(fd, "fecha"), hora: txt(fd, "hora") });
  VOLVER.forEach((r) => revalidatePath(r));
  redirect(`${volver}?${error ? `error=${error}` : `hecho=${elige ? "elige" : "dia"}`}`);
}
