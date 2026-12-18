"use client";

import { ETIQUETA_DISP, type Disponibilidad } from "@/lib/disponibilidad-ui";
import { useMemo, useState, type CSSProperties } from "react";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { whatsappLink } from "@/lib/config";
import { crearPedidoTienda } from "./actions";
import UbicacionCliente from "./UbicacionCliente";
import CarruselFotos from "@/app/_shared/CarruselFotos";
import ComoPedir from "@/app/_shared/ComoPedir";
import { conEleccion, textoEleccion } from "@/lib/sabores-eleccion";

type SaborInfo = { nombre: string; desc: string | null; foto: string | null; agotado?: boolean };
type Componente = { nombre: string; und: number; max: number; sabores: SaborInfo[] };
type Tramo = { desde: number; precio: number };
type Prod = { id: string; nombre: string; descripcion: string | null; formato: string | null; seccion: string; fotoUrl: string | null; fotos?: string[]; precios: Record<string, number>; tramos?: Record<string, Tramo[]>; sabores: SaborInfo[]; grupo: string; min: number; max: number; paso: number; minReparto: number; disponible?: Disponibilidad; pronto?: boolean; recargo?: number; componentes?: Componente[] };
type Tarifa = { codigo: string; label: string; icono: string; cond: string; privado?: boolean };

const GRUPOS = [
  { codigo: "helados", label: "Helados artesanales", icono: "🍧" },
  { codigo: "dulces", label: "Dulces artesanales", icono: "🍫" },
];

const GRAD: Record<string, string> = {
  propio: "from-[#f28a1e] to-[#d8a944]",
  distribucion: "from-[#1479c4] to-[#0f5e9c]",
  ruta: "from-[#e0730c] to-[#f28a1e]",
  promo: "from-[#e23b2c] to-[#f28a1e]",
};

/** Dibujo (emoji) del producto según su nombre, para cuando no tiene foto. */
function emojiProd(nombre: string): string {
  const n = nombre.toLowerCase();
  if (n.includes("tú y yo") || n.includes("tu y yo")) return "🍦";
  if (n.includes("premi")) return "⭐";
  if (n.includes("paleta") && n.includes("agua")) return "🧊";
  if (n.includes("paleta")) return "🍡";
  if (n.includes("postre")) return "🍨";
  if (n.includes("copa") || n.includes("garza") || n.includes("vaso") || n.includes("veneciano")) return "🥤";
  if (n.includes("balde") || n.includes("bacha") || n.includes("litro")) return "🪣";
  if (n.includes("trufa")) return "🍫";
  if (n.includes("cuchufl")) return "🥐";
  if (n.includes("cocada")) return "🥥";
  return "🍦";
}

type Var = CSSProperties & Record<`--${string}`, string>;

// Productos de hoy que flotan en la portada de la tienda (los mismos recortes de la portada de benechito.com).
const VITRINA: { src: string; alt: string; w: number; h: number; s: Var }[] = [
  { src: "/flotantes/tuyyo-grande.webp", alt: "Tú y Yo Benechito", w: 463, h: 520,
    s: { left: "14%", top: "4%", width: "48%", "--z": "40px", "--r": "-6deg", "--t": "6.5s" } },
  { src: "/flotantes/bacha.webp", alt: "Bachas de helado de 5 litros", w: 440, h: 367,
    s: { right: "0%", top: "8%", width: "42%", "--z": "-20px", "--r": "9deg", "--t": "7.6s", "--dl": "-2s" } },
  { src: "/flotantes/leche.webp", alt: "Paletas de leche Benechito", w: 352, h: 394,
    s: { left: "-2%", top: "44%", width: "31%", "--z": "120px", "--r": "-16deg", "--t": "7s", "--dl": "-1s" } },
  { src: "/flotantes/agua.webp", alt: "Paletas de agua Benechito", w: 283, h: 340,
    s: { right: "2%", top: "44%", width: "22%", "--z": "90px", "--r": "15deg", "--t": "5.6s", "--dl": "-3s" } },
  { src: "/flotantes/postres.webp", alt: "Postres helados Benechito de 500 ml", w: 435, h: 319,
    s: { right: "10%", bottom: "0%", width: "46%", "--z": "150px", "--r": "4deg", "--t": "6.8s", "--dl": "-4s" } },
];

// Tú y Yo: los 12 sabores con su foto realista y sus ingredientes a los lados.
const SABORES_TYY: { slug: string; nombre: string; sub: string; a: string; b: string }[] = [
  { slug: "vainilla-chocolate", nombre: "Vainilla chocolate", sub: "El tradicional", a: "vainilla", b: "chocolate" },
  { slug: "menta-chocolate", nombre: "Menta", sub: "chocolate", a: "menta", b: "chocolate" },
  { slug: "platano-chocolate", nombre: "Plátano", sub: "chocolate", a: "platano", b: "chocolate" },
  { slug: "frutilla-vainilla", nombre: "Frutilla", sub: "vainilla", a: "frutilla", b: "vainilla" },
  { slug: "pistacho-mani", nombre: "Pistacho", sub: "maní", a: "pistacho", b: "mani" },
  { slug: "coco-manjar", nombre: "Coco", sub: "manjar", a: "coco", b: "manjar" },
  { slug: "mora-crema", nombre: "Mora", sub: "crema", a: "mora", b: "crema" },
  { slug: "chirimoya-naranja", nombre: "Chirimoya", sub: "naranja", a: "chirimoya", b: "naranja" },
  { slug: "naranja-chocolate", nombre: "Naranja", sub: "chocolate", a: "naranja", b: "chocolate" },
  { slug: "pasas-al-ron-vino", nombre: "Pasas al ron", sub: "y vino", a: "pasas", b: "vino" },
  { slug: "algodon-chicle", nombre: "Algodón", sub: "chicle", a: "algodon", b: "chicle" },
  { slug: "valentin", nombre: "Valentín", sub: "fruto rojo y chocolate", a: "frutos_rojos", b: "chocolate" },
];

// Paletas de leche: los 10 sabores del póster (80 ml), con su ingrediente al lado.
const SABORES_PALETA: { slug: string; nombre: string; ing: string }[] = [
  { slug: "chocolate", nombre: "Chocolate", ing: "chocolate" },
  { slug: "frutilla", nombre: "Frutilla", ing: "frutilla" },
  { slug: "manjar", nombre: "Manjar", ing: "manjar" },
  { slug: "menta", nombre: "Menta", ing: "menta" },
  { slug: "mora", nombre: "Mora", ing: "mora" },
  { slug: "naranja", nombre: "Naranja", ing: "naranja" },
  { slug: "platano", nombre: "Plátano", ing: "platano" },
  { slug: "vainilla", nombre: "Vainilla", ing: "vainilla" },
  { slug: "algodon", nombre: "Algodón", ing: "algodon" },
  { slug: "pistacho", nombre: "Pistacho", ing: "pistacho" },
];

// Páginas del catálogo por mayor (precios por cantidad), al final de la tienda.
const CATALOGO: { src: string; alt: string; h?: number }[] = [
  { src: "/catalogo/paginas/poster-tu-y-yo.webp", alt: "Tú y Yo, hecho a lo Benechito: 12 sabores", h: 1273 },
  { src: "/catalogo/paginas/poster-paletas.webp", alt: "Paletas de leche de 80 ml: 10 sabores", h: 1273 },
  { src: "/catalogo/paginas/poster-postres.webp", alt: "Postres helados de 500 ml: 21 sabores", h: 1273 },
  { src: "/catalogo/paginas/resumen.webp", alt: "Resumen de precios por mayor Benechito" },
  { src: "/catalogo/paginas/tu-y-yo.webp", alt: "Tú y Yo: precios por cantidad" },
  { src: "/catalogo/paginas/tu-y-yo-sabores.webp", alt: "Tú y Yo: los 12 sabores" },
  { src: "/catalogo/paginas/paleta-leche.webp", alt: "Paleta de leche: precios por cantidad" },
  { src: "/catalogo/paginas/paleta-leche-sabores.webp", alt: "Paleta de leche: los 10 sabores" },
  { src: "/catalogo/paginas/paleta-agua.webp", alt: "Paleta de agua: precios por cantidad" },
  { src: "/catalogo/paginas/postres.webp", alt: "Postres de 500 ml: precios por cantidad" },
  { src: "/catalogo/paginas/postres-sabores.webp", alt: "Postres de 500 ml: los 21 sabores" },
  { src: "/catalogo/paginas/bacha-5l.webp", alt: "Bacha de 5 litros: precios por cantidad" },
];

// Granas de colores que caen sobre la portada azul.
const CHISPAS = [
  [6, "#f28a1e", 8, 0], [18, "#ffffff", 11, -4], [31, "#e23b2c", 9, -7], [44, "#eccb78", 12, -2],
  [57, "#2f9e44", 10, -6], [70, "#ffffff", 13, -3], [83, "#f28a1e", 9.5, -8], [94, "#eccb78", 11.5, -5],
] as const;

const KEY = (id: string, sabor: string) => `${id}::${sabor}`;

export default function Tienda({
  negocio, logoUrl, productos, tarifas = [], email, sinConfig, tarifaInicial, clientePrefill, mpActivo = false, retiroTxt, horarioRetiro,
  codigoDistribuidor, distribuidorNombre, codigoMalo = false, agotadosTyy = [], agotadosPaleta = [],
}: {
  negocio: string; logoUrl?: string; productos: Prod[]; tarifas?: Tarifa[]; email?: string; sinConfig: boolean;
  tarifaInicial?: string; clientePrefill?: { nombre: string; telefono: string; documento?: string; rut?: string | null } | null;
  mpActivo?: boolean; retiroTxt?: string; horarioRetiro?: string;
  codigoDistribuidor?: string; distribuidorNombre?: string; codigoMalo?: boolean;
  agotadosTyy?: string[]; agotadosPaleta?: string[];
}) {
  const offTyy = new Set(agotadosTyy);
  const offPaleta = new Set(agotadosPaleta);
  const clave = (slug: string) => slug.split("-")[0];
  const byId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const [cart, setCart] = useState<Record<string, number>>({}); // key = id::sabor -> cantidad
  const [sel, setSel] = useState<Record<string, string>>({}); // sabor elegido por producto
  const [elec, setElec] = useState<Record<string, string[][]>>({}); // promos y box: sabores por producto que traen
  const [tarifa, setTarifa] = useState(tarifaInicial ?? tarifas[0]?.codigo ?? "detalle");
  const [abierto, setAbierto] = useState(false);
  // Tipo de cliente: el reparto es SOLO para negocios; los particulares solo retiran.
  const [tipoCliente, setTipoCliente] = useState<"" | "negocio" | "particular">(clientePrefill ? "negocio" : "");
  const [entrega, setEntrega] = useState("retiro");
  const [comuna, setComuna] = useState(""); // comuna del reparto (día de ruta)
  const [ubicOk, setUbicOk] = useState(false); // ¿el cliente compartió ubicación?
  const [detalleSabor, setDetalleSabor] = useState<SaborInfo | null>(null); // modal "¿cómo es?"
  const [detalleProd, setDetalleProd] = useState<Prod | null>(null); // ficha del producto

  // Precio que se muestra: el de la cantidad mínima que se puede pedir (no el de 1 und,
  // porque la tienda ya no vende por unidad).
  const precioDe = (p: Prod) => {
    const tramos = p.tramos?.[tarifa] ?? [];
    let pr = p.precios[tarifa] ?? Object.values(p.precios)[0] ?? 0;
    if (tramos.length > 0) { pr = tramos[0].precio; for (const t of tramos) if (Math.max(1, p.min) >= t.desde) pr = t.precio; }
    return pr;
  };
  const minOf = (id: string) => Math.max(1, byId.get(id)?.min ?? 1);
  const pasoOf = (id: string) => Math.max(1, byId.get(id)?.paso ?? 1);
  const maxOf = (id: string) => byId.get(id)?.max ?? 0;
  // Tramos por cantidad de la tarifa actual (para mostrar el descuento por bolsa).
  const tramosDe = (p: Prod) => p.tramos?.[tarifa] ?? [];
  // Tamaño del pack de fábrica (bolsa de 50, pack de 16). Se vende de a pack, así que
  // el precio grande que se muestra es el del pack, y el valor por unidad va aparte.
  const packDe = (p: Prod) => Math.max(1, p.paso > 1 ? p.paso : p.min);
  const precioPack = (p: Prod) => precioDe(p) * packDe(p);
  const etiquetaPack = (p: Prod) => (packDe(p) > 1 ? ` · ${packDe(p)} und` : "");
  // Precio más bajo de una tarifa comprando más (su último tramo). Para la línea suave
  // "comprando más cantidad queda a X" en particular y promociones (hasta Negocio).
  const masBajoDe = (p: Prod, tar: string) => {
    const tr = p.tramos?.[tar] ?? [];
    return tr.length > 0 ? Math.min(...tr.map((t) => t.precio)) : p.precios[tar];
  };
  const pistaNegocio = (p: Prod) => {
    if (tarifa !== "detalle" && tarifa !== "online") return null;
    if (p.seccion === "promo" || !tarifas.some((t) => t.codigo === "comerciante")) return null;
    const neg = masBajoDe(p, "comerciante");
    return neg != null && neg < precioDe(p) ? neg : null;
  };
  // Tarifa privada (distribución): no se muestran precios; se piden por correo.
  const tarifaActual = tarifas.find((t) => t.codigo === tarifa);
  const privada = !!tarifaActual?.privado;
  const mailtoDistrib = `mailto:${email ?? ""}?subject=${encodeURIComponent("Precios de distribución Benechito")}&body=${encodeURIComponent("Hola, quiero recibir la lista de precios de distribución.\n\nNegocio: \nComuna: \nQué productos me interesan: ")}`;

  const agregar = (id: string, sabor: string) => byId.get(id)?.pronto ? undefined : setCart((c) => {
    const k = KEY(id, sabor);
    const actual = c[k] ?? 0;
    const max = maxOf(id);
    const next = actual === 0 ? minOf(id) : actual + pasoOf(id);
    if (max > 0 && next > max) return c;
    return { ...c, [k]: next };
  });
  const setQty = (k: string, id: string, q: number) => setCart((c) => {
    const min = minOf(id); const max = maxOf(id);
    const x = { ...c };
    if (q < min) delete x[k]; // bajo el mínimo → se quita
    else x[k] = max > 0 ? Math.min(q, max) : q;
    return x;
  });

  // Unidades totales por producto (sumando todos sus sabores) → define el tramo por cantidad.
  const qtyPorProd = useMemo(() => {
    const m: Record<string, number> = {};
    for (const [k, cant] of Object.entries(cart)) { const id = k.split("::")[0]; m[id] = (m[id] ?? 0) + cant; }
    return m;
  }, [cart]);

  const items = useMemo(() => Object.entries(cart).map(([k, cant]) => {
    const [id, sabor] = k.split("::");
    const p = byId.get(id);
    if (!p) return null;
    const tramos = p.tramos?.[tarifa] ?? [];
    const qty = qtyPorProd[id] ?? cant;
    let pr = p.precios[tarifa] ?? Object.values(p.precios)[0] ?? 0;
    if (tramos.length > 0) { pr = tramos[0].precio; for (const t of tramos) if (qty >= t.desde) pr = t.precio; }
    if (conEleccion(sabor)) pr += p.recargo ?? 0; // eligió sabor (no al azar)
    return { k, id, sabor, p, cant, precio: pr, sub: pr * cant };
  }).filter(Boolean) as { k: string; id: string; sabor: string; p: Prod; cant: number; precio: number; sub: number }[], [cart, byId, tarifa, qtyPorProd]);

  const total = items.reduce((s, i) => s + i.sub, 0);
  // Reparto (solo negocios): cada producto debe llegar a su mínimo de reparto (pack de fábrica).
  const faltaParaReparto = Object.entries(qtyPorProd)
    .map(([id, q]) => ({ p: byId.get(id), q }))
    .filter((x) => x.p && x.p.minReparto > 0 && x.q < x.p.minReparto) as { p: Prod; q: number }[];
  // Promos y box: solo con retiro en local (precio con retiro).
  const llevaPromo = items.some((i) => i.p.seccion === "promo");
  const puedeReparto = tipoCliente === "negocio" && faltaParaReparto.length === 0 && !llevaPromo;
  const entregaFinal = puedeReparto ? entrega : "retiro";
  const despachoListo = tipoCliente !== "" && (entregaFinal !== "despacho" || (comuna.trim() !== "" && ubicOk));
  const nUnid = items.reduce((s, i) => s + i.cant, 0);
  const carroJSON = JSON.stringify(items.map((i) => ({ productoId: i.id, cantidad: i.cant, sabor: i.sabor || undefined })));
  const enCarroProd = (id: string) => items.filter((i) => i.id === id).reduce((s, i) => s + i.cant, 0);
  // Las promos tienen su propio perfil: solo se muestran donde tienen precio.
  const visibles = productos.filter((p) => p.seccion !== "promo" || p.precios[tarifa] != null);
  const gruposConProd = GRUPOS.filter((g) => visibles.some((p) => p.grupo === g.codigo));
  const prodDeGrupo = (codigo: string) => visibles.filter((p) => p.grupo === codigo);
  const waPunto = whatsappLink("¡Hola Benechito! Quiero llevar un Punto Benechito o inscribirme para reparto 🙌");
  const waComercial = whatsappLink("¡Hola Benechito! Tengo una consulta comercial 🙌");

  // Sabor elegido: el que marcó el cliente si sigue disponible; si no, el primero que hay.
  const saborDe = (p: Prod) => {
    const marcado = sel[p.id];
    if (marcado && p.sabores.some((s) => s.nombre === marcado && !s.agotado)) return marcado;
    return p.sabores.find((s) => !s.agotado)?.nombre ?? "";
  };
  const esPromoConSabores = (p: Prod) => (p.componentes?.length ?? 0) > 0;
  const saborPromo = (p: Prod) => textoEleccion(p.componentes ?? [], elec[p.id] ?? []);
  const toggleSaborPromo = (p: Prod, i: number, nombre: string) => setElec((e) => {
    const actual = (e[p.id] ?? []).map((x) => [...x]);
    while (actual.length <= i) actual.push([]);
    const max = p.componentes?.[i]?.max ?? 1;
    if (actual[i].includes(nombre)) actual[i] = actual[i].filter((x) => x !== nombre);
    else if (actual[i].length < max) actual[i] = [...actual[i], nombre];
    return { ...e, [p.id]: actual };
  });
  const azarPromo = (p: Prod, i: number) => setElec((e) => {
    const actual = (e[p.id] ?? []).map((x) => [...x]);
    while (actual.length <= i) actual.push([]);
    actual[i] = [];
    return { ...e, [p.id]: actual };
  });

  // Tarjeta de producto (se usa en las dos secciones).
  const renderCard = (p: Prod) => {
    const grad = GRAD[p.seccion] ?? GRAD.propio;
    const enCarro = enCarroProd(p.id);
    const saborSel = saborDe(p);
    const saborObj = p.sabores.find((s) => s.nombre === saborSel);
    const hayDisp = p.sabores.filter((s) => !s.agotado).length;
    const sinSabores = p.sabores.length > 0 && hayDisp === 0;
    return (
      <div key={p.id} className="group flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-crema-2 transition hover:-translate-y-1 hover:shadow-xl">
        <button type="button" onClick={() => setDetalleProd(p)} className="relative aspect-square w-full overflow-hidden bg-white" title="Ver detalle del producto">
          {(p.fotos && p.fotos.length) || p.fotoUrl ? (
            <CarruselFotos urls={p.fotos && p.fotos.length ? p.fotos : p.fotoUrl ? [p.fotoUrl] : []} alt={p.nombre} className="h-full w-full" />
          ) : (
            <div className={`flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br ${grad}`}>
              <span className="text-6xl drop-shadow-sm">{emojiProd(p.nombre)}</span>
              <span className="px-2 text-center font-display text-sm font-bold leading-tight text-white/95">{p.nombre}</span>
            </div>
          )}
          <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2.5 py-1 text-sm font-extrabold text-tinta shadow">{privada ? "🔒 con código" : `${fmtCLP(precioPack(p))}${etiquetaPack(p)}`}</span>
          <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-tinta/70 text-xs font-bold text-white shadow">ⓘ</span>
          {enCarro > 0 && <span className="absolute left-2 top-2 rounded-full bg-azul px-2 py-0.5 text-xs font-bold text-white shadow">🛒 {enCarro}</span>}
        </button>
        <div className="flex flex-1 flex-col p-3">
          <p className="font-bold leading-tight text-tinta">{p.nombre}</p>
          {p.pronto && <span className="mt-1 inline-block w-fit rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700">⏳ Pronto</span>}
          {!p.pronto && p.disponible && <span className={`mt-1 inline-block w-fit rounded-full px-2 py-0.5 text-[11px] font-bold ${ETIQUETA_DISP[p.disponible].clase}`}>{ETIQUETA_DISP[p.disponible].txt}</span>}
          {(p.descripcion || p.formato) && <p className="mt-0.5 line-clamp-2 text-xs text-choco-2">{p.descripcion || p.formato}</p>}
          {p.sabores.length > 0 && <p className="mt-0.5 text-[11px] font-semibold text-naranja">{hayDisp === p.sabores.length ? `${p.sabores.length} sabores` : `${hayDisp} de ${p.sabores.length} sabores hoy`}</p>}
          {!privada && packDe(p) > 1 && <p className="mt-0.5 text-[11px] font-semibold text-choco-2">Pack de {packDe(p)} und · {fmtCLP(precioDe(p))} c/u</p>}
          {!privada && tramosDe(p).length > 1 && <p className="mt-0.5 text-[11px] font-bold text-green-600">💰 Por mayor desde {fmtCLP(tramosDe(p)[tramosDe(p).length - 1].precio)} c/u</p>}
          {pistaNegocio(p) != null && (
            <button type="button" onClick={() => setTarifa("comerciante")} className="mt-0.5 block text-left text-[11px] font-semibold text-azul underline-offset-2 hover:underline">
              🏪 Comprando más cantidad: desde {fmtCLP(pistaNegocio(p)!)} c/u · ver perfil Negocio
            </button>
          )}
          {p.min > 1 && packDe(p) !== p.min && <p className="text-[11px] text-choco-2">Mínimo {p.min}{p.max > 0 ? ` · máx ${p.max}` : ""}</p>}
          <div className="mt-2 space-y-2">
            {p.sabores.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select value={saborSel} onChange={(e) => setSel((s) => ({ ...s, [p.id]: e.target.value }))} className="min-w-0 flex-1 rounded-lg border border-crema-2 bg-crema/40 px-2 py-2 text-xs font-semibold text-tinta">
                  {p.sabores.map((sb) => <option key={sb.nombre} value={sb.nombre} disabled={sb.agotado}>{sb.agotado ? `✕ ${sb.nombre} (agotado)` : sb.nombre}</option>)}
                </select>
                <button type="button" onClick={() => saborObj && setDetalleSabor(saborObj)} title="¿Cómo es este sabor?"
                  className="shrink-0 rounded-lg bg-azul/10 px-2 py-2 text-sm font-bold text-azul active:scale-90">ⓘ</button>
              </div>
            )}
            {!privada && (p.recargo ?? 0) > 0 && (
              <p className="text-[11px] font-semibold text-choco-2">🎲 Al azar: precio normal · Eligiendo sabor: +{fmtCLP(p.recargo ?? 0)} {esPromoConSabores(p) ? "por box" : "c/u"}</p>
            )}
            {privada ? (
              <a href={mailtoDistrib} className="block w-full rounded-xl bg-[#6b3f1d] py-2.5 text-center text-sm font-extrabold text-white shadow-sm transition active:scale-95">
                📧 Pedir precios
              </a>
            ) : p.pronto ? (
              <button type="button" disabled className="w-full cursor-not-allowed rounded-xl bg-crema-2 py-2.5 text-sm font-extrabold text-choco-2">
                ⏳ Pronto
              </button>
            ) : sinSabores ? (
              <button type="button" disabled className="w-full cursor-not-allowed rounded-xl bg-crema-2 py-2.5 text-sm font-extrabold text-choco-2">
                Sin sabores hoy
              </button>
            ) : esPromoConSabores(p) ? (
              <button type="button" onClick={() => setDetalleProd(p)} className="w-full rounded-xl bg-azul py-2.5 text-sm font-extrabold text-white shadow-sm transition active:scale-95 hover:bg-azul-2">
                🎨 Elegir sabores
              </button>
            ) : (
              <button onClick={() => agregar(p.id, saborSel)} className="w-full rounded-xl bg-azul py-2.5 text-sm font-extrabold text-white shadow-sm transition active:scale-95 hover:bg-azul-2">
                Agregar{p.min > 1 ? ` ${p.min}` : ""}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="relative min-h-screen bg-papel pb-28">
      {/* Fondo de sellos: paletas, chocolate, leche, frutas, frutos secos */}
      <div className="bg-sellos pointer-events-none fixed inset-0 opacity-[0.05]" />

      <header className="sticky top-0 z-20 border-b border-crema-2/70 bg-crema/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-2.5">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt={negocio} className="h-11 w-auto drop-shadow-sm" />
          ) : (
            <span className="font-display text-xl font-extrabold tracking-tight text-tinta">{negocio}</span>
          )}
          <button onClick={() => nUnid > 0 && setAbierto(true)} className="rounded-full bg-white px-4 py-2 text-sm font-bold text-azul shadow-sm ring-1 ring-crema-2">
            🛒 {nUnid > 0 && <span className="ml-1">{nUnid}</span>}
          </button>
        </div>
      </header>

      <main className="relative mx-auto max-w-4xl px-4">
        {/* Portada azul Benechito, horizontal, con productos */}
        <section className="relative mt-4 overflow-hidden rounded-[1.75rem] shadow-xl"
          style={{ background: "radial-gradient(circle at 50% 22%, #33abe6 0%, #1479c4 48%, #0f5e9c 100%)" }}>
          {/* rayos + sellos de marca de fondo */}
          <div className="pointer-events-none absolute inset-0" style={{ background: "repeating-conic-gradient(from 0deg at 50% 18%, rgba(255,255,255,0.10) 0deg 7deg, transparent 7deg 15deg)" }} />
          <div className="bg-sellos pointer-events-none absolute inset-0 opacity-[0.06]" />
          <div className="aurora" aria-hidden><span className="a1" /><span className="a2" /><span className="a3" /></div>
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
            {CHISPAS.map(([x, c, t, dl], i) => (
              <span key={i} className="chispa" style={{ left: `${x}%`, background: c, "--t": `${t}s`, "--dl": `${dl}s` } as Var} />
            ))}
          </div>
          <div className="relative grid items-center gap-4 p-6 sm:grid-cols-2 sm:p-8">
            {/* Texto + logo */}
            <div className="text-center sm:text-left">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt={negocio} className="mx-auto h-24 w-auto drop-shadow-lg sm:mx-0 sm:h-28" />
              ) : (
                <h1 className="font-display text-4xl font-extrabold text-white drop-shadow">{negocio}</h1>
              )}
              <p className="script mt-1 text-2xl text-white drop-shadow-sm">Hecho a lo Benechito ♥</p>
              <p className="mt-1 text-sm font-bold uppercase tracking-wider text-white/85">Productos Artesanales Helados</p>
              <p className="mt-3 font-display text-3xl font-extrabold leading-tight text-white drop-shadow sm:text-4xl">Irresistible <span className="texto-brillo">Sabor Artesanal</span></p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs font-bold text-azul sm:justify-start">
                <span className="rounded-full bg-white px-3 py-1.5 shadow-sm">🏪 Retiro en local</span>
                <span className="rounded-full bg-white px-3 py-1.5 shadow-sm">🚚 Reparto a negocios</span>
                {mpActivo && <span className="rounded-full bg-white px-3 py-1.5 shadow-sm">💳 Pago en línea</span>}
              </div>
            </div>
            {/* Vitrina: los productos de hoy flotando en 3D (mismas piezas que la portada) */}
            <div className="flex justify-center" data-entra="giro">
              <div className="escena escena--tienda">
                <div className="escena__mundo">
                  <div className="escena__anillo" />
                  <div className="escena__anillo escena__anillo--2" />
                  <div className="escena__disco" />
                  {VITRINA.map((p) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={p.src} src={p.src} alt={p.alt} width={p.w} height={p.h} className="pieza" style={p.s} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {sinConfig ? (
          <div className="mt-6 rounded-2xl border border-dashed border-crema-2 bg-white p-8 text-center text-sm text-choco-2">
            La tienda aún no tiene productos publicados. (En el panel: <b>Catálogo → 📷 Fotos tienda</b>.)
          </div>
        ) : (
          <>
            {/* Selector de tarifa (tipo de cliente) — los precios cambian solos */}
            {tarifas.length > 1 && (
              <div className="mt-5 rounded-2xl border-2 border-azul/30 bg-white p-4 shadow-sm">
                <p className="font-display text-xl font-extrabold text-tinta">¿Quién eres? 👋</p>
                <p className="mb-3 text-xs text-choco-2">Elige tu perfil y verás tus precios y promociones (en pesos chilenos).</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {tarifas.map((t) => {
                    const activo = tarifa === t.codigo;
                    return (
                      <button key={t.codigo} onClick={() => setTarifa(t.codigo)}
                        className={`rounded-xl border-2 px-3 py-2 text-left transition active:scale-95 ${activo ? "border-azul bg-azul/10" : "border-crema-2 bg-white hover:border-crema-2"}`}>
                        <span className={`block text-sm font-extrabold ${activo ? "text-azul" : "text-tinta"}`}>{t.icono} {t.label}</span>
                        <span className="block text-[11px] text-choco-2">{t.cond}</span>
                      </button>
                    );
                  })}
                </div>
                {tarifa === "comerciante" && !codigoDistribuidor && tarifas.some((t) => t.codigo === "distribuidor") && (
                  <button type="button" onClick={() => setTarifa("distribuidor")} className="mt-3 text-left text-xs font-semibold text-azul hover:underline">
                    🚚 ¿Eres distribuidor? Tienes un precio especial con tu código.
                  </button>
                )}
                {codigoDistribuidor && (
                  <p className="mt-3 rounded-xl bg-green-50 px-3 py-2 text-xs font-bold text-green-700">✅ Precios de distribuidor activos{distribuidorNombre ? ` para ${distribuidorNombre}` : ""}.</p>
                )}
              </div>
            )}

            {/* Cómo pedir, paso a paso (plegable para no estorbar) */}
            <details className="group mt-5 overflow-hidden rounded-2xl border border-crema-2 bg-white shadow-sm">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-extrabold text-tinta">
                <span>🛒 ¿Cómo pedir? Ver los pasos</span>
                <span className="text-azul transition-transform group-open:rotate-180">⌄</span>
              </summary>
              <div className="border-t border-crema-2 p-4">
                <ComoPedir compacto />
              </div>
            </details>

            {/* Cómo se entrega y cómo se paga (lo que el cliente busca antes de pedir) */}
            <div className="mt-4 grid gap-2 rounded-2xl border border-crema-2 bg-white p-4 text-sm text-choco-2 shadow-sm sm:grid-cols-3">
              <p><b className="text-tinta">🏪 Retiro en local</b><br />{retiroTxt || "En nuestra sala de ventas"}.{horarioRetiro ? <> Retiro {horarioRetiro}.</> : null} Vendemos packs de fábrica y por mayor.</p>
              <p><b className="text-tinta">🚚 Reparto solo a negocios</b><br />Entre San Pedro y Lota: en el día de ruta desde 50 und (postres 16), y otro día desde 100 und. Chiguayante, Hualpén, Talcahuano y otras comunas: se juntan en un solo día agendado. Puedes pedir desde 50 und; salimos cuando juntamos unos 10 pedidos o más de 500 und en total.</p>
              <p><b className="text-tinta">💳 Pago</b><br />{mpActivo ? "En línea con Mercado Pago al enviar tu pedido." : "Transferencia o efectivo. Te confirmamos el pedido por WhatsApp. Tarjeta solo pagando en el local."}</p>
            </div>

            {/* Distribución: precios privados; se ven con el código que entrega Benechito */}
            {privada && (
              <div className="mt-4 rounded-2xl border-2 border-[#6b3f1d]/25 bg-[#6b3f1d]/5 p-4">
                <p className="font-display text-base font-extrabold text-[#6b3f1d]">🔒 Precios de distribuidor</p>
                <p className="mt-1 text-sm text-choco-2">Para cuidar a nuestros distribuidores, estos precios se ven con tu <b>código de distribuidor</b>. Escríbelo aquí:</p>
                <form action="/tienda" method="get" className="mt-3 flex gap-2">
                  <input type="hidden" name="t" value="distribuidor" />
                  <input name="cod" required autoCapitalize="characters" placeholder="DIST-XXXXXX" className="min-w-0 flex-1 rounded-xl border border-crema-2 bg-white px-4 py-2.5 text-sm font-bold uppercase outline-none focus:border-naranja" />
                  <button className="rounded-full bg-[#6b3f1d] px-5 py-2.5 text-sm font-extrabold text-white active:scale-95">Ver precios</button>
                </form>
                {codigoMalo && <p className="mt-2 text-xs font-bold text-red-600">Ese código no está activo. Revísalo o pídenos uno nuevo.</p>}
                <a href={whatsappLink("Hola, soy distribuidor y quiero mi código para ver los precios de distribución.\n\nNegocio: \nComuna: \nCuánto compro al mes: ")} target="_blank" rel="noopener noreferrer"
                  className="mt-3 inline-block rounded-full bg-[#25d366] px-5 py-2.5 text-sm font-extrabold text-white active:scale-95">💬 Pedir mi código por WhatsApp</a>
                <p className="mt-2 text-xs text-choco-2">Revisamos tu negocio y te enviamos tu código.{email ? <> También puedes escribir a {email}.</> : null}</p>
              </div>
            )}

            {/* Tú y Yo: los 12 sabores, con foto realista y sus ingredientes (se deslizan) */}
            <section id="sabores-tuyyo" className="fondo-azul-mov relative mt-6 overflow-hidden rounded-[1.75rem] p-5 text-white shadow-xl sm:p-7">
              <div className="aurora" aria-hidden><span className="a1" /><span className="a2" /></div>
              <div className="relative flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="script text-xl text-amber-200">Hecho a lo Benechito</span>
                  <h2 className="texto-brillo font-display text-3xl font-extrabold sm:text-4xl">Tú y Yo: 12 sabores</h2>
                  <p className="text-sm text-white/85">El helado de la zona del carbón, 125 ml. Desliza para verlos todos.</p>
                </div>
                <a href="#g-helados" className="btn-luz rounded-full bg-naranja px-5 py-2.5 text-sm font-extrabold text-white shadow-md active:scale-95">🛒 Pedir Tú y Yo</a>
              </div>
              <div className="relative -mx-5 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:-mx-7 sm:px-7">
                {SABORES_TYY.map((t, i) => { const off = offTyy.has(clave(t.slug)); return (
                  <figure key={t.slug} data-entra style={{ "--d": `${Math.min(i, 6) * 70}ms` } as Var}
                    className="vidrio relative w-[46%] shrink-0 snap-center rounded-3xl p-3 text-center sm:w-[30%] lg:w-[22%]">
                    {off && <span className="absolute left-1/2 top-2 z-10 -translate-x-1/2 rounded-full bg-white/95 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-slate-700 shadow">Agotado hoy</span>}
                    <div className={`relative mx-auto aspect-square w-full ${off ? "opacity-45 grayscale" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/sabores-tuyyo/ing/${t.a}.webp`} alt="" aria-hidden loading="lazy"
                        className="absolute bottom-[4%] left-[-2%] w-[40%] -rotate-12 drop-shadow-lg" />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/sabores-tuyyo/ing/${t.b}.webp`} alt="" aria-hidden loading="lazy"
                        className="absolute bottom-[2%] right-[-2%] w-[40%] rotate-12 drop-shadow-lg" />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/sabores-tuyyo/tu-y-yo-${t.slug}.webp`} alt={`Tú y Yo ${t.nombre} ${t.sub}`} width={374} height={420} loading="lazy"
                        className="flotar absolute left-1/2 top-[2%] w-[62%] -translate-x-1/2 drop-shadow-2xl"
                        style={{ animationDelay: `${-(i % 5) * 0.9}s`, animationDuration: `${4.6 + (i % 3) * 0.7}s` }} />
                    </div>
                    <figcaption className={`mt-1 leading-tight ${off ? "opacity-60" : ""}`}>
                      <b className={`font-display block text-lg font-extrabold ${off ? "line-through" : ""}`}>{t.nombre}</b>
                      <span className="text-xs font-semibold text-white/80">{t.sub}</span>
                    </figcaption>
                  </figure>
                ); })}
              </div>
            </section>

            {/* Paletas de leche: los 10 sabores (se deslizan) */}
            <section id="sabores-paletas" className="relative mt-6 overflow-hidden rounded-[1.75rem] p-5 text-white shadow-xl sm:p-7"
              style={{ background: "linear-gradient(180deg,#1f6fc9 0%,#3d93df 45%,#37c3d0 72%,#e7cf9c 100%)" }}>
              <div className="aurora" aria-hidden><span className="a1" /><span className="a2" /></div>
              <div className="relative flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="script text-xl text-amber-200">Leche hecha helado</span>
                  <h2 className="texto-brillo font-display text-3xl font-extrabold sm:text-4xl">Paletas de leche: 10 sabores</h2>
                  <p className="text-sm text-white/90">80 ml, cremosas. Desliza para verlas todas.</p>
                </div>
                <a href="#g-helados" className="btn-luz rounded-full bg-naranja px-5 py-2.5 text-sm font-extrabold text-white shadow-md active:scale-95">🛒 Pedir paletas</a>
              </div>
              <div className="relative -mx-5 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:-mx-7 sm:px-7">
                {SABORES_PALETA.map((t, i) => { const off = offPaleta.has(clave(t.slug)); return (
                  <figure key={t.slug} data-entra style={{ "--d": `${Math.min(i, 6) * 70}ms` } as Var}
                    className="vidrio relative w-[38%] shrink-0 snap-center rounded-3xl p-3 text-center sm:w-[24%] lg:w-[17%]">
                    {off && <span className="absolute left-1/2 top-2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/95 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-slate-700 shadow">Agotado hoy</span>}
                    <div className={`relative mx-auto aspect-[3/4] w-full ${off ? "opacity-45 grayscale" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/paletas-leche/${t.slug}.webp`} alt={`Paleta de leche ${t.nombre}`} width={165} height={460} loading="lazy"
                        className="flotar absolute left-[42%] top-[2%] h-[96%] w-auto -translate-x-1/2 drop-shadow-2xl"
                        style={{ animationDelay: `${-(i % 5) * 0.9}s`, animationDuration: `${4.6 + (i % 3) * 0.7}s` }} />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/sabores-tuyyo/ing/${t.ing}.webp`} alt="" aria-hidden loading="lazy"
                        className="absolute bottom-[18%] right-[-4%] w-[48%] rotate-6 drop-shadow-lg" />
                    </div>
                    <figcaption className={`mt-1 font-display text-lg font-extrabold leading-tight ${off ? "line-through opacity-60" : ""}`}>{t.nombre}</figcaption>
                  </figure>
                ); })}
              </div>
            </section>

            {/* Selección rápida (salta a la sección, no oculta) */}
            {gruposConProd.length > 1 && (
              <div className="sticky top-[57px] z-10 -mx-4 mt-5 flex gap-2 bg-papel/95 px-4 py-2 backdrop-blur">
                {gruposConProd.map((g) => (
                  <a key={g.codigo} href={`#g-${g.codigo}`}
                    className={`flex-1 rounded-2xl px-4 py-3 text-center text-sm font-extrabold text-white shadow transition active:scale-95 ${g.codigo === "dulces" ? "bg-choco" : "bg-azul"}`}>
                    {g.icono} {g.label}
                  </a>
                ))}
              </div>
            )}

            {/* Secciones apiladas: primero Helados, luego Dulces (tipo landing) */}
            {gruposConProd.map((g) => (
              <section key={g.codigo} id={`g-${g.codigo}`} className="mt-8 scroll-mt-32">
                <div className="mb-4 flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-3 text-white shadow-md"
                  style={{ background: g.codigo === "dulces" ? "linear-gradient(90deg,#6b3f1d,#8a4b1e)" : "linear-gradient(90deg,#1479c4,#0f5e9c)" }}>
                  <span className="text-2xl">{g.icono}</span>
                  <h2 className="font-display text-xl font-extrabold sm:text-2xl">{g.label}</h2>
                  <span className="ml-auto rounded-full bg-white/20 px-2.5 py-1 text-xs font-bold">{prodDeGrupo(g.codigo).length} productos</span>
                </div>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {prodDeGrupo(g.codigo).map((p) => renderCard(p))}
                </div>
              </section>
            ))}

            {/* Catálogo por mayor: las páginas con precios por cantidad (se deslizan hacia el lado) */}
            <section id="catalogo" className="mt-10 scroll-mt-24">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <span className="script text-xl text-naranja">Mientras más llevas, más barato</span>
                  <h2 className="font-display text-2xl font-extrabold text-tinta sm:text-3xl">Catálogo por mayor 📒</h2>
                  <p className="text-sm text-choco-2">Así te sale cada producto según la cantidad. Desliza para ver todos.</p>
                </div>
                <a href="/catalogo/benechito-mayorista.pdf" target="_blank" rel="noopener noreferrer"
                  className="btn-luz rounded-full bg-azul px-5 py-2.5 text-sm font-extrabold text-white shadow-md active:scale-95">📄 Descargar catálogo</a>
              </div>
              <div className="-mx-4 mt-4 flex items-start snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 [scrollbar-width:none]">
                {CATALOGO.map((c) => (
                  <a key={c.src} href={c.src} target="_blank" rel="noopener noreferrer"
                    className="w-[78%] shrink-0 snap-center overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-crema-2 transition hover:-translate-y-1 sm:w-[42%]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.src} alt={c.alt} width={900} height={c.h ?? 1125} loading="lazy" className="h-auto w-full" />
                  </a>
                ))}
              </div>
            </section>

            {/* Publicidad: reparto / Punto Benechito (con góndola de dulces) */}
            <section className="relative mt-10 overflow-hidden rounded-3xl bg-gradient-to-br from-[#1e6b3a] to-[#0f4d28] p-6 text-white shadow-xl sm:p-8">
              <div className="bg-sellos pointer-events-none absolute inset-0 opacity-[0.08]" />
              <div className="relative grid items-center gap-5 sm:grid-cols-2">
                <div className="text-center sm:text-left">
                  <span className="sello bg-white/15 script text-base text-white">¿Tienes un negocio? 🏪</span>
                  <h3 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">Lleva un <span className="text-dorado-2">Punto Benechito</span> o únete al reparto</h3>
                  <p className="mx-auto mt-2 max-w-md text-sm text-white/90 sm:mx-0">Vende nuestros helados y dulces en tu local, o inscríbete para recibir reparto. Te entregamos la <b>góndola</b> y la primera reposición. Tú solo te preocupas de vender. 🍫</p>
                  <a href={waPunto} target="_blank" rel="noopener noreferrer"
                    className="mt-4 inline-block rounded-full bg-white px-6 py-3.5 text-base font-extrabold text-[#1e6b3a] shadow-lg transition active:scale-95 hover:bg-crema">
                    📲 Quiero inscribirme
                  </a>
                  <a href="/portal" className="mt-3 block text-sm font-bold text-white/90 underline underline-offset-4 hover:text-white">
                    🤝 O regístrate como socio en el Portal de Negocios
                  </a>
                  <a href="/red" className="mt-1 block text-sm font-bold text-white/90 underline underline-offset-4 hover:text-white">
                    🗺️ Encuentra un negocio Benechito cerca de ti
                  </a>
                </div>
                <div className="flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/laminas/gondola-negocio.png" alt="Góndola Benechito con dulces artesanales" className="max-h-72 w-auto rounded-2xl shadow-2xl ring-2 ring-white/40" />
                </div>
              </div>
            </section>

            {/* Footer: redes y consultas comerciales */}
            <footer className="mt-8 rounded-3xl bg-tinta p-6 text-center text-white shadow-lg">
              {logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logoUrl} alt={negocio} className="mx-auto h-14 w-auto brightness-0 invert" />
              )}
              <p className="script mt-1 text-lg text-white/90">Hecho a lo Benechito ♥</p>
              <p className="mt-3 text-xs font-bold uppercase tracking-wider text-white/60">Consultas comerciales</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <a href={waComercial} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#25d366] px-4 py-2.5 text-sm font-bold text-white active:scale-95">💬 WhatsApp</a>
                <a href="https://www.facebook.com/Benechito.helados/" target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#1877f2] px-4 py-2.5 text-sm font-bold text-white active:scale-95">📘 Facebook</a>
                <a href="https://instagram.com/benechito.oficial" target="_blank" rel="noopener noreferrer" className="rounded-full bg-gradient-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af] px-4 py-2.5 text-sm font-bold text-white active:scale-95">📷 Instagram</a>
              </div>
              <p className="mt-4 text-[11px] text-white/50">@benechito.oficial · Productos Artesanales Helados</p>
            </footer>
          </>
        )}
      </main>

      {nUnid > 0 && !abierto && (
        <button onClick={() => setAbierto(true)} className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-4xl items-center justify-between bg-gradient-to-r from-azul to-azul-2 px-5 py-4 text-white shadow-2xl active:brightness-95">
          <span className="font-bold">🛒 {nUnid} producto{nUnid > 1 ? "s" : ""}</span>
          <span className="font-extrabold">{fmtCLP(total)} · Ver pedido →</span>
        </button>
      )}

      {abierto && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/50 backdrop-blur-sm" onClick={() => setAbierto(false)}>
          <div className="mx-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-crema-2" />
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-extrabold text-tinta">Tu pedido</h2>
              <button onClick={() => setAbierto(false)} className="text-sm font-semibold text-choco-2">cerrar</button>
            </div>

            <ul className="divide-y divide-crema-2">
              {items.map((i) => (
                <li key={i.k} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-tinta">{i.p.nombre}{i.sabor ? <span className="text-naranja"> · {i.sabor}</span> : ""}</span>
                    <span className="text-xs text-choco-2">{fmtCLP(i.precio)} c/u</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <button onClick={() => setQty(i.k, i.id, i.cant - pasoOf(i.id))} className="h-7 w-7 rounded-lg bg-crema-2 text-lg font-bold text-choco-2 active:scale-90">−</button>
                    <span className="w-6 text-center font-bold text-tinta">{i.cant}</span>
                    <button onClick={() => setQty(i.k, i.id, i.cant + pasoOf(i.id))} className="h-7 w-7 rounded-lg bg-azul/15 text-lg font-bold text-azul active:scale-90">+</button>
                    <span className="w-16 text-right font-bold text-tinta">{fmtCLP(i.sub)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between border-t-2 border-crema-2 pt-2 text-lg font-extrabold text-tinta">
              <span>Total</span><span>{fmtCLP(total)}</span>
            </div>

            <form action={crearPedidoTienda} className="mt-4 space-y-2.5">
              <input type="hidden" name="carro" value={carroJSON} />
              <input type="hidden" name="tarifa" value={tarifa} />
              {codigoDistribuidor && <input type="hidden" name="codigo" value={codigoDistribuidor} />}
              <input name="nombre" required defaultValue={clientePrefill?.nombre ?? ""} placeholder={tipoCliente === "negocio" ? "Nombre del negocio" : "Tu nombre"} className="w-full rounded-xl border border-crema-2 bg-crema/40 px-4 py-3 text-sm outline-none focus:border-naranja" />
              <input name="telefono" required inputMode="tel" defaultValue={clientePrefill?.telefono ?? ""} placeholder="Tu WhatsApp / teléfono" className="w-full rounded-xl border border-crema-2 bg-crema/40 px-4 py-3 text-sm outline-none focus:border-naranja" />
              {/* ¿Para quién es? El reparto es solo para negocios; particulares solo retiran. */}
              <p className="pt-1 text-xs font-bold text-tinta">¿El pedido es para…? *</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setTipoCliente("negocio")} className={`rounded-xl py-3 text-sm font-bold transition ${tipoCliente === "negocio" ? "bg-azul text-white shadow" : "bg-crema text-choco-2 ring-1 ring-crema-2"}`}>🏪 Mi negocio</button>
                <button type="button" onClick={() => { setTipoCliente("particular"); setEntrega("retiro"); }} className={`rounded-xl py-3 text-sm font-bold transition ${tipoCliente === "particular" ? "bg-azul text-white shadow" : "bg-crema text-choco-2 ring-1 ring-crema-2"}`}>🏠 Particular</button>
              </div>
              <input type="hidden" name="tipoCliente" value={tipoCliente} />
              {tipoCliente === "negocio" && (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setEntrega("retiro")} className={`rounded-xl py-3 text-sm font-bold transition ${entregaFinal === "retiro" ? "bg-azul text-white shadow" : "bg-crema text-choco-2 ring-1 ring-crema-2"}`}>🏪 Retiro en local</button>
                  <button type="button" disabled={!puedeReparto} onClick={() => setEntrega("despacho")} className={`rounded-xl py-3 text-sm font-bold transition disabled:opacity-40 ${entregaFinal === "despacho" ? "bg-azul text-white shadow" : "bg-crema text-choco-2 ring-1 ring-crema-2"}`}>🚚 Reparto a negocio</button>
                </div>
              )}
              {tipoCliente === "negocio" && (
                <div>
                  <p className="mb-1 text-xs font-bold text-choco-2">¿Boleta o factura para este pedido?</p>
                  <div className="grid grid-cols-2 gap-2">
                    {[["boleta", "🧾 Boleta"], ["factura", "📄 Factura"]].map(([v, l]) => (
                      <label key={v} className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-crema py-3 text-sm font-bold text-choco-2 ring-1 ring-crema-2 has-[:checked]:bg-azul has-[:checked]:text-white">
                        <input type="radio" name="documento" value={v} defaultChecked={v === (clientePrefill?.documento === "factura" ? "factura" : "boleta")} className="sr-only" />{l}
                      </label>
                    ))}
                  </div>
                  <p className="mt-1 text-[10px] text-choco-2">{clientePrefill?.rut ? `La factura sale con los datos de tu portal (RUT ${clientePrefill.rut}).` : "Para factura, deja tus datos en tu portal de socio o te los pedimos al confirmar."}</p>
                </div>
              )}
              {llevaPromo && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                  🎁 Las promociones y box son con retiro en local.
                </p>
              )}
              {tipoCliente === "negocio" && !puedeReparto && !llevaPromo && (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                  🚚 El reparto es desde el pack de fábrica. Te falta: {faltaParaReparto.map((x) => `${x.p.nombre} (mín. ${x.p.minReparto})`).join(", ")}. Con menos, es con retiro en local.
                </p>
              )}
              <input type="hidden" name="entrega" value={entregaFinal} />
              {tipoCliente !== "" && entregaFinal === "retiro" && (
                <p className="rounded-xl bg-green-50 px-3 py-2 text-xs font-semibold text-green-700">✅ Retiro en local{retiroTxt ? ` (${retiroTxt}${horarioRetiro ? `, ${horarioRetiro}` : ""})` : ""}, sin costo de despacho. Elige el día de retiro abajo. 🏪</p>
              )}
              {entregaFinal === "despacho" && (
                <>
                  <div className="rounded-xl bg-azul/10 px-3 py-2.5 text-xs font-semibold text-azul">
                    🚚 <b>Reparto para negocios</b> entre San Pedro y Lota, en el día de ruta de tu sector (Lota lunes y jueves · San Pedro martes y sábado · Coronel miércoles y viernes) desde 50 und, u otro día desde 100 und. Otras comunas, agendado. 📍 <b>Compartir la ubicación del negocio es obligatorio.</b>
                  </div>
                  <select name="comuna" value={comuna} onChange={(e) => setComuna(e.target.value)} required
                    className="w-full rounded-xl border border-crema-2 bg-crema/40 px-4 py-3 text-sm outline-none focus:border-naranja">
                    <option value="">¿En qué comuna está tu negocio? *</option>
                    <option value="Coronel">Coronel</option>
                    <option value="Lota">Lota</option>
                    <option value="San Pedro">San Pedro</option>
                    <option value="Chiguayante">Chiguayante (agendado)</option>
                    <option value="Hualpén">Hualpén (agendado)</option>
                    <option value="Talcahuano">Talcahuano (agendado)</option>
                    <option value="Otra">Otra comuna (agendado)</option>
                  </select>
                  {comuna !== "" && !["Coronel", "Lota", "San Pedro"].includes(comuna) && (
                    <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">📅 Fuera de la ruta San Pedro · Coronel · Lota vamos agendado, juntando Chiguayante, Hualpén y Talcahuano en un solo día. Puedes pedir desde 50 unidades; salimos cuando juntamos unos 10 pedidos o más de 500 unidades en total. Te confirmamos el día por WhatsApp.</p>
                  )}
                  <input name="direccion" placeholder="Dirección del negocio" className="w-full rounded-xl border border-crema-2 bg-crema/40 px-4 py-3 text-sm outline-none focus:border-naranja" />
                  <UbicacionCliente onUbic={setUbicOk} />
                  {!ubicOk && <p className="text-[11px] font-semibold text-naranja">La ubicación es obligatoria para el reparto 📍</p>}
                </>
              )}
              {/* Agendar cuándo lo quiere */}
              <div className="rounded-xl bg-crema/40 p-3 ring-1 ring-crema-2">
                <p className="text-xs font-bold text-tinta">📅 ¿Cuándo lo {entregaFinal === "despacho" ? "recibes" : "retiras"}?</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input type="date" name="fecha" min={new Date().toLocaleDateString("en-CA")} className="w-full rounded-lg border border-crema-2 bg-white px-3 py-2.5 text-sm outline-none focus:border-naranja" />
                  <input type="time" name="hora" className="w-full rounded-lg border border-crema-2 bg-white px-3 py-2.5 text-sm outline-none focus:border-naranja" />
                </div>
                <p className="mt-1 text-[10px] text-choco-2">Opcional. Si lo dejas en blanco, coordinamos contigo.</p>
              </div>
              <textarea name="notas" rows={2} placeholder="Notas del pedido (opcional)" className="w-full rounded-xl border border-crema-2 bg-crema/40 px-4 py-3 text-sm outline-none focus:border-naranja" />
              <button disabled={!despachoListo} className="w-full rounded-2xl bg-gradient-to-r from-naranja to-naranja-2 py-4 text-base font-extrabold text-white shadow-lg active:scale-95 disabled:opacity-50">
                Enviar pedido · {fmtCLP(total)}
              </button>
              <p className="text-center text-[11px] text-choco-2">Tu pedido llega a {negocio} y te contactan para confirmar el pago y la entrega.</p>
            </form>
          </div>
        </div>
      )}

      {/* Ficha del producto: foto grande + características + sabores */}
      {detalleProd && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={() => setDetalleProd(null)}>
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="relative aspect-square w-full bg-white">
              {(detalleProd.fotos && detalleProd.fotos.length) || detalleProd.fotoUrl ? (
                <CarruselFotos urls={detalleProd.fotos && detalleProd.fotos.length ? detalleProd.fotos : detalleProd.fotoUrl ? [detalleProd.fotoUrl] : []} alt={detalleProd.nombre} intervalo={3500} className="h-full w-full" />
              ) : (
                <div className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br ${GRAD[detalleProd.seccion] ?? GRAD.propio}`}>
                  <span className="text-8xl drop-shadow">{emojiProd(detalleProd.nombre)}</span>
                  <span className="font-display text-xl font-bold text-white/95">{detalleProd.nombre}</span>
                </div>
              )}
              <button onClick={() => setDetalleProd(null)} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-tinta/70 text-lg font-bold text-white">✕</button>
            </div>
            <div className="p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-2xl font-extrabold text-tinta">{detalleProd.nombre}</h3>
                <span className="shrink-0 rounded-full bg-azul px-3 py-1 text-sm font-extrabold text-white">{privada ? "🔒 con código" : `${fmtCLP(precioPack(detalleProd))}${etiquetaPack(detalleProd)}`}</span>
              </div>
              {detalleProd.formato && <p className="mt-0.5 text-sm font-semibold text-naranja">{detalleProd.formato}</p>}
              <p className="mt-2 text-sm text-choco-2">{detalleProd.descripcion || "Producto artesanal Benechito, hecho con ingredientes reales. 🍫"}</p>
              {detalleProd.min > 1 && <p className="mt-2 text-xs font-bold text-choco-2">{packDe(detalleProd) > 1 ? `Se vende por pack de ${packDe(detalleProd)} und (${fmtCLP(precioDe(detalleProd))} c/u).` : `Pedido mínimo: ${detalleProd.min}`}{detalleProd.max > 0 ? ` · máximo ${detalleProd.max}` : ""}</p>}
              {tramosDe(detalleProd).length > 1 && (
                <div className="mt-3 overflow-hidden rounded-xl border border-crema-2">
                  <p className="bg-crema/60 px-3 py-1.5 text-xs font-bold text-tinta">💰 Valor por unidad según la cantidad</p>
                  <div className="grid grid-cols-3 gap-px bg-crema-2 text-center text-xs sm:grid-cols-4">
                    {tramosDe(detalleProd).map((t) => (
                      <div key={t.desde} className="bg-white px-2 py-1.5">
                        <span className="block font-semibold text-choco-2">{t.desde === 1 ? "1 und" : `${t.desde === Math.max(1, detalleProd.min) ? "" : "desde "}${t.desde} und`}</span>
                        <span className="block font-extrabold text-azul">{fmtCLP(t.precio)} c/u</span>
                      </div>
                    ))}
                  </div>
                  <p className="bg-green-50 px-3 py-1.5 text-[11px] font-semibold text-green-700">Mientras más llevas, más barato. El carrito lo calcula solo. 🛒</p>
                </div>
              )}
              {detalleProd.sabores.length > 0 && !esPromoConSabores(detalleProd) && (() => {
                const elegido = saborDe(detalleProd);
                const info = detalleProd.sabores.find((s) => s.nombre === elegido && (s.desc || s.foto));
                return (
                  <div className="mt-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-choco-2">Elige tu sabor ({detalleProd.sabores.filter((s) => !s.agotado).length} hoy)</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {detalleProd.sabores.map((sb) => (
                        <button key={sb.nombre} type="button" disabled={sb.agotado}
                          onClick={() => setSel((s) => ({ ...s, [detalleProd.id]: sb.nombre }))}
                          title={sb.agotado ? "Agotado por hoy" : undefined}
                          className={`rounded-full px-3 py-1 text-xs font-semibold transition ${sb.agotado ? "cursor-not-allowed bg-slate-100 text-slate-400 line-through" : elegido === sb.nombre ? "bg-azul text-white shadow" : "bg-crema text-choco-2 ring-1 ring-crema-2 active:scale-95"}`}>
                          {sb.nombre}
                        </button>
                      ))}
                    </div>
                    {info && <button type="button" onClick={() => setDetalleSabor(info)} className="mt-1.5 text-xs font-bold text-azul">ⓘ ¿Cómo es {info.nombre}?</button>}
                    {(detalleProd.recargo ?? 0) > 0 && <p className="mt-1 text-[11px] font-semibold text-choco-2">🎲 Al azar: precio normal · Eligiendo sabor: +{fmtCLP(detalleProd.recargo ?? 0)} c/u</p>}
                  </div>
                );
              })()}
              {esPromoConSabores(detalleProd) && (
                <div className="mt-3 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-choco-2">Elige los sabores, o déjalos al azar</p>
                  {(detalleProd.componentes ?? []).map((c, i) => {
                    const marcados = elec[detalleProd.id]?.[i] ?? [];
                    return (
                      <div key={c.nombre} className="rounded-xl bg-crema/40 p-2.5 ring-1 ring-crema-2">
                        <p className="text-xs font-bold text-tinta">{c.nombre} · {c.und} und <span className="font-normal text-choco-2">(hasta {c.max} {c.max === 1 ? "sabor" : "sabores"})</span></p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => azarPromo(detalleProd, i)}
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${marcados.length === 0 ? "bg-purple-600 text-white shadow" : "bg-white text-choco-2 ring-1 ring-crema-2"}`}>🎲 Al azar</button>
                          {c.sabores.map((sb) => {
                            const on = marcados.includes(sb.nombre);
                            const lleno = !on && marcados.length >= c.max;
                            return (
                              <button key={sb.nombre} type="button" disabled={sb.agotado || lleno}
                                onClick={() => toggleSaborPromo(detalleProd, i, sb.nombre)}
                                title={sb.agotado ? "Agotado por hoy" : undefined}
                                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${sb.agotado ? "cursor-not-allowed bg-slate-100 text-slate-400 line-through" : on ? "bg-azul text-white shadow" : lleno ? "bg-white text-choco-2/50 ring-1 ring-crema-2" : "bg-white text-choco-2 ring-1 ring-crema-2 active:scale-95"}`}>
                                {sb.nombre}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  {(detalleProd.recargo ?? 0) > 0 && <p className="text-[11px] font-semibold text-choco-2">🎲 Al azar: precio normal · Eligiendo sabores: +{fmtCLP(detalleProd.recargo ?? 0)} por box</p>}
                </div>
              )}
              {privada ? (
                <a href={mailtoDistrib} className="mt-4 block w-full rounded-xl bg-[#6b3f1d] py-3 text-center text-sm font-extrabold text-white active:scale-95">
                  📧 Pedir precios de distribución por correo
                </a>
              ) : detalleProd.pronto ? (
                <button type="button" disabled className="mt-4 w-full cursor-not-allowed rounded-xl bg-crema-2 py-3 text-sm font-extrabold text-choco-2">
                  ⏳ Pronto: todavía no se puede pedir
                </button>
              ) : (
                <button
                  disabled={detalleProd.sabores.length > 0 && !esPromoConSabores(detalleProd) && !saborDe(detalleProd)}
                  onClick={() => { agregar(detalleProd.id, esPromoConSabores(detalleProd) ? saborPromo(detalleProd) : saborDe(detalleProd)); setDetalleProd(null); }}
                  className="mt-4 w-full rounded-xl bg-azul py-3 text-sm font-extrabold text-white active:scale-95 hover:bg-azul-2 disabled:cursor-not-allowed disabled:opacity-50">
                  Agregar al pedido{detalleProd.min > 1 ? ` (${detalleProd.min} und)` : ""} · {fmtCLP((precioDe(detalleProd) + (conEleccion(esPromoConSabores(detalleProd) ? saborPromo(detalleProd) : saborDe(detalleProd)) ? detalleProd.recargo ?? 0 : 0)) * Math.max(1, detalleProd.min))}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Detalle del sabor: cómo es y de qué está hecho */}
      {detalleSabor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setDetalleSabor(null)}>
          <div className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {detalleSabor.foto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={detalleSabor.foto} alt={detalleSabor.nombre} className="aspect-square w-full object-cover" />
            ) : (
              <div className="flex aspect-[2/1] w-full items-center justify-center bg-gradient-to-br from-choco to-[#5a2d12] text-5xl">🍫</div>
            )}
            <div className="p-5">
              <span className="sello bg-azul/10 text-azul script text-sm">Sabor Benechito ♥</span>
              <h3 className="mt-1 font-display text-2xl font-extrabold text-tinta">{detalleSabor.nombre}</h3>
              <p className="mt-2 text-sm text-choco-2">{detalleSabor.desc || "Pronto agregamos la descripción de este sabor. 🍧"}</p>
              <button onClick={() => setDetalleSabor(null)} className="mt-4 w-full rounded-xl bg-azul py-3 text-sm font-extrabold text-white active:scale-95">Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
