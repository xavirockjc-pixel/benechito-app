import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { analizarChat, cola9, type MensajeChat } from "@/lib/dominio/reparto-whatsapp";
import { normalizarTelefono } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Marca con la que quedan los pedidos que vienen de WhatsApp ("lo agendo"). */
const ORIGEN = "WhatsApp (lo agendo)";

/**
 * Pedidos de reparto desde WhatsApp.
 *
 * POST /api/reparto/whatsapp   (lo llama n8n cuando Javier escribe "lo agendo")
 *   Header: x-token = REPARTO_TOKEN
 *   Body:   { telefono, nombre?, mensajes: [{de:"cliente"|"yo", texto, t?}], textoClave }
 *   Crea un PedidoReparto pendiente (o suma al que ya existe de ese número en las
 *   últimas 24 h) y devuelve `copia` lista para guardar en Supabase.
 *   No le manda nada al cliente.
 *
 * GET /api/reparto/whatsapp?dias=14   (n8n, cada noche, para copiar el estado)
 *   Header: x-token = REPARTO_TOKEN
 */

function autorizado(req: NextRequest): boolean {
  const need = process.env.REPARTO_TOKEN || "";
  if (!need) return false; // sin token configurado, el endpoint queda cerrado
  const got = req.headers.get("x-token") || "";
  const a = Buffer.from(need), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Copia = {
  app_id: string;
  telefono: string | null;
  nombre: string | null;
  sector: string | null;
  ruta: string | null;
  direccion: string | null;
  lat: number | null;
  lng: number | null;
  maps_url: string | null;
  pedido: string;
  cantidades: unknown;
  total_unidades: number | null;
  fecha_entrega: string | null;
  estado: string;
  fecha_confirmada: boolean;
  cliente_app: boolean;
  cliente_app_id: string | null;
  mensajes: string | null;
  actualizado: string;
};

const ymd = (d: Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(d) : null;

export async function POST(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ ok: false, error: "token" }, { status: 401 });

  let body: { telefono?: string; nombre?: string; mensajes?: MensajeChat[]; textoClave?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "json" }, { status: 400 }); }

  const telefono = normalizarTelefono(body.telefono) || null;
  const mensajes = (Array.isArray(body.mensajes) ? body.mensajes : [])
    .filter((m) => m && typeof m.texto === "string" && m.texto.trim())
    .slice(-20)
    .map((m) => ({ de: m.de === "yo" ? "yo" : "cliente", texto: String(m.texto).slice(0, 1000), t: m.t }) as MensajeChat);
  const textoClave = String(body.textoClave ?? "").slice(0, 500);
  let nombre = String(body.nombre ?? "").trim().slice(0, 80) || null;

  // ¿Ya es cliente en la app vendedor? (por número)
  const tel9 = cola9(telefono);
  let negocio: { id: string; nombreNegocio: string | null; nombreContacto: string | null; sector: string | null; comuna: string | null; latitud: number | null; longitud: number | null; direccion: string | null } | null = null;
  let particular: { id: string; nombre: string; sector: string | null; lat: number | null; lng: number | null; mapsUrl: string | null; direccion: string | null } | null = null;
  if (tel9.length === 9) {
    const negs = await prisma.negocio.findMany({
      select: { id: true, whatsapp: true, nombreNegocio: true, nombreContacto: true, sector: true, comuna: true, latitud: true, longitud: true, direccion: true },
      take: 3000,
    });
    const n = negs.find((x) => cola9(x.whatsapp) === tel9);
    if (n) negocio = n;
    else {
      const parts = await prisma.clienteParticular.findMany({
        where: { telefono: { not: null } },
        select: { id: true, nombre: true, telefono: true, sector: true, lat: true, lng: true, mapsUrl: true, direccion: true },
        take: 3000,
      });
      particular = parts.find((x) => cola9(x.telefono) === tel9) ?? null;
    }
  }
  if (negocio) nombre = negocio.nombreNegocio || negocio.nombreContacto || nombre;
  else if (particular) nombre = particular.nombre || nombre;

  const a = analizarChat(mensajes, textoClave, {
    sectorConocido: negocio ? (negocio.sector || negocio.comuna) : particular?.sector ?? null,
  });

  // Si el chat no trae ubicación, usa la que ya tiene el cliente en la app.
  let lat = a.lat, lng = a.lng, mapsUrl = a.mapsUrl;
  if (lat == null && !mapsUrl) {
    if (negocio?.latitud != null && negocio.longitud != null) { lat = negocio.latitud; lng = negocio.longitud; }
    else if (particular) { lat = particular.lat; lng = particular.lng; mapsUrl = particular.mapsUrl; }
  }
  const direccion = negocio?.direccion ?? particular?.direccion ?? null;

  const extracto = mensajes
    .filter((m) => m.de === "cliente")
    .map((m) => m.texto.replace(/\s+/g, " ").trim())
    .join(" / ")
    .slice(-400);
  const pedidoTexto = `${a.resumen}${extracto ? `\n💬 ${extracto}` : ""}`;
  const fecha = new Date(a.fecha + "T08:00:00");

  // Si el mismo número ya tiene un pedido de WhatsApp pendiente de las últimas 24 h, se actualiza
  // (Javier pudo escribir "lo agendo" dos veces en el mismo chat).
  const hace24 = new Date(Date.now() - 24 * 3600 * 1000);
  const previo = telefono
    ? await prisma.pedidoReparto.findFirst({
        where: { telefono, nombreUsuario: ORIGEN, estado: "pendiente", fecha: { gte: hace24 } },
        orderBy: { fecha: "desc" },
      })
    : null;

  const datos = {
    cliente: nombre,
    telefono,
    pedido: pedidoTexto,
    sector: a.sector,
    direccion,
    lat, lng, mapsUrl,
    negocioId: negocio?.id ?? null,
    fecha,
  };

  let id: string;
  if (previo) {
    await prisma.pedidoReparto.update({ where: { id: previo.id }, data: datos });
    id = previo.id;
  } else {
    const max = await prisma.pedidoReparto.aggregate({ _max: { orden: true }, where: { estado: { in: ["pendiente", "en_ruta"] } } });
    const creado = await prisma.pedidoReparto.create({
      data: { ...datos, estado: "pendiente", orden: (max._max.orden ?? 0) + 1, nombreUsuario: ORIGEN },
    });
    id = creado.id;
  }

  revalidatePath("/vendedor/pedidos-online");
  revalidatePath("/vendedor/pedidos");
  revalidatePath("/vendedor");
  revalidatePath("/admin");

  const copia: Copia = {
    app_id: id,
    telefono,
    nombre,
    sector: a.sector,
    ruta: a.ruta,
    direccion,
    lat, lng,
    maps_url: mapsUrl,
    pedido: a.resumen.replace(/^📲\s*/, ""),
    cantidades: a.cantidades.map((c) => ({ producto: c.producto, cantidad: c.cantidad, unidades: c.unidades })),
    total_unidades: a.totalUnidades,
    fecha_entrega: a.fecha,
    estado: "pendiente",
    fecha_confirmada: a.fechaElegida,
    cliente_app: !!(negocio || particular),
    cliente_app_id: negocio?.id ?? particular?.id ?? null,
    mensajes: mensajes.map((m) => `${m.de === "yo" ? "Yo" : "Cliente"}: ${m.texto.replace(/\s+/g, " ").trim()}`).join("\n").slice(-1500),
    actualizado: new Date().toISOString(),
  };

  return NextResponse.json({ ok: true, id, actualizado: !!previo, copia });
}

export async function GET(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ ok: false, error: "token" }, { status: 401 });
  const dias = Math.min(60, Math.max(1, parseInt(req.nextUrl.searchParams.get("dias") || "14", 10) || 14));
  const desde = new Date(Date.now() - dias * 24 * 3600 * 1000);
  const filas = await prisma.pedidoReparto.findMany({
    where: {
      nombreUsuario: ORIGEN,
      OR: [{ estado: { in: ["pendiente", "en_ruta"] } }, { fecha: { gte: desde } }, { entregadoEn: { gte: desde } }],
    },
    orderBy: { fecha: "asc" },
    take: 500,
  });
  const estadoCopia = (e: string) => (e === "en_ruta" || e === "entregado" || e === "cancelado" ? e : "pendiente");
  return NextResponse.json({
    ok: true,
    pedidos: filas.map((p) => ({
      app_id: p.id,
      telefono: p.telefono,
      nombre: p.cliente,
      pedido: (p.pedido.split("\n")[0] || p.pedido).replace(/^📲\s*/, "").slice(0, 300),
      estado: estadoCopia(p.estado),
      fecha_entrega: ymd(p.fecha),
      sector: p.sector,
      lat: p.lat,
      lng: p.lng,
      maps_url: p.mapsUrl,
      actualizado: new Date().toISOString(),
    })),
  });
}
