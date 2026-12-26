import { prisma } from "@/lib/prisma";
import { totalPedido } from "./cobro-pedido";
import { ESTADOS_CERRADOS } from "./pedidos";
import { rutaDeComuna } from "./sectores";
import { diasDe, diasEnPalabras, mensajeDia, proximasFechas } from "./reparto-zona";
import { primerNombre } from "./cierre-pedido";
import { avisarCliente } from "./estado-pedido";
import { esReparto, leerCuenta } from "./pagar-pedido";
import { comoPagar } from "./pago-pedido";

const RECIENTE = 10 * 86_400_000;
const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Pedidos abiertos por sector: retiro en el local primero, y después cada sector con reparto. */
export async function resumenSectores() {
  const pedidos = await prisma.pedido.findMany({
    where: { estado: { notIn: ESTADOS_CERRADOS } },
    orderBy: { createdAt: "asc" },
    include: { items: { select: { cantidad: true, precioUnit: true } }, negocio: { select: { nombreNegocio: true, nombreContacto: true, tipoCliente: true, whatsapp: true, comuna: true } } },
  });
  type Cliente = { id: string; nombre: string; pila: string; comuna: string; tel: boolean; reciente: boolean; avisado: string | null };
  type Sector = { clave: string; nombre: string; reparto: boolean; pedidos: number; unidades: number; pesos: number; agendados: number; dias: string | null; fechas: string[]; clientes: Cliente[] };
  const m = new Map<string, Sector>();
  for (const p of pedidos) {
    const reparto = esReparto(p.tipoEntrega);
    const comuna = (p.comuna || p.negocio?.comuna || "").replace(/^—$/, "");
    const ruta = rutaDeComuna(comuna), dias = reparto ? diasDe(comuna) : null;
    const clave = reparto ? ruta.clave || "sin-sector" : "retiro";
    const s = m.get(clave) ?? { clave, nombre: reparto ? ruta.label : "Retiran en el local", reparto, pedidos: 0, unidades: 0, pesos: 0, agendados: 0, dias: dias && diasEnPalabras(dias), fechas: dias ? proximasFechas(dias, 3) : [], clientes: [] };
    s.pedidos++; s.unidades += p.items.reduce((a, it) => a + it.cantidad, 0); s.pesos += totalPedido(p.items); if (p.agendado) s.agendados++;
    if (reparto) s.clientes.push({ id: p.id, nombre: p.negocio?.nombreNegocio ?? "Cliente", pila: primerNombre(p.negocio), comuna: comuna || ruta.label, tel: Boolean(p.negocio?.whatsapp), reciente: Date.now() - p.createdAt.getTime() < RECIENTE, avisado: p.diaAvisado ? local(p.diaAvisado) : null });
    m.set(clave, s);
  }
  return [...m.values()].sort((a, b) => Number(a.reparto) - Number(b.reparto) || Number(!a.dias) - Number(!b.dias) || a.nombre.localeCompare(b.nombre));
}
export type SectorResumen = Awaited<ReturnType<typeof resumenSectores>>[number];

/** Les avisa el día de reparto a los pedidos elegidos de un sector, y los deja para ese día. Devuelve a cuántos. */
export async function avisarDiaDeReparto(o: { clave: string; fecha: string; ids: string[] }): Promise<number> {
  const dia = new Date(`${o.fecha}T12:00:00`);
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.fecha) || isNaN(dia.getTime()) || dia < hoy) return 0;
  const sector = (await resumenSectores()).find((s) => s.reparto && s.clave === o.clave);
  if (!sector) return 0;
  const cuenta = await leerCuenta();
  let n = 0;
  for (const c of sector.clientes.filter((x) => o.ids.includes(x.id) && x.tel)) {
    // El mismo día no se avisa dos veces, aunque toquen dos veces.
    const r = await prisma.pedido.updateMany({
      where: { id: c.id, estado: { notIn: ESTADOS_CERRADOS }, OR: [{ diaAvisado: null }, { diaAvisado: { not: dia } }] },
      data: { diaAvisado: dia, fechaAgenda: dia, clienteAviso: "enviando", clienteAvisoDetalle: null, clienteAvisoEn: new Date() },
    });
    if (r.count === 0) continue;
    const p = await prisma.pedido.findUnique({ where: { id: c.id }, select: { estado: true, medioPago: true, datosPagoEn: true, pagado: true, items: true, negocio: { select: { whatsapp: true } } } });
    if (!p?.negocio?.whatsapp) continue;
    // Si estaba agendado y aceptado, con el día va también cuánto y cómo paga.
    const pago = p.estado !== "solicitud" && !p.datosPagoEn && !p.pagado ? comoPagar({ medio: p.medioPago, reparto: true, total: totalPedido(p.items), cuenta }) : null;
    avisarCliente(c.id, p.negocio.whatsapp, c.pila, [mensajeDia({ nombre: c.pila, sector: c.comuna, fecha: o.fecha }), pago].filter(Boolean).join("\n\n"), pago ? { datosPagoEn: new Date() } : {});
    n++;
  }
  return n;
}
