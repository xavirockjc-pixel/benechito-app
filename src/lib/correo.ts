// Correo saliente, desde la cuenta del negocio. Solo funciona si el dueño puso CORREO_USUARIO y
// CORREO_CLAVE en el servidor (en Gmail, una "contraseña de aplicación", no la clave de la cuenta).
// Sin eso no se manda nada y quien llama lo dice en pantalla.
import { site } from "@/lib/config";

const cfg = () => ({
  usuario: (process.env.CORREO_USUARIO ?? "").trim(),
  clave: (process.env.CORREO_CLAVE ?? "").replace(/\s+/g, ""),
  servidor: (process.env.CORREO_SERVIDOR ?? "").trim() || "smtp.gmail.com",
  puerto: Number(process.env.CORREO_PUERTO) || 465,
});

export const correoActivo = () => Boolean(cfg().usuario && cfg().clave);

export type Adjunto = { nombre: string; tipo: string; datos: Uint8Array };

/** Manda un correo. No lanza: devuelve por qué no salió. */
export async function enviarCorreo(c: { para: string; asunto: string; texto: string; adjunto?: Adjunto }): Promise<{ ok: boolean; motivo: string }> {
  const { usuario, clave, servidor, puerto } = cfg();
  if (!usuario || !clave) return { ok: false, motivo: "sin_configurar" };
  try {
    const { createTransport } = await import("nodemailer");
    const local = servidor === "127.0.0.1" || servidor === "localhost";
    const t = createTransport({
      host: servidor, port: puerto, secure: puerto === 465, requireTLS: puerto !== 465 && !local,
      auth: { user: usuario, pass: clave }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 25_000,
    });
    const r = await t.sendMail({
      from: { name: site.nombre, address: usuario }, to: { name: "", address: c.para }, subject: c.asunto, text: c.texto,
      attachments: c.adjunto ? [{ filename: c.adjunto.nombre, contentType: c.adjunto.tipo, content: Buffer.from(c.adjunto.datos) }] : [],
    });
    return r.rejected.length > 0 ? { ok: false, motivo: "rechazado" } : { ok: true, motivo: "ok" };
  } catch (e) {
    const x = e as { code?: string; command?: string };
    // Si se cortó después de entregar el mensaje, puede que igual haya salido.
    if (x.code === "ETIMEDOUT" && x.command === "DATA") return { ok: false, motivo: "tiempo" };
    return { ok: false, motivo: x.code === "EAUTH" ? "clave" : x.code === "EENVELOPE" ? "rechazado" : "error_red" };
  }
}

export function porqueCorreo(motivo: string): string {
  if (motivo === "sin_configurar") return "falta conectar el correo en el servidor";
  if (motivo === "clave") return "la clave del correo no sirve";
  if (motivo === "rechazado") return "ese correo no existe o no lo recibió";
  if (motivo === "tiempo") return "el correo no respondió a tiempo";
  return "no se pudo conectar con el correo";
}
