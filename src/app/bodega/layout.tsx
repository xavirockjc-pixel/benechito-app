import type { Metadata, Viewport } from "next";
import { usuarioActual } from "@/lib/auth";
import { rubroActivo } from "@/lib/dominio/empresa";
import { cuantosPorRecibir } from "@/lib/dominio/bodega-datos";
import { logout } from "./actions";
import NotaRapida from "@/components/NotaRapida";
import MicDictado from "@/components/MicDictado";
import AutoActualizar from "@/app/_shared/AutoActualizar";
import AvisoCambios from "@/app/_shared/AvisoCambios";
import AvisoSabores from "@/app/_shared/AvisoSabores";
import OcultarEnRutas from "@/app/caja/OcultarEnRutas";
import Pildora from "@/app/caja/Pildora";
import "@/app/caja/local.css"; // mismo estilo que la Caja

export const metadata: Metadata = {
  title: "Benechito Bodega",
  manifest: "/bodega.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Bodega" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1479c4" };

export default async function BodegaLayout({ children }: { children: React.ReactNode }) {
  const [usuario, rubro, porRecibir] = await Promise.all([usuarioActual(), rubroActivo(), cuantosPorRecibir()]);

  return (
    <div className="local-app mx-auto flex min-h-screen w-full min-w-0 max-w-3xl flex-col overflow-x-clip">
      <NotaRapida area="inventario" autor={usuario?.nombre ?? ""} />
      <header className="l-cab sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-2.5">
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/logo-icono-caja.png" alt="Benechito" className="h-10 w-10 shrink-0 rounded-xl bg-white p-0.5" />
          <span className="truncate font-display text-xl font-extrabold">{rubro.labels.bodega}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <OcultarEnRutas rutas={["/bodega", "/bodega/recibir/otra", "/bodega/nuevo-producto"]}><MicDictado etiqueta="🎤" /></OcultarEnRutas>
          <form action={logout}><button className="py-2 text-sm font-bold text-white">Salir</button></form>
        </span>
      </header>
      <nav className="l-cab flex gap-2 overflow-x-auto px-4 pb-3 pt-1 text-[15px]">
        <Pildora href="/bodega" exact>Sacar</Pildora>
        <Pildora href="/bodega/recibir">Llegó{porRecibir > 0 && <span className="ml-1.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-[#e01b1b] px-1 text-xs text-white">{porRecibir}</span>}</Pildora>
        <Pildora href="/bodega/por-sabor">Por sabor</Pildora>
        <Pildora href="/bodega/stock">Stock</Pildora>
        <Pildora href="/bodega/control">Control</Pildora>
        <Pildora href="/bodega/insumos">Insumos</Pildora>
        <Pildora href="/bodega/revision">Revisión</Pildora>
        <Pildora href="/bodega/sabores">Sabores web</Pildora>
        <Pildora href="/bodega/historial">Registro</Pildora>
        <Pildora href="/bodega/checklist">Higiene</Pildora>
        <Pildora href="/bodega/notas">Notas</Pildora>
      </nav>
      <AutoActualizar />
      <main className="l-hoja flex-1 px-4 pb-24 pt-5">
        <AvisoCambios app="bodega" />
        {/* Recordatorio diario de sabores (se oculta en la propia pestaña Sabores). */}
        <OcultarEnRutas rutas={["/bodega/sabores"]}><AvisoSabores href="/bodega/sabores" corto /></OcultarEnRutas>
        {children}
      </main>
    </div>
  );
}
