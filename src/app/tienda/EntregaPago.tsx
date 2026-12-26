"use client";

import { useEffect, useState } from "react";
import { ZONAS, diasDe, diasEnPalabras, fechaEnPalabras, proximasFechas } from "@/lib/dominio/reparto-zona";
import { MEDIOS_PAGO, mediosPara, type MedioPago } from "@/lib/dominio/pago-pedido";
import UbicacionCliente from "./UbicacionCliente";

const boton = (on: boolean) => `rounded-xl px-2 py-3 text-sm font-bold transition disabled:opacity-40 ${on ? "bg-azul text-white shadow" : "bg-crema text-choco-2 ring-1 ring-crema-2"}`;
const campo = "w-full rounded-xl border border-crema-2 bg-crema/40 px-4 py-3 text-sm outline-none focus:border-naranja";

type Props = {
  negocio: boolean; llevaPromo: boolean; llevaAgotado: string[]; falta: string[]; retiro: string;
  entrega: string; setEntrega: (v: string) => void;
  onListo: (v: { listo: boolean; agenda: boolean }) => void;
};

/**
 * Cómo lo recibe y cómo lo paga. Antes de enviar el cliente sabe si a su comuna llega el
 * reparto y qué días. Si no se puede, elige entre retirarlo o dejarlo agendado.
 */
export default function EntregaPago({ negocio, llevaPromo, llevaAgotado, falta, retiro, entrega, setEntrega, onListo }: Props) {
  const [zona, setZona] = useState(""), [otra, setOtra] = useState(""), [fecha, setFecha] = useState("");
  const [agendar, setAgendar] = useState(false), [ubic, setUbic] = useState(false), [medio, setMedio] = useState<MedioPago | "">("");
  const reparto = entrega === "despacho";
  const comuna = zona === "Otra" ? otra.trim() : zona;
  const dias = zona === "Otra" ? diasDe(otra) : diasDe(zona);
  const fuera = reparto && zona === "Otra" && !dias, faltan = reparto && falta.length > 0, agotado = llevaAgotado.length > 0;
  const noSePuede = fuera || faltan;
  const agenda = agotado || (reparto && noSePuede && agendar);
  const medios = mediosPara(reparto), pago = medio && medios.includes(medio) ? medio : "";
  const listo = pago !== "" && (!reparto || (comuna !== "" && (noSePuede ? agendar : ubic)));
  // El formulario necesita saberlo para el botón de enviar.
  useEffect(() => onListo({ listo, agenda }), [listo, agenda, onListo]);

  return (
    <>
      {negocio && (
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Cómo lo recibes">
          <button type="button" aria-pressed={!reparto} onClick={() => setEntrega("retiro")} className={boton(!reparto)}>🏪 Retiro en local</button>
          <button type="button" aria-pressed={reparto} disabled={llevaPromo} onClick={() => setEntrega("despacho")} className={boton(reparto)}>🚚 Reparto a negocio</button>
        </div>
      )}
      {llevaPromo && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">🎁 Las promociones y box son con retiro en local.</p>}
      <input type="hidden" name="entrega" value={entrega} />
      <input type="hidden" name="comuna" value={reparto ? comuna : ""} />
      <input type="hidden" name="agendar" value={agenda ? "si" : ""} />
      <input type="hidden" name="medioPago" value={pago} />

      {!reparto && <p className="rounded-xl bg-green-50 px-3 py-2 text-xs font-semibold text-green-700">🏪 Retiras en {retiro}. No pagas despacho.</p>}

      {reparto && (
        <>
          <p className="pt-1 text-xs font-bold text-tinta">¿En qué comuna está tu negocio?</p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Comuna">
            {[...ZONAS, "Otra"].map((z) => <button key={z} type="button" aria-pressed={zona === z} onClick={() => { setZona(z); setFecha(""); setAgendar(false); }} className={boton(zona === z)}>{z === "Otra" ? "Otra comuna" : z}</button>)}
          </div>
          {zona === "Otra" && <input value={otra} onChange={(e) => setOtra(e.target.value)} maxLength={40} aria-label="Tu comuna" placeholder="Escribe tu comuna" className={campo} />}
          {dias && !noSePuede && (
            <div className="rounded-xl bg-azul/10 px-3 py-2.5 text-sm text-azul">
              <p><b>Reparto en {comuna}: {diasEnPalabras(dias)}.</b> El día se confirma por WhatsApp.</p>
              <input type="hidden" name="fecha" value={fecha} />
              <div className="mt-2 grid gap-1.5" role="group" aria-label="Qué día te acomoda">
                {proximasFechas(dias, 3).map((f) => <button key={f} type="button" aria-pressed={fecha === f} onClick={() => setFecha(fecha === f ? "" : f)} className={`rounded-lg px-3 py-2.5 text-left text-sm font-bold ${fecha === f ? "bg-azul text-white" : "bg-white text-azul"}`}>{fechaEnPalabras(f)}</button>)}
              </div>
            </div>
          )}
          {noSePuede && (comuna !== "" || faltan) && (
            <div role="status" className="rounded-xl bg-amber-50 px-3 py-3 text-sm text-amber-900">
              <p className="font-bold">{fuera ? `A ${comuna} no tenemos reparto directo.` : `Para el reparto te falta llegar a: ${falta.join(", ")}.`}</p>
              <div className="mt-2 grid gap-2">
                <button type="button" onClick={() => { setEntrega("retiro"); setAgendar(false); }} className="rounded-xl bg-white px-3 py-3 text-left font-bold text-tinta ring-1 ring-amber-200">Lo retiro en el local</button>
                <button type="button" aria-pressed={agendar} onClick={() => setAgendar(!agendar)} className={`rounded-xl px-3 py-3 text-left font-bold ring-1 ring-amber-200 ${agendar ? "bg-azul text-white" : "bg-white text-tinta"}`}>Lo dejo agendado<span className="block text-xs font-semibold opacity-80">Te avisamos qué día andaremos por tu sector y nos confirmas.</span></button>
              </div>
            </div>
          )}
          <input name="direccion" placeholder="Dirección del negocio" className={campo} />
          {!noSePuede && comuna !== "" && (
            <>
              <UbicacionCliente titulo="📍 Comparte la ubicación de tu negocio" onUbic={setUbic} />
              {!ubic && <p className="text-xs font-semibold text-naranja">Falta la ubicación para poder llegar.</p>}
            </>
          )}
        </>
      )}

      {agotado && <p role="status" className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm font-bold text-amber-900">Hoy no hay {llevaAgotado.join(", ")}. Quítalo, o deja el pedido agendado y te avisamos cuando haya.</p>}

      {!reparto && !agotado && (
        <div className="rounded-xl bg-crema/40 p-3 ring-1 ring-crema-2">
          <p className="text-xs font-bold text-tinta">📅 ¿Cuándo lo retiras? (si quieres)</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <input type="date" name="fecha" aria-label="Día" min={new Date().toLocaleDateString("en-CA")} className="w-full rounded-lg border border-crema-2 bg-white px-3 py-2.5 text-sm outline-none focus:border-naranja" />
            <input type="time" name="hora" aria-label="Hora" className="w-full rounded-lg border border-crema-2 bg-white px-3 py-2.5 text-sm outline-none focus:border-naranja" />
          </div>
        </div>
      )}

      <p className="pt-1 text-xs font-bold text-tinta">¿Cómo vas a pagar?</p>
      <div className={`grid gap-2 ${medios.length === 3 ? "grid-cols-3" : "grid-cols-2"}`} role="group" aria-label="Cómo pagas">
        {medios.map((m) => <button key={m} type="button" aria-pressed={pago === m} onClick={() => setMedio(m)} className={boton(pago === m)}>{MEDIOS_PAGO[m]}</button>)}
      </div>
      <p className="text-xs text-choco-2">No pagas nada todavía. Cuando aceptemos tu pedido te escribimos cuánto es{pago === "transferencia" ? " y a qué cuenta transferir" : ""}.</p>
    </>
  );
}
