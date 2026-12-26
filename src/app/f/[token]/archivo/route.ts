import { prisma } from "@/lib/prisma";
import { respuestaArchivo } from "@/lib/dominio/facturas";

/** El archivo de la factura, para quien tiene el enlace que se le mandó. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{24,64}$/.test(token)) return respuestaArchivo(null);
  return respuestaArchivo(await prisma.facturaArchivo.findFirst({ where: { documento: { enlaceToken: token } } }));
}
