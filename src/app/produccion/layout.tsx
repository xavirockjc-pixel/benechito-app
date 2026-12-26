import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { usuarioActual } from "@/lib/auth";
import { rubroActivo } from "@/lib/dominio/empresa";
import { logout } from "./actions";
import NotaRapida from "@/components/NotaRapida";
import BottomNav from "@/app/_shared/BottomNav";
import AutoActualizar from "@/app/_shared/AutoActualizar";
import AvisoCambios from "@/app/_shared/AvisoCambios";

export const metadata: Metadata = {
  title: "Benechito Producción",
  manifest: "/produccion.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Producción" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f766e" };

export default async function ProduccionLayout({ children }: { children: React.ReactNode }) {
  const usuario = await usuarioActual();
  const rubro = await rubroActivo();

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-slate-50">
      <AutoActualizar />
      <NotaRapida area="produccion" autor={usuario?.nombre ?? ""} />
      <header className="sticky top-0 z-10 flex items-center justify-between bg-[#0f766e] px-4 py-3 text-white shadow">
        <Link href="/produccion" className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/20 text-sm font-extrabold">B</span>
          <span className="font-display text-base font-extrabold leading-tight">
            Benechito <span className="font-normal text-white/80">{rubro.labels.produccion}</span>
          </span>
        </Link>
        <span className="flex items-center gap-3">
          <span className="hidden text-xs text-white/80 sm:inline">{usuario?.nombre}</span>
          <form action={logout}><button className="text-xs font-semibold text-white/80">Salir</button></form>
        </span>
      </header>
      <main className="flex-1 p-4 pb-24"><AvisoCambios app="produccion" acento="#0f766e" />{children}</main>

      {/* Barra inferior (navegación) */}
      <BottomNav
        acento="#0f766e"
        items={[
          { href: "/produccion", label: rubro.labels.produccion, icon: "🏭" },
          { href: "/produccion/insumos", label: "Insumos", icon: "🧴" },
          { href: "/produccion/mantenimiento", label: "Socio", icon: "🐝" },
          { href: "/produccion/checklist", label: "Higiene", icon: "🧼" },
          { href: "/produccion/capacitaciones", label: "Capacita", icon: "🎓" },
        ]}
      />
    </div>
  );
}
