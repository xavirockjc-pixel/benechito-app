import type { Metadata } from "next";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { prisma } from "@/lib/prisma";
import { site, whatsappLink } from "@/lib/config";
import { fmtCLP } from "@/lib/dominio/pedidos";
import { stockBodegaPorProducto, estadoDisponible, ETIQUETA_DISP } from "@/lib/disponibilidad";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Benechito por mayor · Precios para negocios y mayoristas",
  description: "Helados artesanales Benechito por mayor: Tú y Yo, paletas, postres y bachas de 5 litros. Mientras más llevas, más barato.",
};

/**
 * Página pública para comerciantes y particulares que compran por mayor.
 * Los precios se leen de la MISMA lista que usa la tienda con la tarifa
 * "Mayorista / comerciante" (canal negocio), así nunca quedan desfasados.
 * La disponibilidad sale del stock que registra Bodega.
 */
const PRODUCTOS = [
  {
    clave: ["HEL-tu-y-yo"], nombre: "Tú y Yo", detalle: "Helado para compartir · 125 ml · bolsa de 50", foto: "/productos/tu-y-yo.jpg", unidad: "bolsa de 50", pack: 50,
    sabores: "Tradicional (vainilla chocolate) o surtido: menta chocolate, plátano chocolate, frutilla vainilla, pistacho maní, coco manjar, mora crema, chirimoya naranja, naranja chocolate, pasas al ron y vino, algodón chicle y Valentín.",
  },
  {
    clave: ["HEL-paleta-de-leche"], nombre: "Paleta de leche", detalle: "Cremosa · 80 ml · bolsa de 50", foto: "/productos/paletas-leche.jpg", unidad: "bolsa de 50", pack: 50,
    sabores: "Chocolate, frutilla, manjar, menta, mora, naranja, plátano, vainilla, algodón y pistacho (a veces chicle). La bolsa surtida trae 5 sabores.",
  },
  {
    clave: ["HEL-paleta-de-agua"], nombre: "Paleta de agua", detalle: "Frutal · 80 ml · bolsa de 50", foto: "/productos/paletas-agua.jpg", unidad: "bolsa de 50", pack: 50,
    sabores: "Piña, frutilla, limón, manzana y naranja.",
  },
  {
    clave: ["HEL-postre-500-ml"], nombre: "Postre helado 500 ml", detalle: "Desde 10 und · pack de fábrica de 16", foto: "/productos/postres.jpg", unidad: "unidad", pack: 1,
    sabores: "Vainilla oreo, chocolate kiss, chocolate brownie, manjar chocolate, manjar nueces, arroz con leche, cheesecake de frambuesa, frutos rojos y frutos negros del bosque, crema mora, pistacho maní, yogur y frutos secos, banana split, menta chocolate, lúcuma manjar, piña colada, coco chips, turrón de maní, bombón blanco, capuchino o café mocha y Valentín. Según disponibilidad.",
  },
  {
    clave: ["prod_ruta_balde5"], nombre: "Bacha 5 litros", detalle: "Bacha de helado artesanal · 5 L", foto: "/productos/bacha-5l.jpg", unidad: "bacha", pack: 1,
    sabores: "Los mismos sabores de crema de los postres, según disponibilidad.",
  },
];

export default async function MayoristasPage() {
  const lista = await prisma.listaPrecio.findFirst({ where: { canal: "negocio", activo: true, zona: null }, orderBy: { createdAt: "asc" } });
  const claves = PRODUCTOS.flatMap((p) => p.clave);
  const prods = await prisma.producto.findMany({
    where: { OR: [{ sku: { in: claves } }, { id: { in: claves } }], activo: true },
    select: { id: true, sku: true, minTienda: true },
  });
  const precios = lista
    ? await prisma.precioProducto.findMany({ where: { listaId: lista.id, productoId: { in: prods.map((p) => p.id) } }, orderBy: { cantidadMinima: "asc" } })
    : [];
  const stock = await stockBodegaPorProducto(prods.map((p) => p.id));

  const filas = PRODUCTOS.map((info) => {
    const prod = prods.find((p) => info.clave.includes(p.sku ?? "") || info.clave.includes(p.id));
    const tramos = prod ? precios.filter((x) => x.productoId === prod.id).map((x) => ({ desde: x.cantidadMinima, precio: Number(x.precio) })) : [];
    const disp = prod ? estadoDisponible(stock.get(prod.id), prod.minTienda ?? 1) : null;
    return { ...info, tramos, disp };
  }).filter((f) => f.tramos.length > 0);

  const waMayor = whatsappLink("¡Hola Benechito! Quiero hacer un pedido por mayor 🙌\nNegocio: \nComuna: \nProductos y cantidades: ");

  return (
    <>
      <Header />
      <main className="flex-1 bg-crema">
        <section className="mx-auto max-w-4xl px-4 py-12 text-center">
          <span className="script text-2xl text-naranja">Para negocios y mayoristas</span>
          <h1 className="mt-1 text-3xl font-extrabold text-tinta sm:text-4xl">Benechito por mayor 🍦</h1>
          <p className="mx-auto mt-3 max-w-xl text-tinta/75">
            Para almacenes, kioscos, colegios, eventos y particulares que compran en cantidad. <strong className="text-azul">Mientras más llevas, más barato.</strong>
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a href="/tienda?t=comerciante" className="rounded-full bg-azul px-6 py-3 text-base font-bold text-white shadow-lg">🛒 Pedir con precio mayorista</a>
            <a href={waMayor} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#25d366] px-6 py-3 text-base font-bold text-white shadow-lg">💬 Pedir por WhatsApp</a>
            <a href="/catalogo/benechito-mayorista.pdf" target="_blank" rel="noopener noreferrer" className="rounded-full bg-white px-6 py-3 text-base font-bold text-tinta shadow ring-1 ring-crema-2">📄 Descargar catálogo</a>
          </div>
        </section>

        <section className="mx-auto grid max-w-4xl gap-4 px-4 pb-12 sm:grid-cols-2">
          {filas.map((f) => (
            <article key={f.nombre} className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-crema-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.foto} alt={f.nombre} className="h-40 w-full object-cover" />
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-display text-xl font-bold text-tinta">{f.nombre}</h2>
                  {f.disp && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${ETIQUETA_DISP[f.disp].clase}`}>{ETIQUETA_DISP[f.disp].txt}</span>}
                </div>
                <p className="text-xs text-choco-2">{f.detalle}</p>
                <table className="mt-3 w-full text-sm">
                  <thead><tr className="text-left text-[11px] uppercase text-tinta/50"><th className="pb-1">Desde</th><th className="pb-1">Precio c/u</th>{f.pack > 1 && <th className="pb-1 text-right">{f.unidad}</th>}</tr></thead>
                  <tbody>
                    {f.tramos.map((t) => (
                      <tr key={t.desde} className="border-t border-crema-2">
                        <td className="py-1 font-semibold">{t.desde.toLocaleString("es-CL")} und</td>
                        <td className="py-1 font-extrabold text-azul">{fmtCLP(t.precio)}</td>
                        {f.pack > 1 && <td className="py-1 text-right text-tinta/70">{fmtCLP(t.precio * f.pack)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-xs text-tinta/70"><b>Sabores:</b> {f.sabores}</p>
              </div>
            </article>
          ))}
        </section>

        <section className="mx-auto max-w-3xl px-4 pb-16">
          <div className="rounded-2xl bg-white p-5 text-sm text-tinta/80 shadow-sm ring-1 ring-crema-2">
            <h2 className="mb-2 font-display text-lg font-bold text-tinta">Cómo pedir</h2>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Elige productos y cantidades en la tienda con el perfil <b>Mayorista / negocio</b>, o escríbenos por WhatsApp.</li>
              <li>Te confirmamos el pedido por WhatsApp. Pagas con transferencia o efectivo (tarjeta solo en el local).</li>
              <li>Retiro en {site.salaVentas.replace(/^Sala de ventas:\s*/i, "")}, Coronel ({site.horarioRetiro}).</li>
              <li>Reparto solo a negocios: entre San Pedro y Lota, en el día de ruta desde 50 unidades, y otro día desde 100 unidades. Chiguayante, Hualpén, Talcahuano y otras comunas se juntan en un solo día agendado: puedes pedir desde 50 unidades y salimos cuando juntamos unos 10 pedidos o más de 500 unidades en total.</li>
            </ol>
            <p className="mt-3 text-xs text-tinta/50">Precios por unidad en pesos chilenos. La disponibilidad se actualiza desde nuestra bodega.</p>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
