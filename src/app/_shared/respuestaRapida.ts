"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { parseCampos, avisosDe } from "@/lib/dominio/checklists";

/** Solo rutas internas de la app (evita redirigir a otro sitio). */
function rutaSegura(v: string, porDefecto: string): string {
  return v.startsWith("/") && !v.startsWith("//") ? v : porDefecto;
}

/**
 * Guarda un check-in o revisión rápida (botones Sí/No grandes). Si viene un trabajador
 * (tablet compartido de producción), queda a su nombre; si no, a nombre de quien inició sesión.
 * Vuelve a la pantalla con ?r=<id> para mostrar "todo bien" o qué hacer con cada aviso.
 */
export async function guardarRespuestaRapida(formData: FormData) {
  const formularioId = String(formData.get("formularioId") ?? "").trim();
  const volver = rutaSegura(String(formData.get("volver") ?? "").trim(), "/");
  if (!formularioId) return;

  const form = await prisma.formulario.findUnique({ where: { id: formularioId } });
  if (!form) return;

  const campos = parseCampos(form.campos);
  const respuestas: Record<string, string> = {};
  for (const c of campos) respuestas[c.id] = String(formData.get(`c_${c.id}`) ?? "").trim();

  const u = await usuarioActual();
  const trabajadorId = String(formData.get("trabajadorId") ?? "").trim();
  let nombre = u?.nombre ?? null;
  if (trabajadorId) {
    const t = await prisma.trabajador.findUnique({ where: { id: trabajadorId }, select: { id: true, nombre: true } });
    if (t) {
      nombre = t.nombre;
      // Se guarda junto a las respuestas (sin cambiar la base): quién hizo el check-in en el tablet.
      respuestas.__trabajadorId = t.id;
    }
  }
  const avisos = avisosDe(campos, respuestas);
  if (avisos.length) respuestas.__avisos = String(avisos.length);

  const r = await prisma.formularioRespuesta.create({
    data: {
      formularioId,
      usuarioId: u?.sub ?? null,
      usuarioNombre: nombre,
      rol: form.rol,
      respuestas: JSON.stringify(respuestas),
      notas: String(formData.get("notas") ?? "").trim() || null,
    },
  });

  revalidatePath(volver);
  revalidatePath("/admin/formularios/respuestas");
  redirect(`${volver}?r=${r.id}`);
}
