"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { AVISOS } from "@/lib/dominio/avisos-app";

/** El usuario tocó OK: ese aviso no le vuelve a salir, en ningún teléfono. */
export async function marcarAvisoVisto(id: string): Promise<boolean> {
  const u = await usuarioActual(), aviso = AVISOS.find((a) => a.id === id);
  if (!u?.sub || !aviso) return false;
  await prisma.avisoVisto.createMany({ data: [{ avisoId: aviso.id, usuarioId: u.sub, nombre: u.nombre ?? "" }], skipDuplicates: true });
  revalidatePath(`/${aviso.app}`, "layout");
  revalidatePath("/admin/avisos-equipo");
  return true;
}
