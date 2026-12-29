"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { notificarTelegram } from "@/lib/telegram";

/** Busca un negocio por los últimos dígitos del teléfono, sin importar espacios o el +56. */
async function negocioPorTelefono(cola: string): Promise<string | null> {
  if (cola.length < 6) return null;
  const r = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Negocio" WHERE right(regexp_replace(coalesce(whatsapp, ''), '\\D', '', 'g'), ${cola.length}::int) = ${cola} ORDER BY "createdAt" ASC LIMIT 1`;
  return r[0]?.id ?? null;
}

/** Últimos 8 dígitos del teléfono, para no duplicar clientes por el prefijo. */
function colaTelefono(v: string): string {
  return (v || "").replace(/\D/g, "").slice(-8);
}

// Tipo de negocio que se registra → clasificación comercial (lista de precios por defecto).
const TIPO_CLIENTE: Record<string, string> = {
  revendedor: "revendedor",
  distribuidor: "distribuidor",
  negocio: "negocio_retiro",
  otro: "prospecto",
};
const TIPO_LABEL: Record<string, string> = {
  revendedor: "Revendedor / ruta",
  distribuidor: "Distribuidor",
  negocio: "Negocio con local",
  otro: "Otro",
};
const COMPRA_LABEL: Record<string, string> = { dulce: "Dulces", helado: "Helados", ambos: "Dulces y helados" };

/**
 * Registro público desde el Portal de Negocios (/portal). Cualquier revendedor,
 * distribuidor o negocio se da de alta solo; queda como cliente "nuevo" (origen
 * portal) en el CRM y le llega el aviso al dueño por Telegram para aprobarlo.
 */
export async function registrarNegocioPortal(formData: FormData) {
  const nombreNegocio = String(formData.get("nombreNegocio") ?? "").trim();
  const nombreContacto = String(formData.get("nombreContacto") ?? "").trim();
  const whatsapp = String(formData.get("whatsapp") ?? "").trim();
  const comuna = String(formData.get("comuna") ?? "").trim();
  const direccion = String(formData.get("direccion") ?? "").trim();
  const tipo = String(formData.get("tipo") ?? "otro").trim();
  const compra = String(formData.get("compra") ?? "").trim(); // dulce | helado | ambos
  const observaciones = String(formData.get("observaciones") ?? "").trim();
  // Datos de facturación (todo negocio puede pedir factura).
  const rut = String(formData.get("rut") ?? "").trim().slice(0, 20);
  const razonSocial = String(formData.get("razonSocial") ?? "").trim().slice(0, 120);
  const giro = String(formData.get("giro") ?? "").trim().slice(0, 120);
  const emailFacturacion = String(formData.get("emailFacturacion") ?? "").trim().slice(0, 120);
  // Permiso para aparecer en la Red (solo al inscribirse por primera vez; después lo cambia en su portal).
  const mostrarEnRed = formData.get("mostrarEnRed") === "on";
  const lat = Number(String(formData.get("lat") ?? "").trim());
  const lng = Number(String(formData.get("lng") ?? "").trim());
  const tieneUbic = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;

  if (!nombreNegocio || !whatsapp) redirect("/portal?error=datos");

  const tipoCliente = TIPO_CLIENTE[tipo] ?? "prospecto";

  // Evita duplicar: si ya existe un negocio con ese WhatsApp, lo actualiza.
  const cola = colaTelefono(whatsapp);
  const existente = cola.length >= 6
    ? await prisma.negocio.findUnique({ where: { id: (await negocioPorTelefono(cola)) ?? "" }, select: { id: true, rut: true, razonSocial: true, giro: true, emailFacturacion: true, latitud: true, direccion: true } })
    : null;

  const datos = {
    nombreNegocio,
    nombreContacto: nombreContacto || nombreNegocio,
    whatsapp,
    comuna: comuna || "—",
    direccion: direccion || null,
    tipoCliente,
    compra: compra || null,
    observaciones: observaciones || null,
    ...(tieneUbic ? { latitud: lat, longitud: lng } : {}),
    // Solo se guardan si los escribió (no borra datos que ya tenía).
    ...(rut ? { rut, requiereFactura: true, tipoDocumentoDefault: "factura" } : {}),
    ...(razonSocial ? { razonSocial } : {}),
    ...(giro ? { giro } : {}),
    ...(emailFacturacion ? { emailFacturacion } : {}),
    ...(mostrarEnRed ? { mostrarEnRed: true } : {}),
  };

  let negocioId: string;
  // Solo un negocio NUEVO entra directo a su portal: si el WhatsApp ya existía, no se
  // muestra la cuenta (cualquiera podría escribir el teléfono de otro).
  let tokenNuevo: string | null = null;
  if (existente) {
    await prisma.negocio.update({
      where: { id: existente.id },
      // Cliente que ya existía: cualquiera podría escribir su teléfono, así que NO se cambian su
      // nombre, comuna ni tipo de cliente (eso lo revisa el equipo con el aviso).
      // Solo se completan datos que le faltaban.
      data: {
        ...(rut && !existente.rut ? { rut, requiereFactura: true, tipoDocumentoDefault: "factura" } : {}),
        ...(razonSocial && !existente.razonSocial ? { razonSocial } : {}),
        ...(giro && !existente.giro ? { giro } : {}),
        ...(emailFacturacion && !existente.emailFacturacion ? { emailFacturacion } : {}),
        ...(direccion && !existente.direccion ? { direccion } : {}),
        ...(tieneUbic && existente.latitud == null ? { latitud: lat, longitud: lng } : {}),
      },
    });
    negocioId = existente.id;
  } else {
    tokenNuevo = randomBytes(12).toString("hex");
    const nuevo = await prisma.negocio.create({
      data: { ...datos, estado: "nuevo", origen: "portal", portalToken: tokenNuevo },
    });
    negocioId = nuevo.id;
  }

  await prisma.actividad.create({
    data: { negocioId, tipo: "registro", descripcion: existente
      ? `Volvió a registrarse en el Portal (ya era cliente). Escribió: ${nombreNegocio}, ${comuna || "sin comuna"}${direccion ? `, ${direccion}` : ""} (${TIPO_LABEL[tipo] ?? tipo}). No se cambiaron sus datos.`
      : `Registro por el Portal de Negocios (${TIPO_LABEL[tipo] ?? tipo})` },
  }).catch(() => {});

  // Aviso al dueño para revisar/aprobar al nuevo cliente.
  {
    const ubicMsg = tieneUbic ? `\n📍 Ubicación: https://www.google.com/maps?q=${lat},${lng}` : "";
    await notificarTelegram(
      `🤝 *${existente ? "Cliente que ya existía se registró en el Portal (revisa si hay que cambiar algo)" : "Nuevo negocio en el Portal"} · Benechito*\n\n🏪 ${nombreNegocio}\n👤 ${nombreContacto || "—"} · ${whatsapp}\n🏷️ ${TIPO_LABEL[tipo] ?? tipo}${compra ? ` · ${COMPRA_LABEL[compra] ?? compra}` : ""}\n📌 ${comuna || "—"}${direccion ? ` · ${direccion}` : ""}${ubicMsg}${rut ? `\n🧾 RUT ${rut}${razonSocial ? ` · ${razonSocial}` : ""}` : ""}${observaciones ? `\n📝 ${observaciones}` : ""}\n\n🐝 Revísalo en benechito.com/admin/negocios`,
    );
  }

  revalidatePath("/admin/negocios");
  if (tokenNuevo) redirect(`/portal/cliente/${tokenNuevo}?bienvenido=1`);
  redirect("/portal/gracias");
}
