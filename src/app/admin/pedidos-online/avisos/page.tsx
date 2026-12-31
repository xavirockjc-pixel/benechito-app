import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { leerNumeros, numeroQueManda, terminaEn } from "@/lib/dominio/avisos-pedido";
import { MINUTOS_DEMORA } from "@/lib/dominio/demora-pedido";
import { whatsappCentralActivo } from "@/lib/whatsapp";
import Link from "next/link";
import Pestanas from "../Pestanas";
import Formulario from "./Formulario";

export const dynamic = "force-dynamic";

/** Quién se entera de los pedidos de la página: la Caja suena, y el dueño recibe un WhatsApp si nadie los toma. */
export default async function Avisos() {
  if (!ROLES_FULL.includes((await usuarioActual())?.rol ?? "")) redirect("/admin");
  const [numeros, manda] = await Promise.all([leerNumeros(), numeroQueManda()]);
  const problema = !whatsappCentralActivo() ? "El WhatsApp no está conectado en el servidor, así que hoy no sale ningún aviso."
    : manda.enLinea === false ? "El WhatsApp que manda los avisos está desconectado. Mientras siga así, no sale ninguno."
    : !numeros.dueno ? "Falta tu WhatsApp. Sin él no te llega el aviso."
    : numeros.dueno === manda.numero ? `Tu WhatsApp es el mismo que manda los avisos (${terminaEn(manda.numero)}), y ahí no suena. Escribe otro.` : null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Pestanas activa="avisos" />
      <h1 className="text-xl font-extrabold text-slate-900">Avisos de pedidos</h1>
      {problema ? <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900 ring-1 ring-amber-200">{problema}</p>
        : <p className="rounded-xl bg-green-100 px-4 py-3 text-sm font-bold text-green-800">Activado. Te avisa al {terminaEn(numeros.dueno)}.</p>}
      <Formulario dueno={numeros.dueno} local={numeros.local} vendedor={numeros.vendedor} manda={manda.numero} minutos={MINUTOS_DEMORA} />
      <p className="text-sm text-slate-500">A quien prepara le suena la Caja, si la tiene abierta en su teléfono. Los minutos corren con el local abierto.</p>
      <Link href="/admin/pedidos-online/conexion" className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 font-bold text-slate-800 shadow-sm">Revisión automática de pedidos<span className="font-extrabold text-[#0f5f9c] underline">Conectar</span></Link>
    </div>
  );
}
