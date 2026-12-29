"use server";
// Acciones del portal del cliente (link personal con token, sin clave).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { notificarTelegram } from "@/lib/telegram";
import { rutaDeComuna } from "@/lib/dominio/sectores";
import { fechasVisita } from "@/lib/dominio/visitas";

const txt = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);

async function negocioDe(token: string) {
  if (!token || token.length < 10) return null;
  return prisma.negocio.findUnique({
    where: { portalToken: token },
    select: { id: true, nombreNegocio: true, whatsapp: true, comuna: true, sector: true },
  });
}

/** El cliente agenda su próxima visita (día de ruta) y cuenta qué necesita. */
export async function agendarVisita(formData: FormData) {
  const token = txt(formData, "token", 80);
  const n = await negocioDe(token);
  if (!n) return;
  const fechaTxt = txt(formData, "fecha", 20);
  const nota = txt(formData, "nota", 500);
  const ruta = rutaDeComuna(n.sector || n.comuna);
  const opciones = fechasVisita(ruta.clave);
  const elegida = opciones.find((o) => o.valor === fechaTxt);
  if (!elegida) redirect(`/portal/cliente/${token}?visita=error#visita`);
  // Una visita pendiente por cliente: si ya tenía una, se reemplaza.
  await prisma.agenda.updateMany({
    where: { negocioId: n.id, tipo: "visita", estado: "pendiente", canal: "portal" },
    data: { estado: "cancelado" },
  });
  await prisma.agenda.create({
    data: {
      titulo: `🗓️ Visita · ${n.nombreNegocio}${ruta.label ? ` (${ruta.label})` : ""}`,
      fecha: elegida.fecha,
      tipo: "visita",
      estado: "pendiente",
      negocioId: n.id,
      destino: "reparto",
      canal: "portal",
      notas: [elegida.fijo ? null : "Sin día fijo de ruta: confirmar cuando se junten pedidos de la zona.", nota ? `Necesita: ${nota}` : null].filter(Boolean).join("\n") || null,
    },
  });
  await prisma.actividad.create({
    data: { negocioId: n.id, tipo: "visita", descripcion: `Agendó visita desde el portal para el ${elegida.label}${nota ? `: ${nota}` : ""}` },
  }).catch(() => {});
  await notificarTelegram(`🗓️ *Visita agendada desde el portal*\n\n🏪 ${n.nombreNegocio} · ${n.whatsapp}\n📌 ${ruta.label}\n📅 ${elegida.label}${nota ? `\n📝 ${nota}` : ""}`).catch(() => {});
  revalidatePath(`/portal/cliente/${token}`);
  revalidatePath("/admin/preventa");
  redirect(`/portal/cliente/${token}?visita=ok#visita`);
}

/** El cliente cancela la visita que había agendado. */
export async function cancelarVisita(formData: FormData) {
  const token = txt(formData, "token", 80);
  const id = txt(formData, "id", 40);
  const n = await negocioDe(token);
  if (!n || !id) return;
  await prisma.agenda.updateMany({ where: { id, negocioId: n.id, tipo: "visita", estado: "pendiente" }, data: { estado: "cancelado" } });
  await prisma.actividad.create({ data: { negocioId: n.id, tipo: "visita", descripcion: "Canceló su visita desde el portal" } }).catch(() => {});
  revalidatePath(`/portal/cliente/${token}`);
  revalidatePath("/admin/preventa");
  redirect(`/portal/cliente/${token}#visita`);
}

/** El cliente deja sus datos de facturación (todo negocio puede pedir factura). */
export async function guardarDatosFactura(formData: FormData) {
  const token = txt(formData, "token", 80);
  const n = await negocioDe(token);
  if (!n) return;
  const rut = txt(formData, "rut", 20);
  const razonSocial = txt(formData, "razonSocial", 120);
  const giro = txt(formData, "giro", 120);
  const direccionFacturacion = txt(formData, "direccionFacturacion", 200);
  const emailFacturacion = txt(formData, "emailFacturacion", 120);
  if (!rut || !razonSocial || !giro) redirect(`/portal/cliente/${token}?factura=faltan#factura`);
  await prisma.negocio.update({
    where: { id: n.id },
    data: {
      requiereFactura: true,
      tipoDocumentoDefault: "factura",
      rut,
      razonSocial,
      giro,
      direccionFacturacion: direccionFacturacion || null,
      emailFacturacion: emailFacturacion || null,
    },
  });
  await prisma.actividad.create({ data: { negocioId: n.id, tipo: "datos", descripcion: "Dejó sus datos de facturación en el portal" } }).catch(() => {});
  revalidatePath(`/portal/cliente/${token}`);
  redirect(`/portal/cliente/${token}?factura=ok#factura`);
}

/** El socio decide si aparece en la Red de negocios Benechito (página pública). */
export async function cambiarRed(formData: FormData) {
  const token = txt(formData, "token", 80);
  const n = await negocioDe(token);
  if (!n) return;
  const si = formData.get("mostrar") === "si";
  await prisma.negocio.update({ where: { id: n.id }, data: { mostrarEnRed: si } });
  await prisma.actividad.create({ data: { negocioId: n.id, tipo: "datos", descripcion: si ? "Aceptó aparecer en la Red de negocios" : "Pidió no aparecer en la Red de negocios" } }).catch(() => {});
  if (si) {
    const punto = await prisma.negocio.findUnique({ where: { id: n.id }, select: { puntoDistribucion: true } });
    await notificarTelegram(
      punto?.puntoDistribucion
        ? `📦 *${n.nombreNegocio}* aceptó aparecer como Punto de distribución en la Red (${n.comuna}).`
        : `🗺️ *${n.nombreNegocio}* quiere aparecer en la Red de negocios Benechito (${n.comuna}).`,
    ).catch(() => {});
  }
  revalidatePath(`/portal/cliente/${token}`);
  revalidatePath("/red");
  redirect(`/portal/cliente/${token}#red`);
}
