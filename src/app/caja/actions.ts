"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { crearDocumentoVenta } from "@/lib/facturacion";
import { borrarCookieSesion, usuarioActual } from "@/lib/auth";
import { MEDIOS_PAGO, faltaParaFactura, documentoLegacy } from "@/lib/dominio/ventas";
import { datosCierre, guardarCierreSesion, quedoUltimoCierre, cierreSinContar } from "@/lib/dominio/caja-local";

const fmt = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

type LineaPOS = { productoId: string; cantidad: number; precioUnit: number };

/** Cierra la sesión del cajero. */
export async function logout() {
  await borrarCookieSesion();
  redirect("/login");
}

/** El trabajador pide permiso de acceso al administrador (fuera de horario). */
export async function solicitarAcceso() {
  const u = await usuarioActual();
  if (!u) return;
  // Evita duplicar: si ya hay una pendiente reciente de este usuario, no crea otra.
  const hace15 = new Date(Date.now() - 15 * 60000);
  const existe = await prisma.solicitudAcceso.findFirst({
    where: { usuarioId: u.sub, estado: "pendiente", fecha: { gte: hace15 } },
  });
  if (existe) return;
  await prisma.solicitudAcceso.create({
    data: { rol: u.rol, usuarioId: u.sub, nombreUsuario: u.nombre },
  });
  revalidatePath("/admin");
}

/** Ubicación de la sala (donde vive la caja). */
async function salaId(): Promise<string | null> {
  const s = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ??
    (await prisma.ubicacion.findFirst());
  return s?.id ?? null;
}

/**
 * Sesión de caja abierta de la sala (o null). Si por error quedaron dos abiertas,
 * devuelve SIEMPRE la más antigua, para que se cierre primero esa y no "aparezca"
 * otra con sus montos sin aviso (ver `otrasCajasAbiertas`).
 */
export async function sesionAbierta() {
  const sala = await salaId();
  if (!sala) return null;
  return prisma.sesionCaja.findFirst({ where: { ubicacionId: sala, estado: "abierta" }, orderBy: { fechaApertura: "asc" } });
}

/** Cuántas cajas abiertas hay además de la que se está usando (debería ser 0). */
export async function otrasCajasAbiertas(sesionId: string): Promise<number> {
  const sala = await salaId();
  if (!sala) return 0;
  return prisma.sesionCaja.count({ where: { ubicacionId: sala, estado: "abierta", id: { not: sesionId } } });
}

/** Cliente genérico de mostrador (walk-in). */
async function clienteMostrador() {
  let c = await prisma.negocio.findFirst({ where: { nombreNegocio: "Consumidor Final" } });
  if (!c) {
    c = await prisma.negocio.create({
      data: { nombreContacto: "Consumidor Final", nombreNegocio: "Consumidor Final", whatsapp: "", comuna: "", tipoCliente: "consumidor", estado: "punto_activo", origen: "pos" },
    });
  }
  return c;
}

/** Abre la caja con un fondo inicial. */
export async function abrirCaja(formData: FormData) {
  const fondo = Number(String(formData.get("fondo") ?? "").trim().replace(",", "."));
  if (!Number.isFinite(fondo) || fondo < 0) return;
  if (await sesionAbierta()) return; // ya hay una abierta

  const sala = await salaId();
  if (!sala) return;
  const u = await usuarioActual();

  const desglose = String(formData.get("fondo_desglose") ?? "").trim() || null;
  // Candado: si se toca "Abrir" dos veces (o desde dos equipos a la vez), solo se
  // abre UNA caja. Antes quedaban dos abiertas y, al cerrar una, la otra volvía a
  // mostrar su monto.
  // Si se abre con un monto distinto a lo que quedó en el cajón al último cierre, se anota.
  const quedo = await quedoUltimoCierre();
  const notaApertura =
    quedo && quedo.monto !== fondo
      ? `Apertura: al cierre anterior quedó ${fmt(quedo.monto)} en caja; se abrió con ${fmt(fondo)}`
      : null;
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('benechito_abrir_caja_local'))`;
    const yaAbierta = await tx.sesionCaja.findFirst({ where: { ubicacionId: sala, estado: "abierta" }, select: { id: true } });
    if (yaAbierta) return;
    await tx.sesionCaja.create({
      data: { ubicacionId: sala, usuarioId: u?.sub ?? null, fondoInicial: fondo, estado: "abierta", desgloseApertura: desglose, notas: notaApertura },
    });
  });
  revalidatePath("/caja");
}

/** Venta de mostrador: crea venta pagada, descuenta stock de la sala y la liga a la caja. */
export async function venderCaja(formData: FormData) {
  const medio = String(formData.get("medio") ?? "efectivo").trim();
  if (!(MEDIOS_PAGO as readonly string[]).includes(medio)) return;

  const sesion = await sesionAbierta();
  if (!sesion) return; // no se vende sin caja abierta

  // A dónde volver después (la caja normal o el POS TUU).
  const volverRaw = String(formData.get("volver") ?? "").trim();
  const volver = volverRaw.startsWith("/") ? volverRaw : "/caja";

  let items: LineaPOS[] = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return;
  }
  items = items.filter((i) => i.productoId && i.cantidad > 0 && i.precioUnit >= 0);
  if (items.length === 0) return;

  const subtotal = items.reduce((s, i) => s + i.precioUnit * i.cantidad, 0);
  const descuento = Math.max(0, Math.min(Number(String(formData.get("descuento") ?? "0")) || 0, subtotal));
  const total = subtotal - descuento;

  // Cliente: el elegido en la caja, uno nuevo creado al vuelo, o mostrador.
  const negocioIdSel = String(formData.get("negocioId") ?? "").trim();
  const nuevoNombre = String(formData.get("nuevoNombre") ?? "").trim();
  let cliente;
  if (negocioIdSel) {
    cliente = (await prisma.negocio.findUnique({ where: { id: negocioIdSel } })) ?? (await clienteMostrador());
  } else if (nuevoNombre) {
    // No duplicar: si ya existe uno con ese nombre, se usa.
    cliente =
      (await prisma.negocio.findFirst({ where: { nombreNegocio: { equals: nuevoNombre, mode: "insensitive" } } })) ??
      (await prisma.negocio.create({
        data: {
          nombreNegocio: nuevoNombre,
          nombreContacto: String(formData.get("nuevoContacto") ?? "").trim() || nuevoNombre,
          whatsapp: String(formData.get("nuevoWhatsapp") ?? "").trim(),
          comuna: String(formData.get("nuevaComuna") ?? "").trim(),
          rut: String(formData.get("nuevoRut") ?? "").trim() || null,
          razonSocial: String(formData.get("nuevaRazonSocial") ?? "").trim() || null,
          giro: String(formData.get("nuevoGiro") ?? "").trim() || null,
          tipoCliente: "consumidor",
          estado: "nuevo",
          origen: "pos",
        },
      }));
  } else {
    cliente = await clienteMostrador();
  }

  // Documento tributario elegido (boleta por defecto, como siempre).
  const tipoDoc = String(formData.get("tipoDocumento") ?? "").trim() || "boleta";
  if (tipoDoc === "factura" && faltaParaFactura(cliente).length > 0) {
    redirect(`${volver}?error=factura`);
  }

  const venta = await prisma.venta.create({
    data: {
      negocioId: cliente.id,
      ubicacionId: sesion.ubicacionId,
      sesionCajaId: sesion.id,
      total,
      estadoPago: "pagado",
      documento: documentoLegacy(tipoDoc),
      canal: "local",
      pagos: { create: { medio, monto: total } },
      // El detalle por producto (VentaItem) lo guarda crearDocumentoVenta() más abajo,
      // con los nombres resueltos; sirve para "vendido por producto" e historial con imágenes.
    },
  });

  for (const it of items) {
    await prisma.stock.upsert({
      where: { productoId_ubicacionId: { productoId: it.productoId, ubicacionId: sesion.ubicacionId } },
      update: { cantidad: { decrement: it.cantidad } },
      create: { productoId: it.productoId, ubicacionId: sesion.ubicacionId, cantidad: -it.cantidad },
    });
    await prisma.movimientoStock.create({
      data: { productoId: it.productoId, tipo: "venta", ubicacionOrigenId: sesion.ubicacionId, cantidad: it.cantidad, referencia: venta.id },
    });
  }

  await crearDocumentoVenta({ ventaId: venta.id, negocioId: cliente.id, tipo: tipoDoc, total, items });

  revalidatePath("/caja");
  // El POS de la máquina del local vuelve directo a vender, con el aviso verde de
  // venta guardada (el comprobante no se ve bien en ese navegador y es un paso más).
  if (volver === "/caja/pos") {
    revalidatePath("/caja/pos");
    redirect(`/caja/pos?ok=${encodeURIComponent(venta.id)}`);
  }
  redirect(`/caja/comprobante/${venta.id}?volver=${encodeURIComponent(volver)}`);
}

/**
 * Registra un movimiento de efectivo de la caja (entra o sale) con un motivo.
 * Si es una compra/pago (esGasto), además lo deja como GASTO del local para que
 * quede centralizado en el cierre y en finanzas, atribuido solo al local.
 */
export async function movimientoCaja(formData: FormData) {
  const sesion = await sesionAbierta();
  if (!sesion) return;
  const tipo = String(formData.get("tipo") ?? "").trim();
  const concepto = String(formData.get("concepto") ?? "").trim();
  const monto = Number(String(formData.get("monto") ?? "").trim().replace(",", "."));
  if (!["ingreso", "egreso"].includes(tipo) || !concepto || !Number.isFinite(monto) || monto <= 0) return;

  await prisma.movimientoCaja.create({ data: { sesionCajaId: sesion.id, tipo, concepto, monto } });

  // Compra/pago del local → también queda como gasto del local (finanzas).
  const esGasto = String(formData.get("esGasto") ?? "") === "1" && tipo === "egreso";
  if (esGasto) {
    const categoria = String(formData.get("categoria") ?? "otros").trim() || "otros";
    await prisma.gasto.create({
      data: { concepto, monto, categoria, origen: "caja_local", notas: "Caja Local" },
    });
    revalidatePath("/admin/finanzas");
    revalidatePath("/admin/panorama");
  }
  revalidatePath("/caja");
}

/**
 * Cierra la caja: guarda el arqueo, cuánto queda en el cajón y finaliza la sesión.
 * Cierra exactamente la caja que se estaba mirando (campo oculto `sesionId`) y
 * SIEMPRE sale de la pantalla de cierre: antes, si la caja ya estaba cerrada (doble
 * toque, o se cerró desde otro equipo), se quedaba en la misma pantalla mostrando el
 * monto y pidiendo cerrar otra vez.
 */
export async function cerrarCaja(formData: FormData) {
  const id = String(formData.get("sesionId") ?? "").trim();
  const sesion = await sesionParaCerrar(formData);
  if (!sesion) redirect(id ? `/caja/cierre/listo?id=${encodeURIComponent(id)}` : "/caja");
  if (!(await datosCierre(formData))) redirect("/caja/cierre?error=contado");
  if (await cierreSinContar(sesion, formData)) redirect("/caja/cierre?error=sin_contar");
  await guardarCierreSesion(sesion, formData);
  redirect(`/caja/cierre/listo?id=${encodeURIComponent(sesion.id)}`);
}

/** La caja que el formulario de cierre pidió cerrar (o, si no viene, la abierta). */
export async function sesionParaCerrar(formData: FormData) {
  const id = String(formData.get("sesionId") ?? "").trim();
  if (id) {
    const s = await prisma.sesionCaja.findUnique({ where: { id } });
    return s && s.estado === "abierta" ? s : null;
  }
  return sesionAbierta();
}

/** Cuenta los pedidos que faltan por preparar/entregar (para el aviso en vivo del local). */
export async function contarPedidosPendientes(): Promise<number> {
  // Mismo filtro que la lista de Pedidos del local: el reparto de ruta es del vendedor.
  return prisma.pedido.count({
    where: { estado: { notIn: ["entregado", "finalizado"] }, OR: [{ destino: { not: "reparto" } }, { destino: null }] },
  });
}

/**
 * Agrega un producto DESDE la Caja (local): lo crea con su foto, le pone precio de
 * venta (lista Sala de Ventas) y stock inicial en el inventario del local (Sala).
 * Así aparece solo en "vender" y se descuenta del stock del local al venderlo.
 */
export async function agregarProductoCaja(formData: FormData) {
  const nombre = String(formData.get("nombre") ?? "").trim();
  const linea = String(formData.get("linea") ?? "").trim();
  if (!nombre || !linea) return;
  const tipo = String(formData.get("tipo") ?? "") === "propio" ? "propio" : "reventa";
  const formato = String(formData.get("formato") ?? "").trim() || null;
  const fotoUrl = String(formData.get("fotoUrl") ?? "").trim() || null;
  const precio = Math.max(0, Math.floor(Number(String(formData.get("precio") ?? "0").replace(/\D/g, "")) || 0));
  const stockIni = Math.max(0, Math.floor(Number(String(formData.get("stock") ?? "0").replace(/\D/g, "")) || 0));
  const stockMinimo = Math.max(0, Math.floor(Number(String(formData.get("stockMinimo") ?? "0").replace(/\D/g, "")) || 0));

  const prod = await prisma.producto.create({
    data: {
      nombre, linea, formato, tipo,
      seccion: tipo === "reventa" ? "distribucion" : "propio",
      // Lo que se crea desde la caja es del LOCAL: no aparece en bodega ni en el camión.
      soloLocal: true,
      fotoUrl, activo: true, stockMinimo,
    },
  });

  // Precio de venta en la lista "Sala de Ventas" (para que aparezca en la Caja/POS).
  const salaLista = (await prisma.listaPrecio.findFirst({ where: { canal: "sala" } })) ?? (await prisma.listaPrecio.findFirst({ where: { activo: true } }));
  if (salaLista && precio > 0) {
    await prisma.precioProducto.create({ data: { productoId: prod.id, listaId: salaLista.id, cantidadMinima: 1, precio } });
  }
  // Stock inicial en la Sala de Ventas (inventario del local), con su movimiento auditable.
  const salaUbic = (await prisma.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await prisma.ubicacion.findFirst());
  if (salaUbic && stockIni > 0) {
    await prisma.stock.create({ data: { productoId: prod.id, ubicacionId: salaUbic.id, cantidad: stockIni } });
    await prisma.movimientoStock.create({ data: { productoId: prod.id, tipo: "ingreso", ubicacionDestinoId: salaUbic.id, cantidad: stockIni } });
  }
  revalidatePath("/caja");
  revalidatePath("/admin/productos");
  redirect("/caja");
}

/** Quita un producto de la venta del local (lo desactiva). Reversible desde el admin. */
export async function quitarProductoCaja(formData: FormData) {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;
  await prisma.producto.update({ where: { id }, data: { activo: false } });
  revalidatePath("/caja");
  revalidatePath("/caja/inventario");
  revalidatePath("/admin/productos");
}
