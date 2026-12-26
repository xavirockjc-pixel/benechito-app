"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { MAX_ARCHIVO, avisarFacturaPedida, clienteDeFactura, enviarFactura, guardarFactura, leerDatosFactura, pedirFacturaDeVenta, tipoDeArchivo } from "@/lib/dominio/facturas";
import { leerTextoFactura, noCalza, rutCalza, type LeidoFactura } from "@/lib/dominio/facturas-calculo";

async function dueno() {
  const u = await usuarioActual();
  if (!u || !ROLES_FULL.includes(u.rol)) redirect("/admin");
  return u;
}
const txt = (fd: FormData, k: string, n = 40) => String(fd.get(k) ?? "").trim().slice(0, n);
const entero = (v: string) => (/^\d{1,3}(\.\d{3})+$|^\d+$/.test(v) ? Number(v.replace(/\./g, "")) : NaN);
function refrescar(id?: string) {
  for (const r of ["/admin/facturas", "/admin/facturas/mes", "/vendedor/facturar", "/vendedor", ...(id ? [`/admin/facturas/${id}`] : [])]) revalidatePath(r);
}
export type Resultado = { ok: boolean; texto: string };

/** El texto del PDF se lee aquí mismo, sin mandarlo a ninguna parte. null = no tiene texto o es una foto. */
async function leerPdf(datos: Uint8Array): Promise<LeidoFactura | null> {
  try {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const { text } = await extractText(await getDocumentProxy(datos.slice()), { mergePages: true });
    return text.trim().length > 30 ? leerTextoFactura(text) : null;
  } catch {
    return null;
  }
}
async function archivoDe(fd: FormData): Promise<{ datos: Uint8Array<ArrayBuffer>; tipo: string } | string | null> {
  const f = fd.get("archivo");
  if (!(f instanceof File) || f.size === 0) return null;
  if (f.size > MAX_ARCHIVO) return "Ese archivo es muy pesado. Usa el PDF de la factura.";
  const datos = new Uint8Array(await f.arrayBuffer()), tipo = tipoDeArchivo(datos);
  return tipo ? { datos, tipo } : "Ese archivo no sirve. Sube el PDF de la factura, o una foto.";
}

/** Lee el PDF elegido para llenar los datos y revisar que sea la factura de esta venta. No guarda nada. */
export async function leerFactura(fd: FormData): Promise<{ ok: true; leido: LeidoFactura | null } | { ok: false; error: string }> {
  await dueno();
  const a = await archivoDe(fd);
  if (!a || typeof a === "string") return { ok: false, error: a ?? "Elige el archivo de la factura." };
  return { ok: true, leido: a.tipo === "application/pdf" ? await leerPdf(a.datos) : null };
}

/** Guarda la factura que hizo el dueño y, si lo pidió, la manda al cliente. */
export async function subirFactura(fd: FormData): Promise<Resultado & { guardada?: boolean; avisos?: string[] }> {
  await dueno();
  const id = txt(fd, "id"), numero = txt(fd, "numero").replace(/^0+/, ""), fecha = txt(fd, "fecha"), mandar = txt(fd, "mandar") === "si";
  const neto = entero(txt(fd, "neto")), iva = entero(txt(fd, "iva")), total = entero(txt(fd, "total"));
  if (!/^\d{1,10}$/.test(numero)) return { ok: false, texto: "Falta el número de la factura." };
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? new Date(`${fecha}T12:00:00`) : null;
  if (!dia || Number.isNaN(dia.getTime())) return { ok: false, texto: "Falta la fecha de la factura." };
  if (dia.getTime() > Date.now() + 36 * 3600_000) return { ok: false, texto: "La fecha de la factura todavía no llega." };
  if (![neto, iva, total].every((n) => Number.isInteger(n) && n >= 0 && n < 1e9) || total <= 0) return { ok: false, texto: "Revisa el neto, el IVA y el total." };
  const archivo = await archivoDe(fd);
  if (typeof archivo === "string") return { ok: false, texto: archivo };

  const d = await prisma.documentoVenta.findUnique({ where: { id }, select: { rutCalza: true, correoEnvio: true, telefonoEnvio: true, venta: { select: { total: true } }, negocio: { select: { rut: true } } } });
  if (!d) return { ok: false, texto: "Esa factura ya no está." };
  if (mandar && !d.correoEnvio && !d.telefonoEnvio) return { ok: false, texto: "Falta a dónde mandarla: un WhatsApp o un correo." };
  // Se compara de nuevo aquí con el archivo que llegó. Si algo no calza, tiene que decir que está bien igual.
  const leido = archivo?.tipo === "application/pdf" ? await leerPdf(archivo.datos) : null;
  const avisos = noCalza({ total, neto, iva, ruts: leido?.ruts ?? null }, { total: Number(d.venta.total), rut: d.negocio.rut });
  if (avisos.length > 0 && txt(fd, "igual") !== "si") return { ok: false, texto: "", avisos };

  const g = await guardarFactura(id, { numero, fecha: dia, neto, iva, total, rutCalza: archivo ? rutCalza(leido?.ruts ?? [], d.negocio.rut) : d.rutCalza, archivo });
  if (!g.ok) return { ok: false, texto: g.error };
  const e = mandar ? await enviarFactura(id) : { ok: true, texto: "Guardada. No se ha mandado." };
  refrescar(id);
  return { ...e, guardada: true };
}

/** Manda (o vuelve a mandar) una factura ya subida. */
export async function mandarFactura(id: string): Promise<Resultado> {
  await dueno();
  const r = await enviarFactura(String(id));
  refrescar(String(id));
  return r;
}

/** Corrige los datos del cliente y a dónde se manda esta factura. */
export async function completarDatos(fd: FormData): Promise<Resultado> {
  await dueno();
  const id = txt(fd, "id"), datos = leerDatosFactura(fd);
  if (!datos) return { ok: false, texto: "Falta el RUT, o a dónde mandarla." };
  const d = await prisma.documentoVenta.findUnique({ where: { id }, select: { negocioId: true, correoEnvio: true, telefonoEnvio: true } });
  if (!d) return { ok: false, texto: "Esa factura ya no está." };
  const cambio = (d.correoEnvio ?? "") !== datos.correo || (d.telefonoEnvio ?? "") !== datos.telefono;
  await clienteDeFactura({ ...datos, clienteId: d.negocioId });
  await prisma.documentoVenta.update({ where: { id }, data: { correoEnvio: datos.correo || null, telefonoEnvio: datos.telefono || null, ...(cambio ? { envioEstado: null, envioDetalle: null } : {}) } });
  refrescar(id);
  return { ok: true, texto: "Guardado." };
}

/** Ya no la quieren: la venta queda con boleta. Solo si la factura no se ha hecho. */
export async function pasarABoleta(fd: FormData) {
  await dueno();
  const id = txt(fd, "id");
  const d = await prisma.documentoVenta.findUnique({ where: { id }, select: { ventaId: true, negocioId: true } });
  if (!d) return;
  const r = await prisma.documentoVenta.updateMany({ where: { id, tipo: "factura", estado: "pendiente", archivo: null }, data: { tipo: "boleta", avisoEstado: null } });
  if (r.count === 1) {
    await prisma.venta.update({ where: { id: d.ventaId }, data: { documento: "boleta" } });
    if ((await prisma.documentoVenta.count({ where: { negocioId: d.negocioId, tipo: "factura", estado: "pendiente" } })) === 0) await prisma.negocio.update({ where: { id: d.negocioId }, data: { facturarPendiente: false, facturarNota: null } });
  }
  refrescar();
  redirect("/admin/facturas");
}

/** Se subió la que no era: la quita y vuelve a quedar por hacer. Lo ya mandado no se puede deshacer. */
export async function quitarFactura(fd: FormData) {
  const u = await dueno();
  const id = txt(fd, "id");
  const d = await prisma.documentoVenta.findUnique({ where: { id }, select: { ventaId: true, folio: true, tipo: true, venta: { select: { total: true } } } });
  if (!d || d.tipo !== "factura") return;
  const total = Number(d.venta.total), neto = Math.round(total / 1.19);
  await prisma.$transaction([
    prisma.facturaArchivo.deleteMany({ where: { documentoId: id } }),
    prisma.documentoVenta.update({ where: { id }, data: { estado: "pendiente", folio: null, fechaEmision: null, fechaEnvio: null, canalEnvio: null, enlaceToken: null, urlPdf: null, rutCalza: null, envioEstado: null, envioDetalle: null, envioEn: null, montoNeto: neto, iva: total - neto, montoTotal: total } }),
    prisma.venta.update({ where: { id: d.ventaId }, data: { facturada: false, folioFactura: null } }),
    prisma.auditoria.create({ data: { usuarioId: u.sub, accion: "quitar_factura", entidad: "DocumentoVenta", entidadId: id, detalle: JSON.stringify({ numero: d.folio }) } }),
  ]);
  refrescar(id);
  redirect(`/admin/facturas/${id}`);
}

/** Pide la factura de una venta que ya estaba hecha. */
export async function pedirDeVenta(fd: FormData) {
  const u = await dueno();
  const datos = leerDatosFactura(fd), venta = txt(fd, "ventaId");
  if (!datos) redirect(`/admin/facturas/otra?venta=${encodeURIComponent(venta)}&error=datos`);
  const id = await pedirFacturaDeVenta(venta, datos, u.nombre);
  refrescar();
  redirect(id ? `/admin/facturas/${id}` : "/admin/facturas/otra");
}

/** Vuelve a mandar el aviso que no salió. */
export async function reintentarAviso(fd: FormData) {
  await dueno();
  await avisarFacturaPedida(txt(fd, "id"));
  refrescar(txt(fd, "id"));
}

/** El total de boletas del mes según el SII o la máquina, para comparar. Vacío = se borra. */
export async function guardarBoletas(fd: FormData) {
  const u = await dueno();
  const mes = txt(fd, "mes"), total = entero(txt(fd, "total")), cantidad = entero(txt(fd, "cantidad"));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) return;
  if (Number.isNaN(total)) await prisma.boletasMes.deleteMany({ where: { mes } });
  else if (total < 2e9) {
    const data = { total, cantidad: Number.isInteger(cantidad) && cantidad < 1e7 ? cantidad : null, anotadoPor: u.nombre };
    await prisma.boletasMes.upsert({ where: { mes }, create: { mes, ...data }, update: data });
  }
  refrescar();
  redirect(`/admin/facturas/mes?mes=${mes}`);
}
