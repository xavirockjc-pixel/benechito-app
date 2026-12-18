import { prisma } from "@/lib/prisma";
import {
  ESTADOS_PREVENTA,
  estadoPreventaLabel,
  estadoPreventaColor,
  MENSAJE_PREVENTA_DEFAULT,
} from "@/lib/dominio/preventa";
import { enviarPreventa, marcarResultado, eliminarPreventa, cambiarEstadoVisita } from "./actions";

export const dynamic = "force-dynamic";

const fmtHora = (d: Date) =>
  new Date(d).toLocaleString("es-CL", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default async function PreventaPage({ searchParams }: { searchParams: Promise<{ sector?: string }> }) {
  const { sector } = await searchParams;
  const inicioHoy = new Date();
  inicioHoy.setHours(0, 0, 0, 0);

  const [clientesAll, preventas, agendasTerreno, n8nOk] = await Promise.all([
    prisma.negocio.findMany({
      where: { whatsapp: { not: "" } },
      orderBy: { nombreNegocio: "asc" },
      select: { id: true, nombreNegocio: true, comuna: true, whatsapp: true, sector: true },
    }),
    prisma.preventa.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { negocio: { select: { nombreNegocio: true } } },
    }),
    // Reservas / visitas / entregas agendadas por los vendedores en terreno.
    prisma.agenda.findMany({
      where: { tipo: { in: ["visita", "entrega", "express"] }, fecha: { gte: inicioHoy }, estado: { in: ["pendiente", "en_proceso"] } },
      orderBy: [{ fecha: "asc" }, { createdAt: "asc" }],
      take: 60,
    }),
    Promise.resolve(Boolean(process.env.N8N_PREVENTA_WEBHOOK_URL)),
  ]);

  // Filtro por sector (usa sector; si no, comuna).
  const sectores = [...new Set(clientesAll.map((c) => c.sector || c.comuna).filter(Boolean))].sort() as string[];
  const clientes = sector ? clientesAll.filter((c) => (c.sector || c.comuna) === sector) : clientesAll;

  const tipoTerreno: Record<string, { l: string; c: string }> = {
    visita: { l: "🗓️ Visita", c: "text-violet-700 bg-violet-50" },
    entrega: { l: "📅 Entrega", c: "text-blue-700 bg-blue-50" },
    express: { l: "🛵 Exprés", c: "text-orange-700 bg-orange-50" },
  };
  const fmtDiaLargo = (d: Date) =>
    new Date(d).toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Santiago" });
  // Datos de contacto de los clientes con visita.
  const idsVisita = [...new Set(agendasTerreno.map((a) => a.negocioId).filter(Boolean))] as string[];
  const negociosVisita = new Map(
    (idsVisita.length
      ? await prisma.negocio.findMany({ where: { id: { in: idsVisita } }, select: { id: true, whatsapp: true, direccion: true, requiereFactura: true } })
      : []
    ).map((n) => [n.id, n]),
  );

  return (
    <div>
      <h1 className="text-2xl font-extrabold text-slate-900">Preventa por WhatsApp</h1>
      <p className="text-sm text-slate-500">
        Contacta a los clientes antes de la ruta. El envío va por tu n8n + Evolution; el resultado
        alimenta la planificación.
      </p>

      {!n8nOk && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
          ⚠️ Falta configurar <code>N8N_PREVENTA_WEBHOOK_URL</code> en el <code>.env</code>. Sin eso se
          registra la preventa pero no se envía el WhatsApp.
        </p>
      )}

      {/* Enviar preventa */}
      <form action={enviarPreventa} className="mt-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <label className="block text-sm font-bold text-slate-700">
          Mensaje <span className="font-normal text-slate-400">(usa {"{nombre}"} para personalizar)</span>
          <textarea
            name="mensaje"
            rows={3}
            defaultValue={MENSAJE_PREVENTA_DEFAULT}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-800 outline-none focus:border-slate-500"
          />
        </label>

        <p className="mt-4 mb-1 text-sm font-bold text-slate-700">Clientes a contactar ({clientes.length})</p>
        {sectores.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            <a href="/admin/preventa" className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${!sector ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200"}`}>Todos</a>
            {sectores.map((s) => (
              <a key={s} href={`/admin/preventa?sector=${encodeURIComponent(s)}`} className={`rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${sector === s ? "bg-[#1479c4] text-white ring-[#1479c4]" : "bg-white text-slate-600 ring-slate-200"}`}>🗺️ {s}</a>
            ))}
          </div>
        )}
        <div className="max-h-72 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
          {clientes.length === 0 && <p className="p-3 text-sm text-slate-500">No hay clientes con WhatsApp.</p>}
          {clientes.map((c) => (
            <label key={c.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50">
              <input type="checkbox" name="negocioIds" value={c.id} className="h-4 w-4 accent-[#1479c4]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-800">{c.nombreNegocio}</span>
                <span className="block truncate text-xs text-slate-400">{c.comuna} · {c.whatsapp}</span>
              </span>
            </label>
          ))}
        </div>

        <button className="mt-4 rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700">
          Enviar preventa
        </button>
      </form>

      {/* Reservas y visitas: las que agendan los vendedores en terreno y los clientes desde su portal, por día */}
      <h2 className="mt-8 mb-1 text-lg font-bold text-slate-900">Visitas y reservas por día</h2>
      <p className="mb-3 text-xs text-slate-500">Lo que agendaron los vendedores en ruta y los clientes desde su portal (🌐). Confirma la visita y avísale al cliente.</p>
      {agendasTerreno.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          Sin reservas ni visitas agendadas por ahora.
        </p>
      ) : (
        <div className="space-y-4">
          {Object.entries(
            agendasTerreno.reduce<Record<string, typeof agendasTerreno>>((acc, a) => {
              const k = fmtDiaLargo(a.fecha);
              (acc[k] ??= []).push(a);
              return acc;
            }, {}),
          ).map(([dia, items]) => (
            <div key={dia}>
              <p className="mb-1.5 text-sm font-extrabold capitalize text-slate-700">📅 {dia} <span className="font-semibold text-slate-400">· {items.length}</span></p>
              <div className="space-y-2">
                {items.map((a) => {
                  const t = tipoTerreno[a.tipo] ?? { l: a.tipo, c: "text-slate-600 bg-slate-100" };
                  const neg = a.negocioId ? negociosVisita.get(a.negocioId) : undefined;
                  return (
                    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {a.canal === "portal" && <span title="Agendada por el cliente desde su portal">🌐 </span>}
                          {a.titulo}
                        </p>
                        {a.notas && <p className="whitespace-pre-line text-xs text-slate-500">📦 {a.notas}</p>}
                        {neg && (
                          <p className="text-xs text-slate-400">
                            {neg.whatsapp && <a href={`https://wa.me/${neg.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener" className="font-semibold text-green-700">💬 {neg.whatsapp}</a>}
                            {neg.direccion ? ` · ${neg.direccion}` : ""}
                            {neg.requiereFactura ? " · 🧾 con factura" : ""}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md px-2 py-1 text-xs font-bold ${t.c}`}>{t.l}</span>
                        {a.estado === "en_proceso" && <span className="rounded-md bg-green-50 px-2 py-1 text-xs font-bold text-green-700">✅ Confirmada</span>}
                        <form action={cambiarEstadoVisita} className="flex gap-1">
                          <input type="hidden" name="id" value={a.id} />
                          {a.estado === "pendiente" && <button name="estado" value="en_proceso" className="rounded-lg bg-blue-600 px-2 py-1 text-xs font-bold text-white">Confirmar</button>}
                          <button name="estado" value="hecho" className="rounded-lg bg-green-600 px-2 py-1 text-xs font-bold text-white">Hecha</button>
                          <button name="estado" value="cancelado" className="rounded-lg bg-slate-200 px-2 py-1 text-xs font-bold text-slate-600">Cancelar</button>
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Resultados */}
      <h2 className="mt-8 mb-3 text-lg font-bold text-slate-900">Preventas recientes</h2>
      {preventas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          Aún no has enviado preventas.
        </p>
      ) : (
        <div className="space-y-2">
          {preventas.map((pv) => {
            const c = estadoPreventaColor[pv.estado];
            return (
              <div key={pv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{pv.negocio.nombreNegocio}</p>
                  <p className="text-xs text-slate-400">{fmtHora(pv.createdAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md px-2 py-1 text-xs font-bold" style={{ color: c?.color, backgroundColor: c?.bg }}>
                    {estadoPreventaLabel[pv.estado] ?? pv.estado}
                  </span>
                  <form action={marcarResultado} className="flex items-center gap-1">
                    <input type="hidden" name="preventaId" value={pv.id} />
                    <select name="estado" defaultValue={pv.estado} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs">
                      {ESTADOS_PREVENTA.map((e) => <option key={e} value={e}>{estadoPreventaLabel[e]}</option>)}
                    </select>
                    <button className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-bold text-white">Guardar</button>
                  </form>
                  <form action={eliminarPreventa}>
                    <input type="hidden" name="preventaId" value={pv.id} />
                    <button className="text-xs text-rojo/60 hover:text-rojo">✕</button>
                  </form>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
