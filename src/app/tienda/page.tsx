import { prisma } from "@/lib/prisma";
import { distribuidorPorCodigo, normCodigoDistribuidor } from "@/lib/codigo-distribuidor";
import { site } from "@/lib/config";
import { mpConfigurado } from "@/lib/mercadopago";
import Tienda from "./Tienda";
import { stockBodegaPorProducto, estadoDisponible } from "@/lib/disponibilidad";
import { MIXTO, leerComponentes, listaSabores, type CompSpec } from "@/lib/sabores-eleccion";

export const dynamic = "force-dynamic";

// Tarifas cuyo precio NO se muestra en la tienda: se entregan por correo (privacidad
// para ese mercado). Distribución es privada: el cliente pide la lista por email.
const TARIFAS_PRIVADAS = new Set(["distribuidor"]);

// Tarifas que el cliente puede elegir en la tienda (cada una lee su lista de precios).
export const TARIFAS_TIENDA = [
  { codigo: "detalle", canal: "sala", label: "Particular", icono: "🧍", cond: "Para tu casa o tu evento" },
  { codigo: "online", canal: "web", label: "Promociones", icono: "💻", cond: "Ofertas de la tienda" },
  { codigo: "comerciante", canal: "negocio", label: "Mayorista / negocio", icono: "🏪", cond: "Desde 50 und, con reparto" },
  { codigo: "distribuidor", canal: "distribuidor", label: "Volumen / distribuidor", icono: "🚚", cond: "Compra por volumen" },
] as const;

// Foto por defecto (assets de la web) según el producto, si no subió una propia.
export function imagenDefault(nombre: string): string | null {
  const n = nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (n.includes("paleta de leche")) return "/productos/paletas-leche.jpg";
  if (n.includes("paleta de agua")) return "/productos/paletas-agua.jpg";
  if (n.includes("premi")) return "/productos/paletas-premium.jpg";
  if (n.includes("tu y yo")) return "/productos/tu-y-yo.jpg";
  if (n.includes("postre")) return "/productos/postres.jpg";
  if (n.includes("bacha") || n.includes("balde")) return "/productos/bacha-5l.jpg";
  if (n.includes("cuchufli") && n.includes("banad")) return "/productos/cuchufli-b.jpg";
  if (n.includes("cuchufli")) return "/productos/cuchufli-a.jpg";
  if (n.includes("cocada")) return "/productos/cocadas.jpg";
  if (n.includes("trufa")) return "/productos/trufas.jpg";
  if (n.includes("pack") || n.includes("combo") || n.includes("bandeja")) return "/productos/pack-comercios.jpg";
  return null;
}

export default async function TiendaPage({ searchParams }: { searchParams: Promise<{ t?: string; c?: string; cod?: string }> }) {
  const { t, c, cod } = await searchParams;
  // Código de distribuidor (lo entrega el dueño): con él se ven los precios de distribución.
  const distrib = cod ? await distribuidorPorCodigo(cod) : null;
  const empresa = await prisma.empresa.findFirst();

  // Si llega desde el portal del cliente (?t=tarifa&c=token): precio y datos precargados.
  const tarifaInicial = distrib ? "distribuidor" : TARIFAS_TIENDA.some((x) => x.codigo === t) ? t : undefined;
  const clientePrefill = c
    ? await prisma.negocio.findUnique({ where: { portalToken: c }, select: { nombreNegocio: true, whatsapp: true, tipoDocumentoDefault: true, rut: true } })
    : null;

  // Listas por tarifa (por canal). Guarda qué tarifa corresponde a cada lista.
  const listas = await prisma.listaPrecio.findMany({ where: { canal: { in: TARIFAS_TIENDA.map((t) => t.canal) }, activo: true } });
  const tarifaDeLista: Record<string, string> = {};
  for (const t of TARIFAS_TIENDA) {
    const l = listas.find((x) => x.canal === t.canal);
    if (l) tarifaDeLista[l.id] = t.codigo;
  }
  const listaIds = Object.keys(tarifaDeLista);

  // Todos los tramos por cantidad (no solo el base) para que el carrito calcule
  // el precio por bolsa según cuánto lleva el cliente.
  const precios = listaIds.length
    ? await prisma.precioProducto.findMany({
        where: { listaId: { in: listaIds }, producto: { publicarTienda: true, activo: true } },
        include: { producto: { include: { fotos: { orderBy: [{ orden: "asc" }, { createdAt: "asc" }], select: { url: true } } } } },
      })
    : [];

  // Sabores (con descripción/foto para el detalle "¿cómo es este sabor?").
  const sabores = await prisma.sabor.findMany({ where: { activo: true }, select: { nombre: true, linea: true, descripcion: true, fotoUrl: true }, orderBy: { nombre: "asc" } });
  const saboresPorLinea: Record<string, string[]> = {};
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  const infoSabor: Record<string, { desc: string | null; foto: string | null }> = {};
  for (const s of sabores) {
    (saboresPorLinea[s.linea] ??= []).push(s.nombre);
    if (s.descripcion || s.fotoUrl) infoSabor[norm(s.nombre)] = { desc: s.descripcion, foto: s.fotoUrl };
  }
  // Sabores del producto (con info): propios (saboresTienda) o los de su línea; + mixto.
  // Los agotados (bodega los marca) se muestran tachados y no se pueden elegir.
  const saboresDe = (prod: { saboresTienda: string | null; saboresNoDisp: string | null; permiteMixto: boolean; linea: string }) => {
    const propios = listaSabores(prod.saboresTienda);
    const base = propios.length > 0 ? propios : (saboresPorLinea[prod.linea] ?? []);
    const noDisp = new Set(listaSabores(prod.saboresNoDisp));
    const nombres = [...(prod.permiteMixto ? [MIXTO] : []), ...base];
    return nombres.map((nombre) => ({ nombre, agotado: noDisp.has(nombre), ...(infoSabor[norm(nombre)] ?? { desc: null, foto: null }) }));
  };

  // Grupo Helados / Dulces por línea (o por nombre, para combos con línea "otro").
  const DULCES = new Set(["trufa", "trufas", "cuchufli", "cocada"]);
  const grupoDe = (linea: string, nombre: string) =>
    DULCES.has(linea) || /trufa|cuchufl|cocada|bombon/.test(norm(nombre)) ? "dulces" : "helados";

  // Agrupa por producto y arma el precio de cada tarifa (base + tramos por cantidad).
  type Tramo = { desde: number; precio: number };
  const porProd = new Map<string, { producto: (typeof precios)[number]["producto"]; precios: Record<string, number>; tramos: Record<string, Tramo[]> }>();
  for (const p of precios) {
    const tar = tarifaDeLista[p.listaId];
    if (!tar) continue;
    // Privacidad: los precios de distribución nunca viajan al navegador.
    if (TARIFAS_PRIVADAS.has(tar) && !distrib) continue;
    if (!porProd.has(p.producto.id)) porProd.set(p.producto.id, { producto: p.producto, precios: {}, tramos: {} });
    const reg = porProd.get(p.producto.id)!;
    (reg.tramos[tar] ??= []).push({ desde: p.cantidadMinima, precio: Number(p.precio) });
    if (p.cantidadMinima === 1) reg.precios[tar] = Number(p.precio);
  }
  // Ordena los tramos por cantidad ascendente y, si no hay base (cm=1), usa el tramo más chico.
  for (const reg of porProd.values()) {
    for (const [tar, tramos] of Object.entries(reg.tramos)) {
      tramos.sort((a, b) => a.desde - b.desde);
      if (reg.precios[tar] == null && tramos[0]) reg.precios[tar] = tramos[0].precio;
    }
    // Distribuidor con código: si un producto aún no tiene precio de distribuidor, ve el de Negocio.
    if (distrib && !reg.tramos.distribuidor && reg.tramos.comerciante) {
      reg.tramos.distribuidor = reg.tramos.comerciante;
      reg.precios.distribuidor = reg.precios.comerciante;
    }
  }

  // Promos y box: los sabores de cada producto que traen (Tú y Yo, paletas, postres...).
  const specs = new Map<string, CompSpec[]>();
  for (const { producto } of porProd.values()) {
    const c = leerComponentes(producto.componentesPromo);
    if (c.length > 0) specs.set(producto.id, c);
  }
  const skus = [...new Set([...specs.values()].flat().map((c) => c.sku).filter((s): s is string => !!s))];
  const compProds = skus.length
    ? await prisma.producto.findMany({ where: { sku: { in: skus } }, select: { sku: true, saboresTienda: true, saboresNoDisp: true, linea: true } })
    : [];
  const compPorSku = new Map(compProds.map((p) => [p.sku!, p]));
  const componentesDe = (id: string) =>
    (specs.get(id) ?? []).map((c) => {
      const cp = c.sku ? compPorSku.get(c.sku) : undefined;
      return { nombre: c.nombre, und: c.und, max: c.sabores, sabores: cp ? saboresDe({ ...cp, permiteMixto: false }) : [] };
    });

  // Disponibilidad según el stock que registra Bodega (solo productos que bodega cuenta).
  const stockBodega = await stockBodegaPorProducto([...porProd.keys()]);

  const productos = [...porProd.values()]
    .map(({ producto, precios, tramos }) => ({
      id: producto.id,
      nombre: producto.nombre,
      descripcion: producto.descripcion,
      formato: producto.formato,
      seccion: producto.seccion ?? "propio",
      fotoUrl: producto.fotoUrl || imagenDefault(producto.nombre),
      fotos: (producto.fotos.length > 0 ? producto.fotos.map((f) => f.url) : [producto.fotoUrl || imagenDefault(producto.nombre)]).filter((u): u is string => !!u),
      precios, // { detalle, online, comerciante, distribuidor } — precio base (1 unidad)
      tramos, // { tarifa: [{desde, precio}] } — descuento por cantidad
      sabores: saboresDe(producto),
      grupo: grupoDe(producto.linea, producto.nombre),
      min: producto.minTienda ?? 1,
      max: producto.maxTienda ?? 0,
      paso: Math.max(1, producto.pasoTienda ?? 1), // de a cuánto se suma (bolsa de 50 → 50)
      minReparto: producto.minReparto ?? 0, // desde cuántas und hay reparto (solo negocios)
      disponible: estadoDisponible(stockBodega.get(producto.id), producto.minTienda ?? 1),
      pronto: producto.tiendaPronto,
      // Recargo por elegir sabor: productos con "al azar" (por unidad) y promos/box (por box).
      recargo: producto.seccion === "promo" || producto.permiteMixto ? producto.recargoSabor : 0,
      componentes: componentesDe(producto.id),
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));

  // Portada: sabores de Tú y Yo y paletas de leche agotados hoy (bodega o caja los marca).
  // Un sabor se apaga si ningún producto de esa línea lo tiene disponible.
  const primera = (s: string) => norm(s).split(/\s+/)[0] ?? "";
  const agotadosDe = async (skus: string[]) => {
    const prods = await prisma.producto.findMany({ where: { sku: { in: skus }, activo: true }, select: { saboresTienda: true, saboresNoDisp: true } });
    const listados = new Set<string>();
    const hay = new Set<string>();
    for (const pr of prods) {
      const noDisp = new Set(listaSabores(pr.saboresNoDisp).map(primera));
      for (const s of listaSabores(pr.saboresTienda)) {
        listados.add(primera(s));
        if (!noDisp.has(primera(s))) hay.add(primera(s));
      }
    }
    return [...listados].filter((s) => !hay.has(s));
  };
  const [agotadosTyy, agotadosPaleta] = await Promise.all([
    agotadosDe(["HEL-tu-y-yo", "HEL-tu-y-yo-surtido"]),
    agotadosDe(["HEL-paleta-de-leche"]),
  ]);

  const tarifas = TARIFAS_TIENDA.map((t) => ({ codigo: t.codigo, label: t.label, icono: t.icono, cond: t.cond, privado: TARIFAS_PRIVADAS.has(t.codigo) && !distrib }));

  return (
    <Tienda
      negocio={empresa?.nombre ?? "Tienda"}
      logoUrl="/marca/logo.png"
      productos={productos}
      tarifas={tarifas}
      email={site.email}
      sinConfig={listaIds.length === 0 || productos.length === 0}
      mpActivo={mpConfigurado()}
      retiroTxt={site.salaVentas.replace(/^Sala de ventas:\s*/i, "")}
      horarioRetiro={site.horarioRetiro}
      tarifaInicial={tarifaInicial}
      clientePrefill={distrib ? { nombre: distrib.nombreNegocio, telefono: distrib.whatsapp } : clientePrefill ? { nombre: clientePrefill.nombreNegocio, telefono: clientePrefill.whatsapp, documento: clientePrefill.tipoDocumentoDefault, rut: clientePrefill.rut } : null}
      codigoDistribuidor={distrib ? normCodigoDistribuidor(cod) : undefined}
      distribuidorNombre={distrib?.nombreNegocio}
      codigoMalo={!!cod && !distrib}
      agotadosTyy={agotadosTyy}
      agotadosPaleta={agotadosPaleta}
    />
  );
}
