import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { leerConexion } from "@/lib/dominio/conexion-pedidos";
import { llegoEl } from "@/lib/dominio/dias-pedido";
import BotonEnviar from "@/app/_shared/BotonEnviar";
import Pestanas from "../Pestanas";
import Clave from "./Clave";
import { apagar } from "./actions";

export const dynamic = "force-dynamic";

/** La clave con que se leen los pedidos abiertos desde afuera. Solo el dueño la crea y la apaga. */
export default async function Conexion() {
  if (!ROLES_FULL.includes((await usuarioActual())?.rol ?? "")) redirect("/admin");
  const c = await leerConexion();
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Pestanas activa="avisos" />
      <h1 className="text-2xl font-extrabold text-slate-900">Revisión automática de pedidos</h1>
      <p className={`rounded-2xl px-4 py-3 font-bold ${c?.leidaEn ? "bg-[#dff4e6] text-[#125c30]" : "bg-[#ffe2bd] text-[#5a3000]"}`}>{!c ? "Apagado. Nadie puede leer los pedidos desde afuera." : c.leidaEn ? `Conectado. La última revisión fue ${llegoEl(c.leidaEn)}.` : "La clave está creada, pero todavía nadie la ha usado."}</p>
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-sm">
        <p>Puede leer el nombre, qué pidió, el día y qué falta. No puede ver teléfonos, direcciones ni montos, y no puede cambiar nada.</p>
        <Clave hay={Boolean(c)} />
        {c && <form action={apagar}><BotonEnviar enviando="Apagando…" className="min-h-11 w-full font-bold text-[#a3281c] underline">Apagar la conexión</BotonEnviar></form>}
      </section>
    </div>
  );
}
