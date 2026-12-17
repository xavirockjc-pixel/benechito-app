import Header from "@/components/Header";
import Hero from "@/components/Hero";
import Coleccion from "@/components/Coleccion";
import CtaFinal from "@/components/CtaFinal";
import Footer from "@/components/Footer";
import Movimiento from "@/components/portada/Movimiento";
import {
  CintaSabores,
  ComoCompras,
  Numeros,
  PromosPortada,
  RepartoPortada,
  Visitanos,
  type PromoPortada,
} from "@/components/portada/Portada";
import {
  ConoceBenechito,
  Helados,
  ListaPrecios,
  ComoPedirSeccion,
  PuntosBenechito,
  Innovacion,
  FranjaWhatsapp,
} from "@/components/Secciones";
import { prisma } from "@/lib/prisma";
import { site } from "@/lib/config";

// Las promos y box se leen de la tienda (si están en "Pronto" se marcan así).
export const dynamic = "force-dynamic";

// Imagen de cada promo/box en /public/promos-web (mismo nombre que en la tienda).
const IMAGENES_PROMO = new Set([
  "promo-postres-coronel", "promo-1", "promo-2", "promo-3", "promo-4", "promo-6", "promo-7",
  "box-clasica", "box-postre-y-paleta", "box-fiesta",
]);
const slug = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function promosDeLaTienda(): Promise<PromoPortada[]> {
  try {
    const filas = await prisma.producto.findMany({
      where: { seccion: "promo", activo: true, publicarTienda: true },
      select: { nombre: true, tiendaPronto: true },
      orderBy: { nombre: "asc" },
    });
    const lista = filas
      .map((f) => ({ nombre: f.nombre, img: `/promos-web/${slug(f.nombre)}.webp`, pronto: f.tiendaPronto, s: slug(f.nombre) }))
      .filter((f) => IMAGENES_PROMO.has(f.s))
      .map(({ nombre, img, pronto }) => ({ nombre, img, pronto }));
    // Primero las que se pueden pedir hoy; las "Pronto" al final.
    return lista.sort((a, b) => Number(a.pronto) - Number(b.pronto));
  } catch {
    return [];
  }
}

// Clientes de ruta: negocios no inactivos marcados como "ruta" o que han comprado en la ruta.
async function clientesDeRuta(): Promise<number> {
  try {
    const n = await prisma.negocio.count({
      where: {
        nombreNegocio: { not: "Consumidor Final" },
        estado: { not: "inactivo" },
        OR: [{ tipoCliente: "ruta" }, { ventas: { some: { canal: "ruta" } } }],
      },
    });
    return n || site.clientesRutaRespaldo;
  } catch {
    return site.clientesRutaRespaldo;
  }
}

export default async function Home() {
  const [promos, clientesRuta] = await Promise.all([promosDeLaTienda(), clientesDeRuta()]);
  return (
    <>
      <Header />
      <main className="flex-1">
        {/* Portada animada con productos en 3D */}
        <Hero />
        {/* Cinta de sabores */}
        <CintaSabores />
        {/* ¿Cómo quieres comprar? (perfiles de la tienda) */}
        <ComoCompras />
        {/* Promos a 10.000 pesos y box (carrusel 3D) */}
        <PromosPortada promos={promos} />
        {/* Conoce Benechito */}
        <ConoceBenechito />
        {/* Nuestros helados */}
        <Helados />
        {/* Números */}
        <Numeros clientesRuta={clientesRuta} />
        {/* Lista de precios */}
        <ListaPrecios />
        {/* Reparto a negocios */}
        <RepartoPortada />
        {/* Cómo pedir por el carrito (paso a paso) */}
        <ComoPedirSeccion />
        {/* Dulces Benechito (trufas, cuchuflís, cocadas) */}
        <Coleccion />
        {/* Puntos Benechito (propuesta para comercios) */}
        <PuntosBenechito />
        {/* Franja WhatsApp */}
        <FranjaWhatsapp />
        {/* Siempre algo nuevo */}
        <Innovacion />
        {/* Horario y ubicación */}
        <Visitanos />
        {/* Contacto / WhatsApp / formulario */}
        <CtaFinal />
      </main>
      <Footer />
      <Movimiento />
    </>
  );
}
