import type { Metadata, Viewport } from "next";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { dentroDeHorario, horaChile, hayPermisoExtra, diaPermitido, diasLabel } from "@/lib/dominio/horario";
import { rubroActivo } from "@/lib/dominio/empresa";
import { logout } from "./actions";
import PedirAccesoBtn from "./PedirAccesoBtn";
import AlarmaPedidos from "./AlarmaPedidos";
import AvisoPedidos from "./AvisoPedidos";
import AvisoAperturas from "./AvisoAperturas";
import AvisoCambios from "@/app/_shared/AvisoCambios";
import AvisoSabores from "@/app/_shared/AvisoSabores";
import OcultarEnRutas from "./OcultarEnRutas";
import Pildora from "./Pildora";
import NotaRapida from "@/components/NotaRapida";
import AutoActualizar from "@/app/_shared/AutoActualizar";
import MicDictado from "@/components/MicDictado";
import "./local.css";

export const metadata: Metadata = {
  title: "Benechito Caja",
  manifest: "/caja.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Caja" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1479c4" };

export default async function CajaLayout({ children }: { children: React.ReactNode }) {
  const usuario = await usuarioActual();
  const rubro = await rubroActivo();

  // Horario de acceso: si el rol tiene horario y está fuera de la ventana, se bloquea.
  const emp = await prisma.empresa.findFirst({ select: { accesoDesde: true, accesoHasta: true, accesoDias: true, accesoRoles: true, accesoExtraHasta: true, accesoExtraRoles: true } });
  const rol = usuario?.rol ?? "";
  const rolesConHorario = (emp?.accesoRoles ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const aplicaHorario = rolesConHorario.includes(rol) && !ROLES_FULL.includes(rol);
  const permisoExtra = hayPermisoExtra(rol, emp?.accesoExtraHasta, emp?.accesoExtraRoles);
  const permitidoHoy = diaPermitido(emp?.accesoDias);
  if (aplicaHorario && (!dentroDeHorario(emp?.accesoDesde, emp?.accesoHasta) || !permitidoHoy) && !permisoExtra) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-900 p-6 text-center text-white">
        <span className="text-6xl">🔒</span>
        <h1 className="font-display text-2xl font-extrabold">Fuera de horario</h1>
        <p className="max-w-xs text-sm text-slate-300">
          El acceso al local está habilitado <b>{diasLabel(emp?.accesoDias)}</b> de <b>{emp?.accesoDesde}</b> a <b>{emp?.accesoHasta}</b>.
          <br />Ahora son las <b>{horaChile().hhmm}</b>.
        </p>
        <PedirAccesoBtn />
        <form action={logout}>
          <button className="rounded-xl bg-slate-700 px-5 py-2.5 text-sm font-bold text-white active:brightness-110">Cerrar sesión</button>
        </form>
      </div>
    );
  }

  return (
    <div className="local-app mx-auto flex min-h-screen w-full min-w-0 max-w-3xl flex-col overflow-x-clip">
      <NotaRapida area="caja" autor={usuario?.nombre ?? ""} />
      <header className="l-cab sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-2.5">
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/logo-icono-caja.png" alt="Benechito" className="h-10 w-10 shrink-0 rounded-xl bg-white p-0.5" />
          <span className="truncate font-display text-xl font-extrabold">{rubro.labels.caja.split("/")[0].trim()}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          {/* Voz global: enfoca un campo y dicta. Vender y Producto nuevo traen su propio botón para dictar. */}
          <OcultarEnRutas rutas={["/caja", "/caja/nuevo-producto"]}><MicDictado etiqueta="🎤" /></OcultarEnRutas>
          <form action={logout}><button className="py-2 text-sm font-bold text-white">Salir</button></form>
        </span>
      </header>
      <nav className="l-cab flex gap-2 overflow-x-auto px-4 pb-3 pt-1 text-[15px]">
        <Pildora href="/caja" exact>Vender</Pildora>
        <Pildora href="/caja/apuntar">Mucha gente</Pildora>
        <Pildora href="/caja/cuadrar">Cuadrar</Pildora>
        <AvisoPedidos />
        <Pildora href="/caja/promos">Promos</Pildora>
        <Pildora href="/caja/llego">Llegó</Pildora>
        <Pildora href="/caja/stock">Stock</Pildora>
        <Pildora href="/caja/pedidosya">PedidosYa</Pildora>
        <Pildora href="/caja/vecina">Caja Vecina</Pildora>
        <Pildora href="/caja/sabores">Sabores</Pildora>
        <Pildora href="/caja/checklist">Higiene</Pildora>
        <Pildora href="/caja/notas">Notas</Pildora>
      </nav>
      <AlarmaPedidos />
      <AutoActualizar />
      <main className="l-hoja flex-1 px-4 pb-24 pt-5">
        <AvisoCambios app="caja" />
        {/* El aviso de apertura se oculta en /caja (ahí ya está el flujo guiado para abrir). */}
        <OcultarEnRutas rutas={["/caja"]}><AvisoAperturas /></OcultarEnRutas>
        {/* Recordatorio diario de sabores (se oculta en la propia pestaña Sabores). */}
        <OcultarEnRutas rutas={["/caja/sabores"]}><AvisoSabores href="/caja/sabores" corto /></OcultarEnRutas>
        {children}
      </main>
    </div>
  );
}
