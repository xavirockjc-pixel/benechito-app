"use server";

import { ESTADOS_CERRADOS } from "@/lib/dominio/pedidos";
import { normal, seccionDe, seccionPorId } from "@/lib/dominio/secciones-local";
import { contarLocal, nombreCorto } from "@/lib/dominio/compras-local-datos";
import { CATALOGO_LOCAL, esPropioDelLocal, preciosEditables, vendeLaPagina } from "@/lib/dominio/catalogo-caja";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { crearDocumentoVenta } from "@/lib/facturacion";
import { borrarCookieSesion, usuarioActual } from "@/lib/auth";
import { ROLES_CAJA, ROLES_FULL } from "@/lib/dominio/permisos";
import { MEDIOS_PAGO, documentoLegacy } from "@/lib/dominio/ventas";
import { clienteDeFactura, leerDatosFactura } from "@/lib/dominio/facturas";
import { descontarVenta, repartirTuyYo } from "@/lib/dominio/venta-local";
import { SKUS_TUYYO, TUYYO, esTuyYo, grupoTuyYo } from "@/lib/dominio/tuyyo-caja";
import { CLAVE_VENTA, type FalloVenta } from "@/lib/dominio/venta-en-curso";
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

/**
 * Venta de mostrador: crea venta pagada, descuenta stock de la sala y la liga a la caja.
 * Se guarda al tocar cómo paga, sin otro paso. Sin medio de pago no entra.
 * Si no se guarda, devuelve por qué, para que quien vende lo vea: nunca falla en silencio.
 */
export async function venderCaja(formData: FormData): Promise<FalloVenta | void> {
  const medio = String(formData.get("medio") ?? "").trim();
  if (!(MEDIOS_PAGO as readonly string[]).includes(medio)) return "confirmar";

  const sesion = await sesionAbierta();
  if (!sesion) return "cerrada";

  // A dónde volver después (la caja normal o el POS TUU).
  const volverRaw = String(formData.get("volver") ?? "").trim();
  const volver = volverRaw.startsWith("/") ? volverRaw : "/caja";

  let items: LineaPOS[] = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return "incompleta";
  }
  items = items.filter((i) => i.productoId && i.cantidad > 0 && i.precioUnit >= 0);
  if (items.length === 0) return "vacia";

  // La misma venta mandada otra vez (se cortó internet justo al guardar) no se anota dos veces.
  const clave = String(formData.get("clave") ?? "");
  const id = CLAVE_VENTA.test(clave) ? clave : undefined;
  if (id && (await prisma.venta.findUnique({ where: { id }, select: { id: true } }))) redirect(volver === "/caja/pos" ? `/caja/pos?ok=${id}` : `/caja?vendido=${id}`);

  const subtotal = items.reduce((s, i) => s + i.precioUnit * i.cantidad, 0);
  const descuento = Math.max(0, Math.min(Number(String(formData.get("descuento") ?? "0")) || 0, subtotal));
  const total = subtotal - descuento;

  // Documento tributario elegido (boleta por defecto). La factura trae su cliente por RUT; si le
  // falta el RUT o a dónde mandarla, no se vende: nada quedó guardado y se puede corregir.
  const tipoDoc = String(formData.get("tipoDocumento") ?? "").trim() || "boleta";
  const factura = tipoDoc === "factura" ? leerDatosFactura(formData) : null;
  if (tipoDoc === "factura" && !factura) redirect(`${volver}?error=factura`);

  // Cliente: el de la factura, el elegido en la caja, uno nuevo creado al vuelo, o mostrador.
  const negocioIdSel = String(formData.get("negocioId") ?? "").trim();
  const nuevoNombre = String(formData.get("nuevoNombre") ?? "").trim();
  let cliente;
  if (factura) {
    cliente = await clienteDeFactura(factura);
  } else if (negocioIdSel) {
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
          tipoCliente: "consumidor",
          estado: "nuevo",
          origen: "pos",
        },
      }));
  } else {
    cliente = await clienteMostrador();
  }

  const venta = await prisma.venta.create({
    data: {
      ...(id ? { id } : {}),
      negocioId: cliente.id,
      ubicacionId: sesion.ubicacionId,
      sesionCajaId: sesion.id,
      total,
      estadoPago: "pagado",
      documento: documentoLegacy(tipoDoc),
      canal: "local",
      motivoDescuento: descuento > 0 ? String(formData.get("motivoDescuento") ?? "").trim().slice(0, 60) || null : null,
      pagos: { create: { medio, monto: total } },
      // El detalle por producto (VentaItem) lo guarda crearDocumentoVenta() más abajo,
      // con los nombres resueltos; sirve para "vendido por producto" e historial con imágenes.
    },
  });

  // Una promo descuenta lo que trae (30 Tú y Yo), no "1 promo".
  await descontarVenta(prisma, { ventaId: venta.id, ubicacionId: sesion.ubicacionId, lineas: await repartirTuyYo(prisma, sesion.ubicacionId, items) });

  // El Tú y Yo se anota sin decir de qué tipo era: no se sabe, y así no cuenta como surtido.
  const unTuyYo = grupoTuyYo(await prisma.producto.findMany({ where: { sku: { in: SKUS_TUYYO }, activo: true }, select: { id: true, nombre: true, sku: true, seccion: true } }))?.base.id;
  const conNombre = items.map((i) => (i.productoId === unTuyYo ? { ...i, nombre: TUYYO } : i));
  await crearDocumentoVenta({ ventaId: venta.id, negocioId: cliente.id, tipo: tipoDoc, total, items: conNombre, ...(factura ? { factura: { ...factura, pedidaPor: (await usuarioActual())?.nombre } } : {}) });

  revalidatePath("/caja");
  // El POS de la máquina del local vuelve directo a vender, con el aviso verde de
  // venta guardada (el comprobante no se ve bien en ese navegador y es un paso más).
  if (volver === "/caja/pos") {
    revalidatePath("/caja/pos");
    redirect(`/caja/pos?ok=${encodeURIComponent(venta.id)}`);
  }
  // Todas vuelven a vender, también la factura: la hace el dueño y sale desde Facturas.
  // El comprobante queda en la lista de ventas del día.
  if (volver !== "/caja") redirect(`/caja/comprobante/${venta.id}?volver=${encodeURIComponent(volver)}`);
  redirect(`/caja?vendido=${encodeURIComponent(venta.id)}`);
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
    where: { estado: { notIn: ESTADOS_CERRADOS }, OR: [{ destino: { not: "reparto" } }, { destino: null }] },
  });
}

/**
 * Agrega un producto DESDE la Caja (local): lo crea con su foto, le pone precio de
 * venta (lista Sala de Ventas) y stock inicial en el inventario del local (Sala).
 * Así aparece solo en "vender" y se descuenta del stock del local al venderlo.
 */
export async function agregarProductoCaja(formData: FormData) {
  const texto = (k: string) => String(formData.get(k) ?? "").trim();
  const numero = (k: string) => Math.min(100_000_000, Number(texto(k).replace(/\D/g, "")) || 0);
  const nombre = texto("nombre").slice(0, 80), seccion = seccionPorId(texto("seccion"));
  const precio = numero("precio"), stockMinimo = numero("stockMinimo");
  const contado = texto("stock") !== "", stockIni = numero("stock");
  if (!nombre || !(await atiendeLocal())) return;
  const tipo = texto("tipo") === "propio" ? "propio" : "reventa";

  // Si ya está, no se repite: se avisa y se abre su sección.
  const iguales = await prisma.producto.findMany({ where: CATALOGO_LOCAL, select: { id: true, nombre: true, formato: true, linea: true, categoria: true, seccion: true, seccionCaja: true, ocultoCaja: true, publicarTienda: true, tiendaPronto: true } });
  const ya = iguales.find((p) => normal(nombreCorto(p.nombre, p.formato)) === normal(nombreCorto(nombre, texto("formato"))) && !esTuyYo(p.nombre))
    ?? (esTuyYo(nombre) ? iguales.find((p) => vendeLaPagina(p) && esTuyYo(p.nombre)) : undefined);
  if (ya?.ocultoCaja && !vendeLaPagina(ya)) {
    await prisma.producto.update({ where: { id: ya.id }, data: { ocultoCaja: false } });
    refrescarProductos();
    redirect(`/caja?seccion=${seccionDe(ya)}&nuevo=${ya.id}`);
  }
  if (ya) redirect(`/caja?seccion=${seccionDe(ya)}&ya=${ya.id}`);

  if (!seccion || seccion.id === "promos" || precio <= 0) return;

  const id = await prisma.$transaction(async (tx) => {
    const prod = await tx.producto.create({
      data: {
        nombre, tipo, stockMinimo, activo: true,
        linea: seccion.linea, categoria: seccion.nombre,
        formato: texto("formato").slice(0, 40) || null, fotoUrl: texto("fotoUrl") || null,
        seccion: tipo === "reventa" ? "distribucion" : "propio",
        // Lo que se crea desde la caja es del LOCAL: no aparece en bodega ni en el camión.
        soloLocal: true,
      },
    });
    // Precio de venta en la lista "Sala de Ventas" (para que aparezca en la Caja/POS).
    const lista = (await tx.listaPrecio.findFirst({ where: { canal: "sala" } })) ?? (await tx.listaPrecio.findFirst({ where: { activo: true } }));
    if (lista) await tx.precioProducto.create({ data: { productoId: prod.id, listaId: lista.id, cantidadMinima: 1, precio } });
    // Lo que hay ahora cuenta como su primer conteo, con su movimiento auditable.
    const sala = (await tx.ubicacion.findFirst({ where: { tipo: "sala" } })) ?? (await tx.ubicacion.findFirst());
    if (sala && contado) {
      await tx.stock.create({ data: { productoId: prod.id, ubicacionId: sala.id, cantidad: stockIni, contadoEn: new Date() } });
      if (stockIni > 0) await tx.movimientoStock.create({ data: { productoId: prod.id, tipo: "ingreso", ubicacionDestinoId: sala.id, cantidad: stockIni } });
    }
    return prod.id;
  });
  revalidatePath("/caja");
  revalidatePath("/admin/productos");
  redirect(`/caja?seccion=${seccion.id}&nuevo=${id}`);
}

/**
 * Cambia un producto desde la Caja. En lo propio del local vale todo; en lo de la fábrica y la
 * página, solo su foto y su sección en la Caja, porque el nombre y el precio son de todos.
 * Devuelve qué falta corregir, o vuelve a Productos.
 */
export async function cambiarProductoCaja(_antes: string, formData: FormData): Promise<string> {
  const u = await usuarioActual();
  if (!(await atiendeLocal())) return "Tu usuario no puede cambiar productos.";
  const texto = (k: string) => String(formData.get(k) ?? "").trim();
  const id = texto("id"), foto = texto("foto"), nueva = seccionPorId(texto("seccion"));
  const p = await prisma.producto.findFirst({ where: { AND: [CATALOGO_LOCAL, { id, seccion: { not: "promo" } }] }, include: { precios: { include: { lista: { select: { canal: true } } } } } });
  if (!p) return "Ese producto ya no está.";
  if (foto && !fotoValida(foto)) return "Esa foto no se pudo guardar. Prueba otra.";
  const seccionCaja = nueva && nueva.id !== "promos" ? nueva.id : undefined;
  const cambios: Record<string, [string | number | null, string | number | null]> = {};
  const datos: { nombre?: string; formato?: string | null } = {};
  const precios: { id: string; precio: number }[] = [];
  let hay: number | null = null, precioNuevo = 0;

  if (esPropioDelLocal(p)) {
    const nombre = texto("nombre").slice(0, 80), formato = texto("formato").slice(0, 40) || null;
    if (!nombre) return "Falta el nombre.";
    const clave = normal(nombreCorto(nombre, formato));
    if (clave !== normal(nombreCorto(p.nombre, p.formato))) {
      const otros = await prisma.producto.findMany({ where: { AND: [CATALOGO_LOCAL, { id: { not: id } }] }, select: { nombre: true, formato: true } });
      if (otros.some((o) => normal(nombreCorto(o.nombre, o.formato)) === clave)) return "Ya hay otro producto con ese nombre.";
    }
    if (nombre !== p.nombre) { datos.nombre = nombre; cambios.nombre = [p.nombre, nombre]; }
    if (formato !== p.formato) { datos.formato = formato; cambios.formato = [p.formato, formato]; }
    // Los precios se buscan en el producto: nunca se toma del formulario a qué fila pertenecen.
    const actuales = preciosEditables(p.precios);
    for (const a of actuales) {
      const v = Number(texto(`precio_${a.id}`).replace(/\D/g, ""));
      if (!Number.isInteger(v) || v <= 0 || v > 100_000_000) return "Revisa el precio.";
      if (v !== a.precio) { precios.push({ id: a.id, precio: v }); cambios[a.desde === 1 ? "precio" : `precio desde ${a.desde}`] = [a.precio, v]; }
    }
    if (!actuales.some((a) => a.desde === 1)) {
      precioNuevo = Number(texto("precio_nuevo").replace(/\D/g, ""));
      if (!Number.isInteger(precioNuevo) || precioNuevo <= 0 || precioNuevo > 100_000_000) return "Falta el precio.";
      cambios.precio = [null, precioNuevo];
    }
    if (texto("hay") !== "") hay = Math.min(1_000_000, Number(texto("hay").replace(/\D/g, "")) || 0);
  }

  await prisma.$transaction(async (tx) => {
    await tx.producto.update({ where: { id }, data: { ...datos, ...(seccionCaja ? { seccionCaja } : {}), ...(foto ? { fotoCaja: foto } : {}) } });
    for (const x of precios) await tx.precioProducto.update({ where: { id: x.id }, data: { precio: x.precio, descuento: null } });
    if (precioNuevo > 0) {
      const lista = (await tx.listaPrecio.findFirst({ where: { canal: "sala" } })) ?? (await tx.listaPrecio.findFirst({ where: { activo: true } }));
      if (lista) await tx.precioProducto.upsert({ where: { productoId_listaId_cantidadMinima: { productoId: id, listaId: lista.id, cantidadMinima: 1 } }, update: { precio: precioNuevo }, create: { productoId: id, listaId: lista.id, cantidadMinima: 1, precio: precioNuevo } });
    }
    // Queda quién lo cambió y cómo estaba antes.
    if (Object.keys(cambios).length > 0) await tx.auditoria.create({ data: { usuarioId: u?.sub ?? null, accion: "cambiar_en_caja", entidad: "Producto", entidadId: id, detalle: JSON.stringify(cambios) } });
  });
  if (hay != null) await contarLocal([{ id, cantidad: hay }], u);
  refrescarProductos();
  revalidatePath("/admin/productos");
  redirect(`/caja/inventario?seccion=${seccionCaja ?? seccionDe(p)}&listo=${id}`);
}

/** Quien atiende el local y la administración. */
async function atiendeLocal() {
  const u = await usuarioActual();
  return Boolean(u && (ROLES_CAJA.includes(u.rol) || ROLES_FULL.includes(u.rol)));
}
function refrescarProductos() {
  for (const r of ["/caja", "/caja/pos", "/caja/inventario", "/caja/stock"]) revalidatePath(r);
}

/**
 * Quita un producto de Vender porque ya no hay. Vale solo en la Caja: sigue en la tienda,
 * en la fábrica y en la ruta, y no se tocan su stock ni sus ventas. Lo que vende la página no
 * se quita de aquí: si no queda, se marca en Sabores.
 */
export async function quitarProductoCaja(formData: FormData) {
  await ocultarEnCaja(formData, true);
}
/** Lo devuelve a Vender tal como estaba. */
export async function volverProductoCaja(formData: FormData) {
  await ocultarEnCaja(formData, false);
}
async function ocultarEnCaja(formData: FormData, ocultoCaja: boolean) {
  const id = String(formData.get("id") ?? "").trim();
  if (!id || !(await atiendeLocal())) return;
  await prisma.producto.updateMany({ where: { id, ...(ocultoCaja ? { NOT: { publicarTienda: true, tiendaPronto: false } } : {}) }, data: { ocultoCaja } });
  refrescarProductos();
}

const fotoValida = (foto: string) => foto.length <= 2_500_000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(foto);

/** Guarda la foto que puso quien atiende. La tienda y la fábrica siguen con la suya. */
export async function fotoProductoCaja(id: string, foto: string): Promise<boolean> {
  if (!(await atiendeLocal()) || typeof id !== "string" || typeof foto !== "string") return false;
  if (!fotoValida(foto)) return false;
  const r = await prisma.producto.updateMany({ where: { id }, data: { fotoCaja: foto } });
  refrescarProductos();
  return r.count === 1;
}
