import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { etiquetaSector } from "@/lib/dominio/sectores";
import ListaRed from "./ListaRed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Red de negocios Benechito · Encuentra helados cerca de ti",
  description: "Negocios socios donde encuentras helados Benechito: Tú y Yo, paletas y postres. Busca el más cercano o hazte socio.",
  openGraph: {
    title: "Red de negocios Benechito",
    description: "Encuentra helados Benechito en el negocio más cercano. ¿Tienes un negocio? Hazte socio.",
    type: "website",
    images: ["/laminas/gondola-negocio.png"],
  },
};

// Estados en que un socio NO se muestra aunque haya aceptado (aún sin revisar o dado de baja).
const OCULTOS = ["nuevo", "inactivo"];

export default async function RedNegocios() {
  const socios = await prisma.negocio.findMany({
    where: { mostrarEnRed: true, estado: { notIn: OCULTOS } },
    select: { id: true, nombreNegocio: true, comuna: true, sector: true, direccion: true, latitud: true, longitud: true },
    orderBy: { nombreNegocio: "asc" },
  });
  const lista = socios.map((s) => ({
    id: s.id,
    nombre: s.nombreNegocio,
    comuna: etiquetaSector(s.comuna || s.sector) || s.comuna || "—",
    direccion: s.direccion,
    lat: s.latitud,
    lng: s.longitud,
  }));

  return (
    <div className="min-h-screen bg-crema pb-12">
      <header className="bg-gradient-to-b from-azul to-[#0f5e9c] px-4 pb-8 pt-8 text-center text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/logo.png" alt="Benechito" className="mx-auto h-14 w-auto brightness-0 invert" />
        <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight">Red de negocios Benechito</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-white/90">
          Encuentra el negocio más cercano donde hay helados Benechito: Tú y Yo, paletas y postres. 🍦
        </p>
      </header>

      <div className="mx-auto -mt-4 max-w-md space-y-5 px-4">
        <ListaRed socios={lista} />

        {/* Hazte socio */}
        <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#1e6b3a] to-[#0f4d28] p-5 text-center text-white shadow-lg">
          <p className="script text-lg text-white/90">¿Tienes un negocio? 🏪</p>
          <h2 className="mt-1 font-display text-2xl font-extrabold">Hazte socio de Benechito</h2>
          <ul className="mx-auto mt-3 max-w-xs space-y-1 text-left text-sm text-white/95">
            <li>📍 Apareces en esta Red y los clientes te encuentran</li>
            <li>💰 Precios por cantidad y visita de la ruta</li>
            <li>🔥 Novedades y promociones para socios</li>
            <li>🧾 Boleta o factura en cada pedido</li>
          </ul>
          <Link href="/portal" className="mt-4 inline-block rounded-full bg-white px-6 py-3 text-base font-extrabold text-[#1e6b3a] shadow active:scale-95">
            Quiero ser socio
          </Link>
        </section>

        <p className="text-center text-xs text-choco-2">
          <Link href="/tienda" className="font-bold text-azul">Ver la tienda Benechito →</Link>
        </p>
      </div>
    </div>
  );
}
