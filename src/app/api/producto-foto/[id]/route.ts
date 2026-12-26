import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** La foto subida de un producto, como imagen: así las listas de la Caja no cargan todas las fotos adentro. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await usuarioActual())) return new Response(null, { status: 401 });
  const p = await prisma.producto.findUnique({ where: { id: (await params).id }, select: { fotoUrl: true, fotoCaja: true } });
  const foto = new URL(req.url).searchParams.has("caja") ? p?.fotoCaja ?? p?.fotoUrl : p?.fotoUrl;
  const m = foto?.match(/^data:(image\/(?:png|jpe?g|webp|gif));base64,(.+)$/);
  if (!m) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(m[2], "base64")), {
    headers: { "content-type": m[1], "cache-control": "private, max-age=604800", "x-content-type-options": "nosniff" },
  });
}
