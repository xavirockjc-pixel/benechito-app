import { prisma } from "@/lib/prisma";
import { ESTADOS_CERRADOS } from "./pedidos";
import { totalPedido } from "./cobro-pedido";
import { primerNombre } from "./cierre-pedido";
import { textoCliente } from "./estado-pedido";
import { textoAviso } from "./avisos-pedido";
import { hayCuenta } from "./pagar-pedido";
import { fechaEnPalabras, iso } from "./reparto-zona";
import { llegoEl, opcionesDia, telefonoBonito } from "./dias-pedido";
import { esPromo } from "./promos-vendedor";
import { etiquetaSector } from "./sectores";
import { afichePromo, fotoCorta, fotoProducto, type FotoProducto } from "./fotos-producto";
import { stockDeBodegaParaPedidos } from "./stock-pedidos";
import { stockEnTurno } from "./stock-en-turno";

/**
 * Los pedidos de la página que van con reparto, con lo que el vendedor necesita para
 * confirmarlos, ponerles día y salir: cuándo llegaron, si hay stock, teléfono y mapa.
 * El día, los avisos y el stock son los mismos del local y la central (agendar-pedido, stock-pedidos).
 */
const DE_REPARTO = { destino: "reparto", estado: { notIn: ESTADOS_CERRADOS } };
const cliente = { select: { nombreNegocio: true, nombreContacto: true, tipoCliente: true, whatsapp: true, latitud: true, longitud: true, direccion: true, comuna: true } } as const;

/** El celular para leerlo, y los enlaces para llamar y escribir. */
export function contacto(tel: string | null | undefined): { texto: string; llamar: string; wa: string } | null {
  const n = (tel ?? "").replace(/\D/g, "");
  if (n.length < 8) return null;
  const largo = n.length === 9 ? `56${n}` : n;
  return { texto: telefonoBonito(largo), llamar: `tel:+${largo}`, wa: `https://wa.me/${largo}` };
}

/** El punto que marcó; si no marcó, su dirección escrita. */
export function mapaDe(o: { lat?: number | null; lng?: number | null; direccion?: string | null; comuna?: string | null }): string | null {
  if (o.lat != null && o.lng != null) return `https://www.google.com/maps?q=${o.lat},${o.lng}`;
  const dir = (o.direccion ?? "").trim();
  return dir ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([dir, o.comuna, "Chile"].filter(Boolean).join(", "))}` : null;
}

function fotoDe(p: { id: string; nombre: string; seccion: string; fotoUrl: string | null }): FotoProducto | null {
  const afiche = p.seccion === "promo" ? afichePromo(p.nombre) : null;
  return afiche ? { src: afiche.src, recorte: false, fondo: "#fff" } : fotoProducto(p.nombre, fotoCorta(p.id, p.fotoUrl));
}

const comunaDe = (p: { comuna: string | null; negocio: { comuna: string } | null }) => (p.comuna || p.negocio?.comuna || "").replace(/^—$/, "").trim();
const sectorDe = (comuna: string) => (comuna ? etiquetaSector(comuna) : "");

export type GrupoVendedor = "confirmar" | "sinDia" | "dia";

/** Los pedidos abiertos de reparto, del que llegó primero al último. */
export async function pedidosDelVendedor() {
  const [pedidos, bodega, cuenta] = await Promise.all([
    prisma.pedido.findMany({
      where: DE_REPARTO, orderBy: { createdAt: "asc" },
      include: { negocio: cliente, items: { include: { producto: { select: { id: true, sku: true, nombre: true, seccion: true, fotoUrl: true } } } } },
    }),
    stockDeBodegaParaPedidos(), hayCuenta(),
  ]);
  const stock = stockEnTurno(pedidos, bodega);
  const hoy = iso(new Date());

  const lista = pedidos.map((p) => {
    const n = p.negocio, comuna = comunaDe(p);
    const dia = p.fechaAgenda ? iso(p.fechaAgenda) : null;
    const grupo: GrupoVendedor = p.estado === "solicitud" ? "confirmar" : dia ? "dia" : "sinDia";
    return {
      id: p.id, estado: p.estado, grupo, dia, atrasado: grupo === "dia" && dia !== null && dia < hoy,
      cliente: n?.nombreNegocio ?? "Cliente", nombre: primerNombre(n), comuna: comuna ? etiquetaSector(comuna) : null, sector: sectorDe(comuna),
      llego: llegoEl(p.createdAt), total: totalPedido(p.items), contacto: contacto(n?.whatsapp),
      direccion: n?.direccion?.trim() || null, mapa: mapaDe({ lat: n?.latitud, lng: n?.longitud, direccion: n?.direccion, comuna }),
      nota: (p.notas ?? "").split(" · ").find((t) => t.startsWith("Nota: "))?.slice(6) ?? null,
      factura: (p.notas ?? "").includes("Documento: FACTURA"),
      items: p.items.map((it) => ({ id: it.id, nombre: it.producto.nombre, cantidad: it.cantidad, sabor: it.sabor, foto: fotoDe(it.producto), promo: esPromo(it), stock: stock.get(it.id) ?? null })),
      // Las promos las arma el local; el cliente puede estar eligiendo su día desde el enlace.
      armada: p.items.some(esPromo) ? Boolean(p.promoArmadaEn) : null, eligiendo: p.eligeToken !== null && !dia,
      fechas: opcionesDia(true, comuna), avisado: p.diaAvisado ? iso(p.diaAvisado) : null,
      pago: { id: p.id, estado: p.estado, medioPago: p.medioPago, comprobanteEn: p.comprobanteEn, comprobantePor: p.comprobantePor, pagado: p.pagado, pagadoEn: p.pagadoEn, pagadoPor: p.pagadoPor, datosPagoEn: p.datosPagoEn, agendado: p.agendado, fechaAgenda: p.fechaAgenda },
      avisoCliente: textoCliente(p), avisoEquipo: textoAviso(p),
    };
  });
  return { pedidos: lista, hayCuenta: cuenta };
}
export type PedidoVendedor = Awaited<ReturnType<typeof pedidosDelVendedor>>["pedidos"][number];

/** Para la alarma: cuáles de la página esperan que alguien los confirme, y cuántos hay en la lista. */
export async function pedidosSinConfirmar() {
  const [p, anotados] = await Promise.all([
    prisma.pedido.findMany({ where: DE_REPARTO, select: { id: true, estado: true } }),
    prisma.pedidoReparto.count({ where: { estado: { in: ["pendiente", "en_ruta"] } } }),
  ]);
  return { abiertos: p.length + anotados, nuevos: p.filter((x) => x.estado === "solicitud").map((x) => x.id) };
}

/** "Mañana, viernes 1 de enero" */
export function tituloDia(f: string): string {
  const manana = new Date(); manana.setDate(manana.getDate() + 1);
  const t = fechaEnPalabras(f);
  return f === iso(new Date()) ? `Hoy, ${t}` : f === iso(manana) ? `Mañana, ${t}` : t[0].toUpperCase() + t.slice(1);
}
