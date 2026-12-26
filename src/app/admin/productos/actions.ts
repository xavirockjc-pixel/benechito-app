"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL, ROLES_BODEGA, ROLES_CAJA, ROLES_PRODUCCION } from "@/lib/dominio/permisos";

const val = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return v ? String(v).trim() : "";
};

/** Obtiene (o crea) la lista de precios de un canal/perfil. */
async function listaDeCanal(canal: string, nombre: string) {
  const existe = await prisma.listaPrecio.findFirst({ where: { canal, activo: true } });
  if (existe) return existe;
  return prisma.listaPrecio.create({ data: { canal, nombre, activo: true } });
}

/** Guarda los precios por PERFIL de un producto (Local unitario/minorista/mayorista, Reparto, Distribuidor, Tienda). */
export async function guardarPreciosPerfil(formData: FormData) {
  const id = val(formData, "id");
  if (!id) return;
  const { PERFILES_PRECIO, canalLabel } = await import("@/lib/dominio/precios");
  for (const perfil of PERFILES_PRECIO) {
    const raw = String(formData.get(`precio_${perfil.id}`) ?? "").replace(/[^0-9]/g, "");
    const lista = await listaDeCanal(perfil.id, canalLabel[perfil.id] ?? perfil.label);
    if (raw === "") {
      // Vacío = quitar ese precio (el producto no se vende en ese perfil).
      await prisma.precioProducto.deleteMany({ where: { productoId: id, listaId: lista.id, cantidadMinima: 1 } });
      continue;
    }
    const precio = Number(raw);
    const ya = await prisma.precioProducto.findFirst({ where: { productoId: id, listaId: lista.id, cantidadMinima: 1 } });
    if (ya) await prisma.precioProducto.update({ where: { id: ya.id }, data: { precio } });
    else await prisma.precioProducto.create({ data: { productoId: id, listaId: lista.id, precio, cantidadMinima: 1 } });
  }
  revalidatePath(`/admin/productos/${id}`);
  revalidatePath("/admin/precios");
  revalidatePath("/tienda");
  revalidatePath("/vendedor");
  revalidatePath("/caja");
  redirect(`/admin/productos/${id}?precios=1`);
}

/** Guarda la foto de un producto (imagen subida y comprimida a data URL). */
export async function guardarFotoProducto(formData: FormData) {
  const id = val(formData, "id");
  const fotoUrl = String(formData.get("fotoUrl") ?? "");
  if (!id) return;
  // Solo acepta data URL de imagen (subida) o una URL http; evita basura.
  const ok = fotoUrl.startsWith("data:image/") || fotoUrl.startsWith("http");
  await prisma.producto.update({ where: { id }, data: { fotoUrl: ok ? fotoUrl : null } });
  revalidatePath("/admin/productos/imagenes");
  revalidatePath("/admin/productos");
  revalidatePath("/caja/fotos");
  revalidatePath("/caja");
  revalidatePath("/bodega");
  revalidatePath("/tienda");
}

/** Mantiene Producto.fotoUrl = primera foto de la galería (para los lugares con 1 imagen). */
async function sincronizarPrincipal(productoId: string) {
  const primera = await prisma.productoFoto.findFirst({ where: { productoId }, orderBy: [{ orden: "asc" }, { createdAt: "asc" }] });
  await prisma.producto.update({ where: { id: productoId }, data: { fotoUrl: primera?.url ?? null } });
}

/** Agrega una foto a la galería del producto (varias, en orden de subida). */
export async function agregarFotoProducto(formData: FormData) {
  const id = val(formData, "id");
  const url = String(formData.get("fotoUrl") ?? "");
  if (!id || !(url.startsWith("data:image/") || url.startsWith("http"))) return;
  const max = await prisma.productoFoto.aggregate({ where: { productoId: id }, _max: { orden: true } });
  await prisma.productoFoto.create({ data: { productoId: id, url, orden: (max._max.orden ?? -1) + 1 } });
  await sincronizarPrincipal(id);
  revalidatePath("/admin/productos/imagenes");
  revalidatePath("/admin/productos");
  revalidatePath("/tienda");
  revalidatePath("/vendedor");
}

/** Quita una foto de la galería. */
export async function quitarFotoProducto(formData: FormData) {
  const fotoId = val(formData, "fotoId");
  if (!fotoId) return;
  const foto = await prisma.productoFoto.findUnique({ where: { id: fotoId }, select: { productoId: true } });
  if (!foto) return;
  await prisma.productoFoto.delete({ where: { id: fotoId } });
  await sincronizarPrincipal(foto.productoId);
  revalidatePath("/admin/productos/imagenes");
  revalidatePath("/admin/productos");
  revalidatePath("/tienda");
  revalidatePath("/vendedor");
}

/** Guarda las reglas de cantidad de la tienda (mínimo/máximo/paso/mín. reparto) de un producto. */
export async function guardarReglasTienda(formData: FormData) {
  const id = val(formData, "id");
  if (!id) return;
  const min = Math.max(1, Math.floor(Number(val(formData, "minTienda")) || 1));
  const maxRaw = Math.floor(Number(val(formData, "maxTienda")) || 0);
  const max = maxRaw > 0 && maxRaw >= min ? maxRaw : 0;
  const paso = Math.max(1, Math.floor(Number(val(formData, "pasoTienda")) || 1));
  const minReparto = Math.max(0, Math.floor(Number(val(formData, "minReparto")) || 0));
  await prisma.producto.update({ where: { id }, data: { minTienda: min, maxTienda: max, pasoTienda: paso, minReparto } });
  revalidatePath("/admin/productos/imagenes");
  revalidatePath("/tienda");
}

/** Guarda los sabores del producto para la tienda (separados por coma). */
export async function guardarSaboresTienda(formData: FormData) {
  const id = val(formData, "id");
  if (!id) return;
  const raw = String(formData.get("saboresTienda") ?? "");
  const limpio = raw.split(/[,\n]/).map((s) => s.trim()).filter(Boolean).join(", ");
  await prisma.producto.update({ where: { id }, data: { saboresTienda: limpio || null } });
  revalidatePath("/admin/productos/imagenes");
  revalidatePath("/tienda");
}

const listaSabores = (s: string | null) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/** Marca/desmarca un sabor como disponible hoy (para que el cliente vea solo los que hay). */
export async function toggleSaborDisponible(formData: FormData) {
  if (!(await esEquipo())) return;
  const id = val(formData, "id");
  const sabor = val(formData, "sabor");
  if (!id || !sabor) return;
  const prod = await prisma.producto.findUnique({ where: { id }, select: { saboresNoDisp: true } });
  if (!prod) return;
  const noDisp = new Set(listaSabores(prod.saboresNoDisp));
  if (noDisp.has(sabor)) noDisp.delete(sabor); // estaba no disponible → ahora disponible
  else noDisp.add(sabor); // estaba disponible → ahora no
  await prisma.producto.update({ where: { id }, data: { saboresNoDisp: [...noDisp].join(", ") || null } });
  revalidatePath("/admin/productos/disponibilidad");
  revalidarSabores();
}

/** Marca TODOS los sabores de un producto como disponibles (limpia el "no disponible"). */
export async function marcarTodosDisponibles(formData: FormData) {
  if (!(await esEquipo())) return;
  const id = val(formData, "id");
  if (!id) return;
  await prisma.producto.update({ where: { id }, data: { saboresNoDisp: null } });
  revalidatePath("/admin/productos/disponibilidad");
  revalidarSabores();
}

/**
 * Marca TODOS los sabores de un producto como agotados de una vez (no queda nada de
 * ese producto hoy). En la tienda sale "Sin sabores hoy" y no se puede pedir.
 * Usa los sabores propios del producto o, si no tiene, los de su línea (como la tienda).
 */
export async function marcarTodosAgotados(formData: FormData) {
  if (!(await esEquipo())) return;
  const id = val(formData, "id");
  if (!id) return;
  const prod = await prisma.producto.findUnique({ where: { id }, select: { saboresTienda: true, linea: true } });
  if (!prod) return;
  let sabores = listaSabores(prod.saboresTienda);
  if (sabores.length === 0) {
    const deLinea = await prisma.sabor.findMany({ where: { activo: true, linea: prod.linea }, select: { nombre: true } });
    sabores = deLinea.map((s) => s.nombre);
  }
  if (sabores.length === 0) return;
  await prisma.producto.update({ where: { id }, data: { saboresNoDisp: sabores.join(", ") } });
  revalidatePath("/admin/productos/disponibilidad");
  revalidarSabores();
}

/** Quien cambia sabores, promos y recargos debe tener sesión del equipo (no un cliente). */
async function esEquipo() {
  const u = await usuarioActual();
  return !!u && [...ROLES_FULL, ...ROLES_BODEGA, ...ROLES_CAJA, ...ROLES_PRODUCCION].includes(u.rol);
}
/** Refresca la tienda y las pestañas de sabores del local y de bodega. */
function revalidarSabores() {
  revalidatePath("/tienda");
  revalidatePath("/caja/sabores");
  revalidatePath("/bodega/sabores");
}

/** Revisión diaria: quien arma los pedidos confirma que ya marcó los sabores de hoy. */
export async function marcarSaboresRevisados() {
  if (!(await esEquipo())) return;
  const u = await usuarioActual();
  const e = await prisma.empresa.findFirst({ select: { id: true } });
  if (!e) return;
  await prisma.empresa.update({ where: { id: e.id }, data: { saboresRevisadosEn: new Date(), saboresRevisadosPor: u?.nombre ?? null } });
  revalidarSabores();
  // Quita el aviso amarillo de arriba en la caja y en bodega.
  revalidatePath("/caja", "layout");
  revalidatePath("/bodega", "layout");
}

/** Recargo (pesos) cuando el cliente elige el sabor en vez de "al azar". */
export async function guardarRecargoSabor(formData: FormData) {
  if (!(await esEquipo())) return;
  const id = val(formData, "id");
  if (!id) return;
  const n = Math.round(Number(String(formData.get("recargo") ?? "0").replace(/[^0-9]/g, "")) || 0);
  await prisma.producto.update({ where: { id }, data: { recargoSabor: Math.max(0, Math.min(n, 100000)) } });
  revalidarSabores();
}

/** Activa (se puede pedir) o deja en "Pronto" (se ve, pero no se puede pedir) un producto de la tienda. */
export async function toggleTiendaPronto(formData: FormData) {
  if (!(await esEquipo())) return;
  const id = val(formData, "id");
  if (!id) return;
  const prod = await prisma.producto.findUnique({ where: { id }, select: { tiendaPronto: true } });
  if (!prod) return;
  await prisma.producto.update({ where: { id }, data: { tiendaPronto: !prod.tiendaPronto } });
  revalidarSabores();
}

/** Activa/desactiva la opción "Mixto al azar" de un producto. */
export async function togglePermiteMixto(formData: FormData) {
  if (!(await esEquipo())) return;
  const id = val(formData, "id");
  if (!id) return;
  const prod = await prisma.producto.findUnique({ where: { id }, select: { permiteMixto: true } });
  if (!prod) return;
  await prisma.producto.update({ where: { id }, data: { permiteMixto: !prod.permiteMixto } });
  revalidatePath("/admin/productos/disponibilidad");
  revalidarSabores();
}

/** Marca/desmarca un producto para la tienda (toggle rápido desde la galería). */
export async function togglePublicarTienda(formData: FormData) {
  const id = val(formData, "id");
  if (!id) return;
  const p = await prisma.producto.findUnique({ where: { id }, select: { publicarTienda: true, soloLocal: true } });
  if (!p || (!p.publicarTienda && p.soloLocal)) return; // lo del local no va en la página
  await prisma.producto.update({ where: { id }, data: { publicarTienda: !p.publicarTienda } });
  revalidatePath("/admin/productos/imagenes");
  revalidatePath("/tienda");
}

/** Distribución y reventa son solo del local, igual que lo marcado así a mano. */
function esSoloLocal(formData: FormData) {
  return formData.get("soloLocal") === "si" || val(formData, "tipo") === "reventa" || val(formData, "seccion") === "distribucion";
}

/** Alta de un producto del catálogo. */
export async function crearProducto(formData: FormData) {
  const nombre = val(formData, "nombre");
  const linea = val(formData, "linea");
  if (!nombre || !linea) return;

  await prisma.producto.create({
    data: {
      nombre,
      linea,
      base: val(formData, "base") || null,
      formato: val(formData, "formato") || null,
      sku: val(formData, "sku") || null,
      codigoBarras: val(formData, "codigoBarras") || null,
      categoria: val(formData, "categoria") || null,
      tipo: val(formData, "tipo") === "reventa" ? "reventa" : "propio",
      seccion: ["propio", "distribucion", "ruta", "promo"].includes(val(formData, "seccion")) ? val(formData, "seccion") : "propio",
      // Distribución/reventa = solo Local (se ocultan de vendedor, bodega y producción; quedan en el panel).
      soloLocal: esSoloLocal(formData),
      publicarTienda: formData.get("publicarTienda") === "si" && !esSoloLocal(formData),
      stockMinimo: Math.max(0, Math.floor(Number(val(formData, "stockMinimo")) || 0)),
      descripcion: val(formData, "descripcion") || null,
      fotoUrl: String(formData.get("fotoUrl") ?? "").trim() || null,
      costo: val(formData, "costo") ? Number(val(formData, "costo")) : null,
      activo: formData.get("activo") === "si",
    },
  });

  revalidatePath("/admin/productos");
  revalidatePath("/admin/precios");
  redirect("/admin/productos");
}

/**
 * Elimina un producto. Si está referenciado en pedidos/reposiciones/góndolas
 * (no se puede borrar sin perder historial), lo DESACTIVA en vez de romper.
 */
export async function eliminarProducto(formData: FormData) {
  const id = val(formData, "id");
  if (!id) return;

  try {
    await prisma.producto.delete({ where: { id } });
  } catch (e) {
    // FK constraint → el producto tiene historial; se desactiva.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") {
      await prisma.producto.update({ where: { id }, data: { activo: false } });
    } else {
      throw e;
    }
  }

  revalidatePath("/admin/productos");
  revalidatePath("/admin/precios");
  redirect("/admin/productos");
}

/** Edición de un producto existente. */
export async function actualizarProducto(formData: FormData) {
  const id = val(formData, "id");
  const nombre = val(formData, "nombre");
  const linea = val(formData, "linea");
  if (!id || !nombre || !linea) return;
  const antes = await prisma.producto.findUnique({ where: { id }, select: { publicarTienda: true } });

  await prisma.producto.update({
    where: { id },
    data: {
      nombre,
      linea,
      base: val(formData, "base") || null,
      formato: val(formData, "formato") || null,
      sku: val(formData, "sku") || null,
      codigoBarras: val(formData, "codigoBarras") || null,
      categoria: val(formData, "categoria") || null,
      tipo: val(formData, "tipo") === "reventa" ? "reventa" : "propio",
      seccion: ["propio", "distribucion", "ruta", "promo"].includes(val(formData, "seccion")) ? val(formData, "seccion") : "propio",
      // Distribución/reventa = solo Local (se ocultan de vendedor, bodega y producción; quedan en el panel).
      soloLocal: esSoloLocal(formData),
      // Lo del local no va en la página; lo que ya estaba publicado no se saca solo.
      publicarTienda: formData.get("publicarTienda") === "si" && (!esSoloLocal(formData) || Boolean(antes?.publicarTienda)),
      stockMinimo: Math.max(0, Math.floor(Number(val(formData, "stockMinimo")) || 0)),
      descripcion: val(formData, "descripcion") || null,
      fotoUrl: String(formData.get("fotoUrl") ?? "").trim() || null,
      costo: val(formData, "costo") ? Number(val(formData, "costo")) : null,
      activo: formData.get("activo") === "si",
    },
  });

  revalidatePath("/admin/productos");
  revalidatePath("/admin/precios");
  redirect("/admin/productos");
}
