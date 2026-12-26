import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { ROLES_FULL } from "@/lib/dominio/permisos";
import { destinosPedido, leerNumeros, numeroQueManda, terminaEn } from "@/lib/dominio/avisos-pedido";
import { whatsappCentralActivo } from "@/lib/whatsapp";
import Pestanas from "../Pestanas";
import Formulario from "./Formulario";

export const dynamic = "force-dynamic";

/** A qué WhatsApp llega el aviso de un pedido nuevo de la página. */
export default async function Avisos() {
  if (!ROLES_FULL.includes((await usuarioActual())?.rol ?? "")) redirect("/admin");
  const [numeros, hoy, manda] = await Promise.all([leerNumeros(), destinosPedido(false), numeroQueManda()]);
  const activo = whatsappCentralActivo();
  const problema = !activo ? "El WhatsApp no está conectado en el servidor, así que hoy no sale ningún aviso."
    : manda.enLinea === false ? "El WhatsApp que manda los avisos está desconectado. Mientras siga así, no sale ninguno."
    : hoy.numeros.every((n) => n === manda.numero) ? `Hoy el aviso llega al mismo número que lo manda (${terminaEn(manda.numero)}), y ahí no suena. Escribe otro número.` : null;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Pestanas activa="avisos" />
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">🔔 Avisos de pedidos</h1>
        <p className="text-sm text-slate-500">A qué WhatsApp llega el aviso cuando entra un pedido de tu página.</p>
      </div>
      {problema ? <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900 ring-1 ring-amber-200">{problema}</p>
        : <p className="rounded-xl bg-green-100 px-4 py-3 text-sm font-bold text-green-800">Hoy el aviso llega a {hoy.numeros.map(terminaEn).join(" y ")}{hoy.origen === "servidor" ? ", el número puesto en EasyPanel" : ""}.</p>}
      <Formulario local={numeros.local} vendedor={numeros.vendedor} manda={manda.numero} />
      <p className="text-sm text-slate-500">En la Caja, además, suena una alarma hasta que alguien abre Pedidos. Para eso la Caja tiene que estar abierta y con volumen.</p>
    </div>
  );
}
