// Dominio: resolución de precios. Fuente única de verdad para "qué precio corresponde".
// Regla del ecosistema: un producto ÚNICO, muchos precios en listas. El sistema
// determina automáticamente la lista según el cliente y el canal (nunca se inventa).

import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

/** Canal por defecto según el tipo de cliente (cuando el cliente no tiene lista asignada). */
export const canalPorTipoCliente: Record<string, string> = {
  ruta: "reparto",
  distribuidor: "distribuidor",
  revendedor: "revendedor",
  mayorista: "distribuidor",
  negocio_retiro: "negocio",
  local_recurrente: "sala",
  consumidor: "sala",
  prospecto: "sala",
  // compatibilidad
  negocio: "negocio",
  punto_benechito: "punto",
  supermercado: "supermercado",
};

/**
 * Zonas de precio de RUTA (mayorista). El precio se aplica AUTOMÁTICAMENTE según la
 * comuna del cliente mayorista/ruta — no según el tipo de cliente. Cada zona tiene su
 * lista de precios (ListaPrecio.zona). Si la comuna de un cliente calza con una zona y
 * existe su lista, se usa ese precio. Agregar comunas aquí según se necesite.
 */
export const ZONAS_RUTA: { zona: string; nombre: string; comunas: string[] }[] = [
  { zona: "coronel_lota", nombre: "Ruta Coronel–Lota", comunas: ["coronel", "lota"] },
  { zona: "metropolitano", nombre: "Ruta Metropolitano", comunas: ["san pedro", "concepcion", "conce", "chiguayante", "hualpen", "talcahuano", "penco", "hualqui"] },
  { zona: "los_angeles", nombre: "Ruta Los Ángeles", comunas: ["santa juana", "los angeles", "nacimiento", "negrete", "laja", "san rosendo", "cabrero", "yumbel"] },
];

const normComuna = (s?: string | null) => (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();

/** Devuelve la zona de ruta a la que pertenece una comuna (o null si no calza con ninguna). */
export function zonaDeComuna(comuna?: string | null): string | null {
  const c = normComuna(comuna);
  if (!c) return null;
  for (const z of ZONAS_RUTA) {
    if (z.comunas.some((x) => c === x || c.includes(x))) return z.zona;
  }
  return null;
}

/** Tipos de cliente (orden para UI). */
export const TIPOS_CLIENTE = [
  "ruta",
  "distribuidor",
  "revendedor",
  "mayorista",
  "negocio_retiro",
  "local_recurrente",
  "consumidor",
  "prospecto",
] as const;

/** Etiquetas legibles de tipos de cliente (para UI). */
export const tipoClienteLabel: Record<string, string> = {
  ruta: "Ruta",
  distribuidor: "Distribuidor",
  revendedor: "Revendedor",
  mayorista: "Mayorista (tacheros)",
  negocio_retiro: "Negocio retiro",
  local_recurrente: "Local recurrente",
  consumidor: "Consumidor final",
  prospecto: "Prospecto",
  // compatibilidad con datos antiguos
  negocio: "Negocio",
  punto_benechito: "Punto Benechito",
  supermercado: "Supermercado",
};

/** Qué compra el cliente. */
export const COMPRA_TIPOS = ["dulce", "helado", "ambos"] as const;
export const compraLabel: Record<string, string> = {
  dulce: "🍫 Dulces",
  helado: "🍦 Helados",
  ambos: "🍫🍦 Ambos",
};

/** Etiquetas legibles de canales (para UI). */
export const canalLabel: Record<string, string> = {
  sala: "Sala de Ventas",
  caja: "Caja del local",
  minorista: "Local minorista",
  mayorista: "Local mayorista",
  web: "Web",
  reparto: "Reparto",
  negocio: "Negocio",
  punto: "Punto Benechito",
  revendedor: "Revendedor",
  distribuidor: "Distribuidor",
  supermercado: "Supermercado",
};

/**
 * Perfiles de precio que se editan por producto (en el Catálogo). Cada perfil
 * se guarda en su lista por canal; cada app monta el precio de su perfil.
 * Orden = cómo se muestran en el editor.
 */
export const PERFILES_PRECIO = [
  { id: "sala", label: "Local · unitario", icono: "🧍" },
  { id: "minorista", label: "Local · minorista", icono: "🛍️" },
  { id: "mayorista", label: "Local · mayorista", icono: "📦" },
  { id: "reparto", label: "Reparto (vendedor)", icono: "🚚" },
  { id: "distribuidor", label: "Distribuidor", icono: "🏭" },
  { id: "web", label: "Tienda online", icono: "💻" },
] as const;

/**
 * Escalones del LOCAL por CANTIDAD: en el POS del local no se elige el perfil a mano,
 * el precio se activa solo según cuántas unidades lleva el cliente.
 *   1 → unitario (sala) · 6+ → minorista · 50+ → mayorista.
 * Además, cualquier tramo por volumen definido en la lista Sala (100, 200, 500…)
 * se agrega sobre estos escalones para bajar aún más el precio por bolsa.
 */
export const ESCALONES_LOCAL: { perfil: string; desde: number; label: string }[] = [
  { perfil: "sala", desde: 1, label: "Unitario" },
  { perfil: "minorista", desde: 6, label: "Minorista (6+)" },
  { perfil: "mayorista", desde: 50, label: "Mayorista (50+)" },
];

/**
 * Determina la lista de precios que corresponde a un cliente (Negocio).
 * Prioridad: lista asignada explícitamente → lista por canal del tipo de cliente.
 * Devuelve el id de la lista, o null si no hay ninguna configurada.
 */
export async function listaParaCliente(negocioId: string): Promise<string | null> {
  const cliente = await prisma.negocio.findUnique({
    where: { id: negocioId },
    select: { listaPrecioId: true, tipoCliente: true, comuna: true },
  });
  if (!cliente) return null;
  if (cliente.listaPrecioId) return cliente.listaPrecioId;

  const canal = canalPorTipoCliente[cliente.tipoCliente] ?? "sala";

  // Precio por ZONA de ruta: para clientes mayoristas/ruta (canal distinto de "sala"),
  // el precio depende de la comuna. Si calza con una zona y existe su lista, se usa.
  if (canal !== "sala") {
    const zona = zonaDeComuna(cliente.comuna);
    if (zona) {
      const listaZona = await prisma.listaPrecio.findFirst({ where: { zona, activo: true }, select: { id: true } });
      if (listaZona) return listaZona.id;
    }
  }

  const lista = await prisma.listaPrecio.findFirst({
    where: { canal, activo: true },
    select: { id: true },
  });
  return lista?.id ?? null;
}

/** Lista de precios que corresponde a un TIPO de cliente (sin cliente concreto). */
export async function listaIdPorTipo(tipoCliente: string): Promise<string | null> {
  const canal = canalPorTipoCliente[tipoCliente] ?? "sala";
  const lista = await prisma.listaPrecio.findFirst({ where: { canal, activo: true }, select: { id: true } });
  return lista?.id ?? null;
}

/**
 * Resuelve el precio unitario de un producto en una lista, considerando tramos por
 * cantidad (cantidadMinima). Elige el mejor tramo aplicable a la cantidad dada.
 * Devuelve el precio ya con descuento aplicado, o null si el producto no tiene precio en la lista.
 */
export async function resolverPrecio(
  productoId: string,
  listaId: string,
  cantidad = 1,
): Promise<Prisma.Decimal | null> {
  const tramos = await prisma.precioProducto.findMany({
    where: { productoId, listaId, cantidadMinima: { lte: cantidad } },
    orderBy: { cantidadMinima: "desc" },
    take: 1,
  });
  const tramo = tramos[0];
  if (!tramo) return null;
  if (tramo.descuento) return tramo.precio.minus(tramo.descuento);
  return tramo.precio;
}

/**
 * Precio unitario para un cliente concreto (combina listaParaCliente + resolverPrecio).
 * Es el punto de entrada que usarán POS, pedidos, chatbot y agentes IA.
 */
export async function precioParaCliente(
  negocioId: string,
  productoId: string,
  cantidad = 1,
): Promise<Prisma.Decimal | null> {
  const listaId = await listaParaCliente(negocioId);
  if (!listaId) return null;
  return resolverPrecio(productoId, listaId, cantidad);
}

/**
 * Precios de RUTA de un cliente (los mismos que usa la app del vendedor): su lista
 * (asignada, por zona o por tipo) con los tramos por cantidad. Para mostrar en su portal.
 */
export async function preciosRutaDe(negocioId: string): Promise<{
  lista: string | null;
  productos: { id: string; nombre: string; formato: string | null; unidadesPack: number | null; precio: number; tramos: { desde: number; precio: number }[] }[];
}> {
  const listaId = await listaParaCliente(negocioId);
  if (!listaId) return { lista: null, productos: [] };
  const [lista, precios, tramosRaw] = await Promise.all([
    prisma.listaPrecio.findUnique({ where: { id: listaId }, select: { nombre: true } }),
    prisma.precioProducto.findMany({
      where: { listaId, cantidadMinima: 1 },
      include: { producto: { select: { id: true, nombre: true, formato: true, activo: true, soloLocal: true, unidadesPack: true } } },
    }),
    prisma.precioProducto.findMany({
      where: { listaId, cantidadMinima: { gt: 1 } },
      select: { productoId: true, cantidadMinima: true, precio: true, descuento: true },
    }),
  ]);
  const tramosDe = new Map<string, { desde: number; precio: number }[]>();
  for (const t of tramosRaw) {
    const arr = tramosDe.get(t.productoId) ?? [];
    arr.push({ desde: t.cantidadMinima, precio: Number(t.precio) - Number(t.descuento ?? 0) });
    tramosDe.set(t.productoId, arr);
  }
  const productos = precios
    .filter((p) => p.producto.activo && !p.producto.soloLocal && Number(p.precio) > 0)
    .map((p) => ({
      id: p.producto.id,
      nombre: p.producto.nombre,
      formato: p.producto.formato,
      unidadesPack: p.producto.unidadesPack,
      precio: Number(p.precio),
      tramos: (tramosDe.get(p.producto.id) ?? []).sort((a, b) => a.desde - b.desde),
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  return { lista: lista?.nombre ?? null, productos };
}
