// Facturas pedidas en la venta. La persona que vende anota el RUT y a dónde mandarla; al dueño le
// llega un WhatsApp; él hace la factura a mano, la sube, y desde aquí sale al cliente.
// La app no emite ni firma nada ante el SII.
import { randomBytes } from "crypto";
import type { Negocio, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { site } from "@/lib/config";
import { enviarArchivoWhatsApp, enviarWhatsApp } from "@/lib/whatsapp";
import { enviarCorreo, porqueCorreo } from "@/lib/correo";
import { celular, leerNumeros, numeroQueManda, porque } from "./avisos-pedido";
import { netoDe } from "./facturas-calculo";
import { limpiarRut, rutValido } from "./rut";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
export const MOSTRADOR = "Consumidor Final";

/* ------------------------------ Lo que se anota en la venta ------------------------------ */

export type DatosFactura = {
  /** El cliente ya elegido en la venta. Vacío = se busca por el RUT. */ clienteId: string;
  rut: string; correo: string; telefono: string;
  razonSocial: string; giro: string; direccion: string; comuna: string;
};

const CORREO = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/;
export const correoValido = (v: string) => v.length <= 120 && CORREO.test(v);

/** Lee el bloque Factura del formulario. null = no venía o le falta el RUT o a dónde mandarla. */
export function leerDatosFactura(fd: FormData): DatosFactura | null {
  const l = (k: string, n = 120) => String(fd.get(k) ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const rut = rutValido(l("facRut", 20)), correo = l("facCorreo").toLowerCase(), tel = l("facTelefono", 24);
  const telefono = tel ? celular(tel) : "";
  if (!rut || telefono === null || (correo && !correoValido(correo)) || (!correo && !telefono)) return null;
  return { clienteId: l("facCliente", 40), rut, correo, telefono, razonSocial: l("facRazonSocial"), giro: l("facGiro"), direccion: l("facDireccion"), comuna: l("facComuna", 60) };
}

const conRut = async (rut: string) => {
  const r = await prisma.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Negocio" WHERE ltrim(upper(regexp_replace(coalesce("rut", ''), '[^0-9kK]', '', 'g')), '0') = ${limpiarRut(rut)} AND "nombreNegocio" <> ${MOSTRADOR} ORDER BY "updatedAt" DESC LIMIT 1`;
  return r[0]?.id ?? null;
};

/** Lo que se sabe de un cliente para su factura, por RUT o por su ficha. */
export async function buscarClienteFactura(o: { rut?: string; id?: string }) {
  const rut = o.rut ? rutValido(o.rut) : null;
  const id = o.id || (rut ? await conRut(rut) : null);
  const n = id ? await prisma.negocio.findUnique({ where: { id } }) : null;
  if (!n || n.nombreNegocio === MOSTRADOR) return null;
  // A dónde se le mandó la última, si no, lo de su ficha.
  const ultima = await prisma.documentoVenta.findFirst({ where: { negocioId: n.id, tipo: "factura", OR: [{ correoEnvio: { not: null } }, { telefonoEnvio: { not: null } }] }, orderBy: { createdAt: "desc" }, select: { correoEnvio: true, telefonoEnvio: true } });
  return {
    id: n.id, nombre: n.razonSocial || n.nombreNegocio, rut: rutValido(n.rut) ?? n.rut ?? "",
    correo: (ultima ? ultima.correoEnvio : n.emailFacturacion) ?? "",
    telefono: (ultima ? ultima.telefonoEnvio : celular(n.whatsapp)) ?? "",
    razonSocial: n.razonSocial ?? "", giro: n.giro ?? "", direccion: n.direccionFacturacion || n.direccion || "", comuna: n.comuna ?? "",
  };
}
export type ClienteFactura = NonNullable<Awaited<ReturnType<typeof buscarClienteFactura>>>;

/**
 * El cliente de la factura: el elegido, el que ya tenía ese RUT o uno nuevo. Lo escrito se guarda en
 * su ficha para la próxima; lo que quedó vacío no borra lo que había.
 */
export async function clienteDeFactura(d: DatosFactura): Promise<Negocio> {
  const elegido = d.clienteId ? await prisma.negocio.findUnique({ where: { id: d.clienteId } }) : null;
  const id = elegido && elegido.nombreNegocio !== MOSTRADOR ? elegido.id : await conRut(d.rut);
  const datos = {
    rut: d.rut,
    ...(d.razonSocial ? { razonSocial: d.razonSocial } : {}), ...(d.giro ? { giro: d.giro } : {}),
    ...(d.direccion ? { direccionFacturacion: d.direccion } : {}), ...(d.correo ? { emailFacturacion: d.correo } : {}),
  };
  if (id) {
    const n = await prisma.negocio.findUniqueOrThrow({ where: { id } });
    // El WhatsApp y la comuna de la ficha los usa la ruta: solo se llenan si estaban vacíos.
    return prisma.negocio.update({ where: { id }, data: { ...datos, ...(!n.whatsapp && d.telefono ? { whatsapp: d.telefono } : {}), ...(!n.comuna && d.comuna ? { comuna: d.comuna } : {}) } });
  }
  const nombre = d.razonSocial || `Cliente ${d.rut}`;
  return prisma.negocio.create({ data: { ...datos, nombreNegocio: nombre, nombreContacto: nombre, whatsapp: d.telefono, comuna: d.comuna, tipoCliente: "consumidor", estado: "nuevo", origen: "pos" } });
}

/** Qué falta para poder hacerla. El RUT es lo único que se exige al vender. */
export function faltaParaHacerla(n: { rut: string | null; razonSocial: string | null; giro: string | null; direccionFacturacion: string | null; direccion: string | null; comuna: string }): string[] {
  return [!n.rut && "RUT", !n.razonSocial && "razón social", !n.giro && "giro", !(n.direccionFacturacion || n.direccion) && "dirección", !n.comuna && "comuna"].filter((x): x is string => Boolean(x));
}

/** Pide la factura de una venta que ya se había hecho (con boleta o sin documento). Devuelve su factura. */
export async function pedirFacturaDeVenta(ventaId: string, d: DatosFactura, pedidaPor: string | null): Promise<string | null> {
  const v = await prisma.venta.findUnique({ where: { id: ventaId }, select: { id: true, total: true, negocioId: true, negocio: { select: { nombreNegocio: true } }, documentos: { orderBy: { createdAt: "desc" } } } });
  if (!v) return null;
  const ya = v.documentos.find((x) => x.tipo === "factura");
  if (ya) return ya.id;
  // Si la venta ya era de un cliente, sigue siendo de él; la de mostrador pasa al de la factura.
  const cliente = await clienteDeFactura({ ...d, clienteId: v.negocio.nombreNegocio === MOSTRADOR ? d.clienteId : v.negocioId });
  const total = Number(v.total), neto = netoDe(total);
  const data = { negocioId: cliente.id, tipo: "factura", estado: "pendiente", folio: null, montoNeto: neto, iva: total - neto, montoTotal: total, correoEnvio: d.correo || null, telefonoEnvio: d.telefono || null, pedidaPor };
  const boleta = v.documentos.find((x) => ["boleta", "sin_documento"].includes(x.tipo));
  return prisma.$transaction(async (tx) => {
    await tx.venta.update({ where: { id: v.id }, data: { documento: "factura", negocioId: cliente.id } });
    return (boleta ? await tx.documentoVenta.update({ where: { id: boleta.id }, data }) : await tx.documentoVenta.create({ data: { ventaId: v.id, ...data } })).id;
  });
}

/* ------------------------------ El aviso al dueño ------------------------------ */

const bonito = (n: string) => n.replace(/^56(9)(\d{4})(\d{4})$/, "$1 $2 $3");
export const aDonde = (d: { telefonoEnvio: string | null; correoEnvio: string | null }) => [d.telefonoEnvio && `WhatsApp ${bonito(d.telefonoEnvio)}`, d.correoEnvio].filter(Boolean).join(" y ");

/** WhatsApp al dueño apenas piden una factura. Va al número de Pedidos online > Avisos. No lanza. */
export async function avisarFacturaPedida(documentoId: string): Promise<void> {
  let estado = "fallo", detalle: string | null = "no se pudo mandar";
  try {
    const d = await prisma.documentoVenta.findUnique({ where: { id: documentoId }, include: { negocio: true } });
    if (!d) return;
    const { dueno } = await leerNumeros();
    if (!dueno) { estado = "sin_numero"; detalle = null; }
    else if (dueno === (await numeroQueManda()).numero) detalle = "tu número es el mismo que manda los avisos";
    else {
      const falta = faltaParaHacerla(d.negocio);
      const mensaje = [
        `🧾 *Piden factura*${d.pedidaPor ? ` (la anotó ${d.pedidaPor})` : ""}`, "",
        d.negocio.razonSocial || d.negocio.nombreNegocio, `RUT ${d.negocio.rut ?? "sin anotar"}`, `Total ${CLP(Number(d.montoTotal))}`,
        `Se manda a: ${aDonde(d) || "falta a dónde"}`, ...(falta.length ? [`Falta: ${falta.join(", ")}`] : []), "",
        `Datos y dónde subirla: https://${site.web}/admin/facturas/${d.id}`,
      ].join("\n");
      const r = await enviarWhatsApp({ telefono: dueno, mensaje });
      estado = r.ok ? "enviado" : r.motivo === "tiempo" ? "duda" : "fallo";
      detalle = r.ok ? null : porque(r.motivo);
    }
  } catch (e) {
    console.error("[aviso factura]", e instanceof Error ? e.name : "error");
  }
  await prisma.documentoVenta.update({ where: { id: documentoId }, data: { avisoEstado: estado, avisoDetalle: detalle, avisoEn: new Date() } }).catch(() => {});
}

/* ------------------------------ El archivo y el envío al cliente ------------------------------ */

export const MAX_ARCHIVO = 3_500_000;
/** Qué es el archivo según su contenido, no según el nombre. */
export function tipoDeArchivo(b: Uint8Array): "application/pdf" | "image/jpeg" | "image/png" | null {
  const inicio = String.fromCharCode(...b.slice(0, 1024));
  if (inicio.includes("%PDF-")) return "application/pdf";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  return inicio.startsWith("\x89PNG\r\n") ? "image/png" : null;
}

export type FacturaSubida = { numero: string; fecha: Date; neto: number; iva: number; total: number; rutCalza: boolean | null; archivo: { datos: Uint8Array<ArrayBuffer>; tipo: string } | null };

/** Guarda la factura hecha y la deja unida a la venta que la pidió. */
export async function guardarFactura(documentoId: string, f: FacturaSubida): Promise<{ ok: true } | { ok: false; error: string }> {
  const d = await prisma.documentoVenta.findUnique({ where: { id: documentoId }, select: { id: true, tipo: true, ventaId: true, negocioId: true, enlaceToken: true, archivo: { select: { id: true } } } });
  if (!d || d.tipo !== "factura") return { ok: false, error: "Esa factura ya no está." };
  if (!f.archivo && !d.archivo) return { ok: false, error: "Falta el archivo de la factura." };
  return prisma.$transaction(async (tx) => {
    // Un número de factura no se repite: dos subidas a la vez se ordenan aquí.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('benechito_factura_numero'))`;
    const otra = await tx.documentoVenta.findFirst({ where: { id: { not: d.id }, tipo: "factura", folio: f.numero }, select: { negocio: { select: { razonSocial: true, nombreNegocio: true } } } });
    if (otra) return { ok: false as const, error: `La factura ${f.numero} ya está subida, en ${otra.negocio.razonSocial || otra.negocio.nombreNegocio}.` };
    const token = d.enlaceToken ?? randomBytes(16).toString("hex");
    await tx.documentoVenta.update({
      where: { id: d.id },
      data: { estado: "emitido", folio: f.numero, fechaEmision: f.fecha, montoNeto: f.neto, iva: f.iva, montoTotal: f.total, rutCalza: f.rutCalza, enlaceToken: token, urlPdf: `/f/${token}/archivo`, mensajeError: null },
    });
    if (f.archivo) {
      const archivo = { nombre: `Factura ${f.numero} ${site.nombre}.${f.archivo.tipo === "application/pdf" ? "pdf" : f.archivo.tipo === "image/png" ? "png" : "jpg"}`, tipo: f.archivo.tipo, datos: f.archivo.datos };
      await tx.facturaArchivo.upsert({ where: { documentoId: d.id }, create: { documentoId: d.id, ...archivo }, update: archivo });
    }
    await tx.venta.update({ where: { id: d.ventaId }, data: { facturada: true, folioFactura: f.numero, documento: "factura" } });
    await sinRecordatorio(tx, d.negocioId);
    return { ok: true as const };
  });
}

/** Borra el "falta facturar" de la ficha solo si no le queda otra pendiente. */
async function sinRecordatorio(tx: Prisma.TransactionClient, negocioId: string) {
  const quedan = await tx.documentoVenta.count({ where: { negocioId, tipo: "factura", estado: "pendiente" } });
  if (quedan === 0) await tx.negocio.update({ where: { id: negocioId }, data: { facturarPendiente: false, facturarNota: null } });
}

/**
 * Manda la factura al cliente, por cada lado que dejó. Se aparta antes de mandar: dos toques no la
 * mandan dos veces. Devuelve lo que pasó, en palabras simples.
 */
export async function enviarFactura(documentoId: string): Promise<{ ok: boolean; texto: string }> {
  const hace5 = new Date(Date.now() - 5 * 60_000);
  // Si antes salió por un lado y falló por el otro, ahora va solo por el que faltó.
  const antes = await prisma.documentoVenta.findUnique({ where: { id: documentoId }, select: { envioEstado: true, canalEnvio: true } });
  const yaSalio = antes?.envioEstado === "parcial" ? antes.canalEnvio : null;
  const mio = await prisma.documentoVenta.updateMany({
    where: { id: documentoId, tipo: "factura", archivo: { isNot: null }, OR: [{ envioEstado: null }, { envioEstado: { not: "enviando" } }, { envioEn: { lt: hace5 } }] },
    data: { envioEstado: "enviando", envioEn: new Date() },
  });
  if (mio.count === 0) return { ok: false, texto: "Ya se está mandando." };
  let estado = "fallo", texto = "No se pudo mandar.", canal: string | null = null;
  try {
    const d = await prisma.documentoVenta.findUniqueOrThrow({ where: { id: documentoId }, include: { archivo: true, negocio: { select: { razonSocial: true, nombreNegocio: true } } } });
    const a = d.archivo!, cliente = d.negocio.razonSocial || d.negocio.nombreNegocio;
    const mensaje = `Hola ${cliente}, aquí está tu factura N° ${d.folio} de ${site.nombre} por ${CLP(Number(d.montoTotal))}. ¡Gracias por tu compra!`;
    const salidas: { lado: string; canal: string; ok: boolean; duda: boolean; por: string }[] = [];
    if (d.telefonoEnvio && yaSalio !== "whatsapp") {
      const r = await enviarArchivoWhatsApp({ telefono: d.telefonoEnvio, nombre: cliente, texto: mensaje, archivoNombre: a.nombre, archivoTipo: a.tipo, base64: Buffer.from(a.datos).toString("base64") });
      salidas.push({ lado: `WhatsApp ${bonito(d.telefonoEnvio)}`, canal: "whatsapp", ok: r.ok, duda: r.motivo === "tiempo", por: porque(r.motivo) });
    }
    if (d.correoEnvio && yaSalio !== "email") {
      const r = await enviarCorreo({ para: d.correoEnvio, asunto: `Factura N° ${d.folio} de ${site.nombre}`, texto: `${mensaje}\n\n${site.nombre}\n${site.web}`, adjunto: { nombre: a.nombre, tipo: a.tipo, datos: a.datos } });
      salidas.push({ lado: d.correoEnvio, canal: "email", ok: r.ok, duda: r.motivo === "tiempo", por: porqueCorreo(r.motivo) });
    }
    const bien = salidas.filter((s) => s.ok), mal = salidas.filter((s) => !s.ok);
    if (salidas.length === 0) texto = "Falta a dónde mandarla: un WhatsApp o un correo.";
    else {
      estado = mal.length === 0 ? "enviado" : bien.length > 0 ? "parcial" : mal.some((s) => s.duda) ? "duda" : "fallo";
      texto = [bien.length ? `Enviada a ${bien.map((s) => s.lado).join(" y ")}.` : "", ...mal.map((s) => `${s.duda ? "No se sabe si llegó" : "No salió"} a ${s.lado}: ${s.por}.`)].filter(Boolean).join(" ");
      if (bien.length) canal = bien.length > 1 || yaSalio ? "ambos" : bien[0].canal;
      else if (yaSalio) estado = "parcial";
    }
  } catch (e) {
    console.error("[enviar factura]", e instanceof Error ? e.name : "error");
  }
  await prisma.documentoVenta.update({ where: { id: documentoId }, data: { envioEstado: estado, envioDetalle: texto, envioEn: new Date(), ...(canal ? { fechaEnvio: new Date(), canalEnvio: canal } : {}) } });
  return { ok: estado === "enviado", texto };
}

/** La venta ya tiene su factura subida: no se anula sin quitarla antes. Devuelve el número. */
export async function facturaSubida(ventaId: string): Promise<string | null> {
  const d = await prisma.documentoVenta.findFirst({ where: { ventaId, tipo: "factura", archivo: { isNot: null } }, select: { folio: true } });
  return d ? d.folio ?? "" : null;
}

/** Entrega el archivo sin que quede guardado en buscadores ni en el camino. */
export function respuestaArchivo(a: { nombre: string; tipo: string; datos: Uint8Array<ArrayBuffer> } | null): Response {
  if (!a) return new Response("No encontrada", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(a.datos, { headers: {
    "Content-Type": a.tipo, "Content-Disposition": `inline; filename="${a.nombre.replace(/[^\w .-]/g, "")}"`,
    "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "X-Content-Type-Options": "nosniff",
  } });
}
