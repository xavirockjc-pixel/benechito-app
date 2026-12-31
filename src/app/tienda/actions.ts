"use server";

import { revalidatePath } from "next/cache";
import { distribuidorPorCodigo } from "@/lib/codigo-distribuidor";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { PROMOS_CON_REPARTO, diasDe, proximasFechas } from "@/lib/dominio/reparto-zona";
import { MEDIOS_PAGO, mediosPara } from "@/lib/dominio/pago-pedido";
import { notificarTelegram } from "@/lib/telegram";
import { enviarWhatsApp } from "@/lib/whatsapp";
import { avisarPedido } from "@/lib/dominio/avisos-pedido";
import { MIXTO, conEleccion, leerComponentes, leerEleccion, listaSabores, textoEleccion } from "@/lib/sabores-eleccion";

type LineaCarro = { productoId: string; cantidad: number; sabor?: string };

/** Últimos 8 dígitos del teléfono, para calzar clientes sin depender del prefijo. */
function colaTelefono(v: string): string {
  return (v || "").replace(/\D/g, "").slice(-8);
}

/**
 * Crea un pedido desde la tienda pública. Los PRECIOS se recalculan en el servidor
 * (nunca se confía en lo que manda el navegador). El pedido cae en la central.
 */
export async function crearPedidoTienda(formData: FormData) {
  const nombre = String(formData.get("nombre") ?? "").trim();
  const telefono = String(formData.get("telefono") ?? "").trim();
  // Negocio o particular: el reparto es SOLO para negocios; los particulares solo retiran.
  const tipoClienteForm = String(formData.get("tipoCliente") ?? "").trim();
  const esNegocio = tipoClienteForm === "negocio";
  let entrega = String(formData.get("entrega") ?? "retiro").trim(); // retiro | despacho
  if (!esNegocio) entrega = "retiro";
  const comuna = entrega === "despacho" ? String(formData.get("comuna") ?? "").trim().slice(0, 40) : "";
  const quiereAgendar = String(formData.get("agendar") ?? "") === "si";
  const direccion = String(formData.get("direccion") ?? "").trim();
  const notasCliente = String(formData.get("notas") ?? "").trim();
  // Negocios: boleta o factura en cada pedido (los particulares, boleta).
  const documento = String(formData.get("documento") ?? "").trim() === "factura" ? "factura" : "boleta";
  // Ubicación GPS que compartió el cliente (para el despacho).
  const lat = Number(String(formData.get("lat") ?? "").trim());
  const lng = Number(String(formData.get("lng") ?? "").trim());
  const tieneUbic = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0;
  // Agenda: fecha + hora que eligió el cliente (opcional).
  const fechaStr = String(formData.get("fecha") ?? "").trim();
  const horaStr = String(formData.get("hora") ?? "").trim();
  let fechaAgenda = fechaStr ? new Date(`${fechaStr}T${horaStr || "12:00"}:00`) : null;
  const raw = String(formData.get("carro") ?? "[]");

  if (!nombre || !telefono) redirect("/tienda?error=datos");
  if (tipoClienteForm !== "negocio" && tipoClienteForm !== "particular") redirect("/tienda?error=tipo");

  let carro: LineaCarro[] = [];
  try { carro = JSON.parse(raw); } catch { carro = []; }
  carro = carro.filter((l) => l.productoId && l.cantidad > 0);
  if (carro.length === 0) redirect("/tienda?error=carro");

  // Tarifa elegida por el cliente → canal de la lista de precios.
  const TARIFA_CANAL: Record<string, string> = { detalle: "sala", online: "web", comerciante: "negocio", distribuidor: "distribuidor" };
  const tarifa = String(formData.get("tarifa") ?? "detalle").trim();
  // Distribución es un mercado privado: sus precios se entregan por correo, no se
  // pide por la tienda pública (así nadie ve esos precios ni ordena con ellos).
  // Con código de distribuidor válido sí se puede pedir a precio de distribución.
  const distrib = tarifa === "distribuidor" ? await distribuidorPorCodigo(formData.get("codigo")) : null;
  if (tarifa === "distribuidor" && !distrib) {
    redirect(`/tienda?t=distribuidor&cod=${encodeURIComponent(String(formData.get("codigo") ?? "x"))}`);
  }
  const canalTarifa = TARIFA_CANAL[tarifa] ?? "web";
  const lista =
    (await prisma.listaPrecio.findFirst({ where: { canal: canalTarifa, activo: true } })) ??
    (await prisma.listaPrecio.findFirst({ where: { canal: "web", activo: true } })) ??
    (await prisma.listaPrecio.findFirst({ where: { canal: "sala", activo: true } })) ??
    (await prisma.listaPrecio.findFirst({ where: { activo: true } }));
  if (!lista) redirect("/tienda?error=config");

  // Precios reales desde la lista: TODOS los tramos (no solo el base), para aplicar
  // el precio por bolsa según la cantidad total de cada producto.
  const ids = carro.map((l) => l.productoId);
  const precios = await prisma.precioProducto.findMany({
    where: { listaId: lista.id, productoId: { in: ids }, producto: { publicarTienda: true, activo: true, tiendaPronto: false } },
    select: { productoId: true, precio: true, cantidadMinima: true },
  });
  // Tramos por producto, ordenados por cantidad ascendente.
  const tramosDe = new Map<string, { desde: number; precio: number }[]>();
  for (const p of precios) {
    const arr = tramosDe.get(p.productoId) ?? [];
    arr.push({ desde: p.cantidadMinima, precio: Number(p.precio) });
    tramosDe.set(p.productoId, arr);
  }
  // Distribuidor: si un producto aún no tiene precio de distribuidor, va al de Negocio.
  if (tarifa === "distribuidor") {
    const faltan = ids.filter((id) => !tramosDe.has(id));
    const listaNeg = faltan.length ? await prisma.listaPrecio.findFirst({ where: { canal: "negocio", activo: true } }) : null;
    if (listaNeg) {
      const extra = await prisma.precioProducto.findMany({
        where: { listaId: listaNeg.id, productoId: { in: faltan }, producto: { publicarTienda: true, activo: true, tiendaPronto: false } },
        select: { productoId: true, precio: true, cantidadMinima: true },
      });
      for (const p of extra) tramosDe.set(p.productoId, [...(tramosDe.get(p.productoId) ?? []), { desde: p.cantidadMinima, precio: Number(p.precio) }]);
    }
  }
  for (const arr of tramosDe.values()) arr.sort((a, b) => a.desde - b.desde);
  // Reglas de cantidad (mín/máx) por producto — se validan en el servidor.
  const prods = await prisma.producto.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true, minTienda: true, maxTienda: true, pasoTienda: true, minReparto: true, seccion: true, saboresTienda: true, saboresNoDisp: true, permiteMixto: true, linea: true, recargoSabor: true, componentesPromo: true } });
  // Sabores que hay hoy (bodega marca los agotados): el pedido solo acepta esos.
  const saboresActivos = await prisma.sabor.findMany({ where: { activo: true }, select: { nombre: true, linea: true } });
  const porLinea = new Map<string, string[]>();
  for (const s of saboresActivos) porLinea.set(s.linea, [...(porLinea.get(s.linea) ?? []), s.nombre]);
  const disponibles = (p: { saboresTienda: string | null; saboresNoDisp: string | null; linea: string }) => {
    const propios = listaSabores(p.saboresTienda);
    const base = propios.length > 0 ? propios : (porLinea.get(p.linea) ?? []);
    const noDisp = new Set(listaSabores(p.saboresNoDisp));
    return new Set(base.filter((s) => !noDisp.has(s)));
  };
  const prodPorId = new Map(prods.map((p) => [p.id, p]));
  const specsPorProd = new Map(prods.map((p) => [p.id, leerComponentes(p.componentesPromo)]));
  const skusComp = [...new Set([...specsPorProd.values()].flat().map((c) => c.sku).filter((s): s is string => !!s))];
  const compPorSku = new Map(
    (skusComp.length ? await prisma.producto.findMany({ where: { sku: { in: skusComp } }, select: { sku: true, saboresTienda: true, saboresNoDisp: true, linea: true } }) : [])
      .map((p) => [p.sku!, p]),
  );
  // Revisa el sabor de una línea: si algo está agotado se anota para confirmarlo y no lleva recargo.
  const revisarSabor = (productoId: string, sabor: string | null): { sabor: string | null; recargo: number } => {
    const p = prodPorId.get(productoId);
    if (!p) return { sabor, recargo: 0 };
    const specs = specsPorProd.get(productoId) ?? [];
    if (specs.length > 0) {
      const elegido = leerEleccion(sabor);
      const elec = specs.map((c) => {
        const cp = c.sku ? compPorSku.get(c.sku) : undefined;
        const hay = cp ? disponibles(cp) : new Set<string>();
        return (elegido.get(c.nombre) ?? []).filter((s) => hay.has(s)).slice(0, c.sabores);
      });
      const txt = textoEleccion(specs, elec);
      return { sabor: txt, recargo: conEleccion(txt) ? p.recargoSabor : 0 };
    }
    if (!sabor) return { sabor, recargo: 0 };
    if (sabor === MIXTO) return { sabor, recargo: 0 };
    if (!disponibles(p).has(sabor)) return { sabor: `${sabor} (agotado: se confirma por WhatsApp)`, recargo: 0 };
    return { sabor, recargo: p.permiteMixto ? p.recargoSabor : 0 };
  };
  const reglaDe = new Map(prods.map((p) => [p.id, { min: Math.max(1, p.minTienda ?? 1), max: p.maxTienda ?? 0, paso: Math.max(1, p.pasoTienda ?? 1) }]));
  // Cantidad final por línea (respeta mín/máx) y total por producto para elegir el tramo.
  const lineas = carro
    .filter((l) => tramosDe.has(l.productoId))
    .map((l) => {
      const r = reglaDe.get(l.productoId) ?? { min: 1, max: 0, paso: 1 };
      let cant = Math.max(r.min, Math.floor(l.cantidad));
      // Packs de fábrica: la cantidad va en bolsas completas (ej. de a 50).
      if (r.paso > 1) cant = Math.ceil(cant / r.paso) * r.paso;
      if (r.max > 0) cant = Math.min(cant, r.max);
      const rev = revisarSabor(l.productoId, (l.sabor ?? "").trim() || null);
      return { productoId: l.productoId, cantidad: cant, sabor: rev.sabor, recargo: rev.recargo };
    });
  const totalPorProd = new Map<string, number>();
  for (const l of lineas) totalPorProd.set(l.productoId, (totalPorProd.get(l.productoId) ?? 0) + l.cantidad);
  const unitPorCantidad = (productoId: string, qty: number) => {
    const tramos = tramosDe.get(productoId) ?? [];
    if (tramos.length === 0) return 0;
    let precio = tramos[0].precio;
    for (const t of tramos) if (qty >= t.desde) precio = t.precio;
    return precio;
  };
  const items = lineas.map((l) => ({
    productoId: l.productoId,
    cantidad: l.cantidad,
    precioUnit: unitPorCantidad(l.productoId, totalPorProd.get(l.productoId) ?? l.cantidad) + l.recargo,
    sabor: l.sabor,
  }));
  if (items.length === 0) redirect("/tienda?error=carro");

  let directo = false;
  // Reparto: cada producto debe llegar a su mínimo de reparto (pack de fábrica).
  // Si no llega, el pedido queda con retiro en local (igual que muestra la tienda).
  if (entrega === "despacho") {
    const faltan = prods.filter((p) => (p.minReparto ?? 0) > 0 && (totalPorProd.get(p.id) ?? 0) < (p.minReparto ?? 0));
    if (faltan.length > 0 && !quiereAgendar) entrega = "retiro";
    // Fuera de Coronel, Lota y San Pedro no hay reparto directo: se agenda o se retira.
    const dias = diasDe(comuna);
    if (!dias && !quiereAgendar) entrega = "retiro";
    // Promos y box: solo con retiro en local, hasta que se encienda su reparto.
    if (!PROMOS_CON_REPARTO && prods.some((p) => p.seccion === "promo")) entrega = "retiro";
    directo = entrega === "despacho" && faltan.length === 0 && dias !== null;
    // El día que le acomoda tiene que ser uno de reparto; si no, se coordina.
    if (!directo || !fechaStr || !proximasFechas(dias ?? [], 8).includes(fechaStr)) fechaAgenda = null;
  }
  // Un sabor agotado también deja el pedido agendado: se le avisa cuando haya.
  const agotado = items.some((it) => it.sabor?.includes("(agotado"));
  const agendado = agotado || (entrega === "despacho" && !directo);
  if (agotado) fechaAgenda = null;
  if (entrega === "despacho" && directo && !tieneUbic) redirect("/tienda?error=ubicacion");
  const medios = mediosPara(entrega === "despacho");
  const medioPago = medios.find((m) => m === String(formData.get("medioPago") ?? "")) ?? null;

  // Cliente: calza por teléfono o se crea uno nuevo (consumidor web).
  let negocioId: string | null = distrib?.id ?? null;
  const cola = colaTelefono(telefono);
  if (!negocioId && cola.length >= 6) {
    const ex = await prisma.negocio.findFirst({ where: { whatsapp: { contains: cola } }, select: { id: true } });
    negocioId = ex?.id ?? null;
  }
  if (!negocioId) {
    const nuevo = await prisma.negocio.create({
      data: {
        nombreContacto: nombre, nombreNegocio: nombre, whatsapp: telefono, comuna: comuna || "—",
        tipoCliente: esNegocio ? "mayorista" : "consumidor", origen: "web", compra: null,
        estado: "nuevo",
        direccion: direccion || null,
        latitud: tieneUbic ? lat : null, longitud: tieneUbic ? lng : null,
      },
    });
    negocioId = nuevo.id;
  } else if (tieneUbic || direccion) {
    // Cliente conocido: actualiza su ubicación/dirección con lo del pedido.
    await prisma.negocio.update({
      where: { id: negocioId },
      data: { ...(tieneUbic ? { latitud: lat, longitud: lng } : {}), ...(direccion ? { direccion } : {}), ...(comuna ? { comuna } : {}) },
    }).catch(() => {});
  }

  // Clasificación: retiro → local; despacho (solo negocios) → reparto en el día de ruta.
  // Por ahora no hay delivery a domicilio para particulares.
  const tipoEntrega = entrega !== "despacho" ? "retiro" : "reparto";
  // Routing a la app que lo gestiona: SOLO el reparto de ruta (fuera de zona) va al
  // vendedor; el retiro y el despacho con moto (en zona) los gestiona el LOCAL.
  const destino = tipoEntrega === "reparto" ? "reparto" : "local";
  const TARIFA_LABEL: Record<string, string> = { detalle: "Consumidor/detalle", online: "Promocional online", comerciante: "Mayorista/comerciante", distribuidor: "Distribuidor" };
  // Ruta fija entre San Pedro y Lota; el resto de las comunas va agendado (un día a la semana).
  const tipoReparto = directo ? "Reparto de ruta" : "Reparto agendado";
  const entregaTxt = entrega !== "despacho"
    ? "Retira en local"
    : `${tipoReparto} · ${comuna || "comuna sin indicar"}${direccion ? ` · ${direccion}` : ""}`;
  const notas = [
    esNegocio ? "Cliente: Negocio" : "Cliente: Particular",
    `Tarifa: ${TARIFA_LABEL[tarifa] ?? tarifa}`,
    medioPago ? `Pago: ${MEDIOS_PAGO[medioPago]}` : "",
    esNegocio ? `Documento: ${documento === "factura" ? "FACTURA" : "Boleta"}` : "",
    entregaTxt,
    notasCliente ? `Nota: ${notasCliente}` : "",
  ].filter(Boolean).join(" · ");

  const pedido = await prisma.pedido.create({
    data: {
      negocioId, canal: "online", estado: "solicitud", avisoEstado: "enviando",
      tipoEntrega, destino, listaPrecioId: lista.id, notas, medioPago, agendado, comuna: comuna || null,
      fechaAgenda: fechaAgenda && !isNaN(fechaAgenda.getTime()) ? fechaAgenda : null,
      items: { create: items },
    },
    include: { items: { include: { producto: { select: { nombre: true } } } } },
  });

  await prisma.actividad.create({
    data: { negocioId, tipo: "pedido", descripcion: `Pedido web (${tipoEntrega}) por la tienda online` },
  }).catch(() => {});

  // Aviso automático al dueño por Telegram (si está configurado el bot).
  {
    const lineasMsg = pedido.items.map((it) => `• ${it.cantidad}x ${it.producto.nombre}`).join("\n");
    const totalMsg = pedido.items.reduce((s, it) => s + Number(it.precioUnit) * it.cantidad, 0);
    const ubicMsg = tieneUbic ? `\n📍 Ubicación: https://www.google.com/maps?q=${lat},${lng}` : "";
    const entregaMsg = entrega === "despacho" ? `🛵 Despacho${direccion ? ` a: ${direccion}` : ""}${ubicMsg}` : "🏪 Retira en local";
    const agendaMsg = fechaAgenda && !isNaN(fechaAgenda.getTime())
      ? `\n📅 Para: ${fechaAgenda.toLocaleDateString("es-CL", { weekday: "short", day: "2-digit", month: "short" })} ${fechaAgenda.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}`
      : "";
    await notificarTelegram(
      `🛒 *Nuevo pedido web · Benechito*\n📋 A preparar y despachar\n\n👤 ${nombre}${telefono ? ` · ${telefono}` : ""}\n${entregaMsg}${agendaMsg}${esNegocio ? `\n${documento === "factura" ? "📄 Pide FACTURA" : "🧾 Boleta"}` : ""}\n\n${lineasMsg}\n\n💰 Total: $${totalMsg.toLocaleString("es-CL")}\n🐝 Gestiónalo en benechito.com/admin/pedidos`,
    );
  }

  // Avisos por WhatsApp: al equipo (queda anotado en el pedido si salió o no) y el
  // acuse de recibo al cliente. Van DESPUÉS de responder: si WhatsApp está lento o
  // caído, el cliente no se queda esperando para pagar.
  {
    const totalMsg = pedido.items.reduce((s, it) => s + Number(it.precioUnit) * it.cantidad, 0);
    const lineasMsg = pedido.items.map((it) => `• ${it.cantidad}x ${it.producto.nombre}`).join("\n");
    // Para el aviso al equipo se muestra también el sabor elegido de cada producto.
    const lineasEquipo = pedido.items.map((it) => `• ${it.cantidad}x ${it.producto.nombre}${it.sabor ? ` (${it.sabor})` : ""}`).join("\n");
    const paraVendedor = destino === "reparto";
    const quien = paraVendedor ? "🚚 RUTA (vendedor)" : "🏪 LOCAL";
    const entregaMsg = tipoEntrega === "retiro" ? "🏪 Retiro en local" : `🚚 ${tipoReparto} · ${comuna}`;
    const avisoEquipo = `🔔 *NUEVO PEDIDO WEB* — ${quien}\n👤 ${nombre}${telefono ? ` · ${telefono}` : ""}\n${entregaMsg}${direccion ? `\n🏠 ${direccion}` : ""}\n\n${lineasEquipo}\n💰 Total $${totalMsg.toLocaleString("es-CL")}${pedido.pagado ? " (pagado)" : ""}\n\n→ Míralo en la app, en Pedidos.`;
    const siguiente = agotado ? "📅 Quedó agendado: te avisamos cuando tengamos el sabor que falta."
      : agendado ? "📅 Quedó agendado: te avisamos qué día andaremos por tu sector para que nos confirmes."
      : tipoEntrega === "retiro" ? "🏪 Lo retiras en el local. Te escribimos cuando lo aceptemos."
      : "🚚 Es con reparto. El día te lo confirmamos por aquí.";
    after(async () => {
      await Promise.all([
        avisarPedido(pedido.id, paraVendedor, avisoEquipo),
        telefono ? enviarWhatsApp({
          telefono, nombre,
          mensaje: `🐝 ¡Hola ${esNegocio ? nombre : nombre.split(" ")[0] || nombre}! Recibimos tu pedido en Benechito:\n${lineasMsg}\n💰 Total: $${totalMsg.toLocaleString("es-CL")}\n${siguiente}\n¡Gracias por tu compra! 🙌`,
        }) : null,
      ]);
    });
  }

  ["/admin/retiros", "/admin/pedidos", "/caja", "/caja/pedidos", "/vendedor/pedidos-online"].forEach((r) => revalidatePath(r));

  // No hay pago en línea: se paga cuando el pedido se acepta.
  redirect(`/tienda/gracias?pedido=${pedido.id}`);
}
