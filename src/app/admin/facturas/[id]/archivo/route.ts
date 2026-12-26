import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { respuestaArchivo } from "@/lib/dominio/facturas";

/** El archivo de la factura, para el dueño. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!ROLES_FULL.includes((await usuarioActual())?.rol ?? "")) return new Response("No encontrada", { status: 404 });
  const { id } = await params;
  return respuestaArchivo(await prisma.facturaArchivo.findUnique({ where: { documentoId: id } }));
}
