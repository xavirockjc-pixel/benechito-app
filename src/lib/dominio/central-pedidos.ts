import { prisma } from "@/lib/prisma";
import { totalPedido } from "./cobro-pedido";
import { ESTADOS_CERRADOS } from "./pedidos";
import { empiezaAContar } from "./demora-pedido";
import { esReparto } from "./pagar-pedido";
import { etiquetaSector } from "./sectores";
import { esPromo } from "./promos-vendedor";
import { stockDeBodegaParaPedidos, stockDelLocalParaPedidos, stockDelPedido } from "./stock-pedidos";
import { stockEnTurno } from "./stock-en-turno";

/**
 * La central: todos los pedidos abiertos, de qué sección son (local o vendedor) y qué le falta a cada uno.
 * De aquí salen la lista, el calendario y lo que se lee desde afuera. Solo lee.
 */
export type Falta = { tipo: "confirmar" | "agendar" | "stock" | "armar" | "atrasado"; texto: string };
export type Seccion = "local" | "vendedor";

export async function pedidosCentral() {
  const [pedidos, sala, bodega] = await Promise.all([
    prisma.pedido.findMany({
      where: { estado: { notIn: ESTADOS_CERRADOS } }, orderBy: { createdAt: "asc" }, take: 500,
      include: {
        negocio: { select: { id: true, nombreNegocio: true, nombreContacto: true, whatsapp: true, comuna: true, direccion: true, latitud: true, longitud: true, tipoCliente: true } },
        venta: { select: { estadoPago: true } },
        items: { include: { producto: { select: { id: true, nombre: true, sku: true, seccion: true, componentesPromo: true } } } },
      },
    }),
    stockDelLocalParaPedidos(), stockDeBodegaParaPedidos(),
  ]);
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const manana = new Date(hoy); manana.setDate(manana.getDate() + 1);
  const enTurno = stockEnTurno(pedidos.filter((p) => p.destino === "reparto"), bodega);
  return pedidos.map((p) => {
    const seccion: Seccion = p.destino === "reparto" ? "vendedor" : "local", reparto = esReparto(p.tipoEntrega) || seccion === "vendedor";
    const comuna = etiquetaSector((p.comuna || p.negocio?.comuna || "").replace(/^—$/, "")), sueltos = p.items.filter((it) => !esPromo(it)), promos = p.items.filter(esPromo);
    const faltas: Falta[] = [];
    const nuevo = p.estado === "solicitud", listo = p.estado === "listo", sinDia = !p.fechaAgenda && (reparto || p.agendado);
    // Agendado sin día no está atrasado: espera su día.
    const atrasado = !sinDia && (p.fechaAgenda ?? empiezaAContar(p)) < hoy;
    if (nuevo) faltas.push({ tipo: "confirmar", texto: "Falta confirmarlo" });
    if (sinDia) faltas.push({ tipo: "agendar", texto: "Falta ponerle día" });
    if (atrasado) faltas.push({ tipo: "atrasado", texto: p.fechaAgenda ? "Ya pasó su día" : "Es de otro día" });
    // Lo armado o listo ya se separó: el stock que queda no es para ese pedido.
    const mira = seccion === "vendedor" ? [...sueltos.map((it) => enTurno.get(it.id)!), ...(p.promoArmadaEn ? [] : stockDelPedido(promos, sala))] : listo ? [] : stockDelPedido(p.items, sala);
    for (const s of mira) if (s.id === "falta") faltas.push({ tipo: "stock", texto: s.detalle! });
    if (!nuevo && seccion === "vendedor" && promos.length > 0 && !p.promoArmadaEn) faltas.push({ tipo: "armar", texto: "El local no ha armado la promoción" });
    if (!nuevo && seccion === "local" && !listo && !sinDia && (p.fechaAgenda ?? hoy) < manana) faltas.push({ tipo: "armar", texto: "Falta armarlo" });
    return {
      ...p, seccion, reparto, sector: comuna === "Sin sector" ? "" : comuna, faltas, atrasado, sinDia, nuevo, listo,
      total: totalPedido(p.items), pagadoYa: p.pagado || p.venta?.estadoPago === "pagado", nombre: p.negocio?.nombreNegocio ?? "Cliente",
      pide: p.items.map((it) => `${it.cantidad} ${it.producto.nombre}`),
    };
  });
}
export type PedidoCentral = Awaited<ReturnType<typeof pedidosCentral>>[number];

/** Los repartos que el vendedor anotó a mano desde WhatsApp, desde hoy en adelante. */
export async function repartosAnotados() {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  return prisma.pedidoReparto.findMany({ where: { estado: { in: ["pendiente", "en_ruta"] }, fecha: { gte: hoy } }, orderBy: { fecha: "asc" }, take: 200, select: { id: true, cliente: true, pedido: true, sector: true, fecha: true } });
}
