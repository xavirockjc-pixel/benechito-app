import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { avisosVigentes, type AppConAviso } from "@/lib/dominio/avisos-app";
import RecuadroAviso from "./RecuadroAviso";

/** El aviso de cambios que este usuario todavía no ha visto en su app, de a uno. No tapa nada. */
export default async function AvisoCambios({ app, acento }: { app: AppConAviso; acento?: string }) {
  const avisos = avisosVigentes(app);
  if (avisos.length === 0) return null;
  const u = await usuarioActual();
  if (!u?.sub) return null;
  // Si esto falla, la app abre igual: el aviso sale la próxima vez.
  const vistos = await prisma.avisoVisto.findMany({ where: { usuarioId: u.sub, avisoId: { in: avisos.map((a) => a.id) } }, select: { avisoId: true } }).catch(() => null);
  const a = vistos && avisos.find((x) => !vistos.some((v) => v.avisoId === x.id));
  return a ? <RecuadroAviso key={a.id} id={a.id} titulo={a.titulo} puntos={a.puntos} acento={acento} /> : null;
}
