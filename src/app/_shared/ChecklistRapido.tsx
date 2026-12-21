"use client";

import { useState } from "react";
import { avisosDe, rangoTexto, type CampoForm } from "@/lib/dominio/checklists";
import { guardarRespuestaRapida } from "./respuestaRapida";

/**
 * Checklist rápido para el celular o tablet: botones Sí / No grandes, temperaturas con el
 * signo menos ya puesto, y aviso al momento (qué hacer) si algo sale fuera de lo normal.
 */
export default function ChecklistRapido({
  formularioId,
  campos,
  volver,
  trabajador,
  acento = "#0f766e",
}: {
  formularioId: string;
  campos: CampoForm[];
  volver: string;
  trabajador?: { id: string; nombre: string };
  acento?: string;
}) {
  const [resp, setResp] = useState<Record<string, string>>({});
  // Temperaturas: por defecto bajo cero (las cámaras siempre están bajo cero).
  const [negativo, setNegativo] = useState<Record<string, boolean>>({});
  const [verNota, setVerNota] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const esNegativo = (c: CampoForm) => negativo[c.id] ?? (typeof c.max === "number" && c.max < 0);
  const valorNumero = (c: CampoForm, crudo: string) => {
    const limpio = crudo.replace(/[^0-9.,]/g, "").replace(",", ".");
    if (!limpio) return "";
    return esNegativo(c) ? `-${limpio}` : limpio;
  };
  const crudoDe = (c: CampoForm) => (resp[c.id] ?? "").replace(/^-/, "");

  const avisos = avisosDe(campos, resp);
  const avisoDe = (id: string) => avisos.find((a) => a.campoId === id);
  const faltan = campos.filter((c) => c.requerido && !(resp[c.id] ?? "").trim()).length;

  return (
    <form action={guardarRespuestaRapida} onSubmit={() => setEnviando(true)} className="space-y-3">
      <input type="hidden" name="formularioId" value={formularioId} />
      <input type="hidden" name="volver" value={volver} />
      {trabajador && <input type="hidden" name="trabajadorId" value={trabajador.id} />}
      {campos.map((c) => <input key={c.id} type="hidden" name={`c_${c.id}`} value={resp[c.id] ?? ""} />)}

      {campos.map((c, i) => {
        const aviso = avisoDe(c.id);
        return (
          <div key={c.id} className={`rounded-2xl border bg-white p-3 shadow-sm ${aviso ? "border-red-300" : "border-slate-200"}`}>
            <p className="text-sm font-bold text-slate-800">
              <span className="mr-1 text-slate-400">{i + 1}.</span>{c.label}
              {!c.requerido && <span className="ml-1 text-xs font-normal text-slate-400">(si aplica)</span>}
            </p>

            {c.tipo === "si_no" && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(["si", "no"] as const).map((v) => {
                  const marcado = resp[c.id] === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setResp((r) => ({ ...r, [c.id]: v }))}
                      className={`rounded-xl py-3 text-base font-extrabold transition ${
                        marcado
                          ? v === (c.esperado ?? "si") ? "bg-green-600 text-white" : "bg-red-600 text-white"
                          : "border border-slate-300 bg-slate-50 text-slate-700 active:bg-slate-100"
                      }`}
                    >
                      {v === "si" ? "Sí" : "No"}
                    </button>
                  );
                })}
              </div>
            )}

            {c.tipo === "numero" && (
              <div className="mt-2">
                <div className="flex items-stretch gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nuevo = !esNegativo(c);
                      setNegativo((n) => ({ ...n, [c.id]: nuevo }));
                      const crudo = crudoDe(c);
                      if (crudo) setResp((r) => ({ ...r, [c.id]: nuevo ? `-${crudo}` : crudo }));
                    }}
                    className="w-14 shrink-0 rounded-xl border border-slate-300 bg-slate-100 text-2xl font-extrabold text-slate-800"
                    aria-label="Cambiar signo"
                  >
                    {esNegativo(c) ? "−" : "+"}
                  </button>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={crudoDe(c)}
                    onChange={(e) => setResp((r) => ({ ...r, [c.id]: valorNumero(c, e.target.value) }))}
                    placeholder="Ej: 20"
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-3 text-xl font-extrabold text-slate-900"
                  />
                  <span className="self-center text-lg font-bold text-slate-500">°C</span>
                </div>
                {rangoTexto(c) && <p className="mt-1 text-xs text-slate-500">Lo normal: {rangoTexto(c)}</p>}
              </div>
            )}

            {(c.tipo === "texto" || c.tipo === "opcion") && (
              <input
                type="text"
                value={resp[c.id] ?? ""}
                onChange={(e) => setResp((r) => ({ ...r, [c.id]: e.target.value }))}
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-800"
              />
            )}

            {aviso && (
              <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">⚠️ {aviso.queHacer}</p>
            )}
          </div>
        );
      })}

      {verNota ? (
        <label className="block rounded-2xl border border-slate-200 bg-white p-3 text-sm font-bold text-slate-700 shadow-sm">
          Nota (opcional)
          <textarea name="notas" rows={2} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal text-slate-800" />
        </label>
      ) : (
        <button type="button" onClick={() => setVerNota(true)} className="w-full text-center text-sm font-semibold text-slate-500 underline">
          + Agregar una nota
        </button>
      )}

      <button
        disabled={faltan > 0 || enviando}
        style={{ backgroundColor: faltan > 0 ? undefined : acento }}
        className="w-full rounded-2xl bg-slate-300 py-4 text-lg font-extrabold text-white shadow active:brightness-95 disabled:opacity-80"
      >
        {enviando ? "Guardando…" : faltan > 0 ? `Faltan ${faltan} por responder` : `✓ Guardar${trabajador ? ` (${trabajador.nombre})` : ""}`}
      </button>
    </form>
  );
}
