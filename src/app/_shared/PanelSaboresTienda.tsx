// Sabores y promos de la tienda: lo usa quien arma los pedidos (local o bodega).
// Marca qué sabores hay hoy (los agotados se ven tachados en la tienda y no se
// pueden elegir), el precio por elegir sabor, y qué promos y box se pueden pedir.
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import {
  toggleSaborDisponible, marcarTodosDisponibles, marcarTodosAgotados, togglePermiteMixto, toggleTiendaPronto, guardarRecargoSabor, marcarSaboresRevisados,
} from "@/app/admin/productos/actions";
import { listaSabores } from "@/lib/sabores-eleccion";
import { site } from "@/lib/config";
import MensajeSaboresHoy from "./MensajeSaboresHoy";

const ZONA = "America/Santiago";
const diaChile = (d: Date) => d.toLocaleDateString("es-CL", { timeZone: ZONA });
const horaChile = (d: Date) => d.toLocaleTimeString("es-CL", { timeZone: ZONA, hour: "2-digit", minute: "2-digit" });

export default async function PanelSaboresTienda({ volver, pedidosHref, acento }: {
  volver: { href: string; label: string }; pedidosHref?: string; acento: string;
}) {
  const productos = await prisma.producto.findMany({
    where: { activo: true, publicarTienda: true },
    orderBy: [{ seccion: "asc" }, { nombre: "asc" }],
  });
  const saboresActivos = await prisma.sabor.findMany({ where: { activo: true }, select: { nombre: true, linea: true }, orderBy: { nombre: "asc" } });
  const porLinea = new Map<string, string[]>();
  for (const s of saboresActivos) porLinea.set(s.linea, [...(porLinea.get(s.linea) ?? []), s.nombre]);
  // Sabores de cada producto: los suyos, o los de su línea (como los muestra la tienda).
  const saboresDe = (p: (typeof productos)[number]) => {
    const propios = listaSabores(p.saboresTienda);
    return propios.length > 0 ? propios : (porLinea.get(p.linea) ?? []);
  };
  const conSabores = productos.filter((p) => p.seccion !== "promo" && saboresDe(p).length > 0);
  const promos = productos.filter((p) => p.seccion === "promo");

  // Revisión del día (todos los días desde las 9:00; se puede cambiar durante el día).
  const empresa = await prisma.empresa.findFirst({ select: { saboresRevisadosEn: true, saboresRevisadosPor: true } });
  const ahora = new Date();
  const revisadoHoy = !!empresa?.saboresRevisadosEn && diaChile(empresa.saboresRevisadosEn) === diaChile(ahora);

  // Mensaje para WhatsApp con lo que hay y lo agotado hoy.
  const fecha = ahora.toLocaleDateString("es-CL", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });
  const lineas: string[] = [`🍦 *Benechito* · Sabores de hoy, ${fecha}`, ""];
  for (const p of conSabores) {
    const sabores = saboresDe(p);
    const noDisp = new Set(listaSabores(p.saboresNoDisp));
    const hay = sabores.filter((x) => !noDisp.has(x));
    const no = sabores.filter((x) => noDisp.has(x));
    lineas.push(`*${p.nombre}*`);
    lineas.push(hay.length ? `✅ ${hay.join(", ")}` : "✅ Hoy no queda");
    if (no.length) lineas.push(`❌ Agotado hoy: ${no.join(", ")}`);
    lineas.push("");
  }
  const promosActivas = promos.filter((p) => !p.tiendaPronto).map((p) => p.nombre);
  if (promosActivas.length) lineas.push(`🎁 *Promos y box de hoy:* ${promosActivas.join(", ")}`, "");
  lineas.push("🛒 Pide en benechito.com/tienda o respóndenos por aquí.");
  lineas.push(`📍 Retiro en ${site.salaVentas.replace(/^Sala de ventas:\s*/i, "")}, ${site.horarioRetiro}.`);
  const mensaje = lineas.join("\n");
  const archivo = `sabores-benechito-${ahora.toLocaleDateString("sv-SE", { timeZone: ZONA })}.txt`;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">🍧 Sabores y promos de la tienda</h1>
          <p className="text-sm text-slate-500">Marca lo que <b>hay hoy</b>. En la tienda lo agotado se ve tachado y no se puede elegir.</p>
        </div>
        <div className="flex gap-2">
          {pedidosHref && <Link href={pedidosHref} className="rounded-full bg-slate-800 px-4 py-2 text-sm font-bold text-white active:scale-95">📋 Pedidos</Link>}
          <a href="/tienda" target="_blank" rel="noopener noreferrer" className="rounded-full px-4 py-2 text-sm font-bold text-white active:scale-95" style={{ background: acento }}>🛒 Ver tienda</a>
        </div>
      </div>

      {/* Revisión diaria: desde las 9:00, todos los días */}
      <div className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 ${revisadoHoy ? "bg-green-50 ring-1 ring-green-200" : "bg-amber-50 ring-1 ring-amber-300"}`}>
        <p className={`text-sm ${revisadoHoy ? "text-green-800" : "text-amber-800"}`}>
          {revisadoHoy && empresa?.saboresRevisadosEn
            ? <>✅ <b>Sabores revisados hoy</b> a las {horaChile(empresa.saboresRevisadosEn)}{empresa.saboresRevisadosPor ? <> por {empresa.saboresRevisadosPor}</> : null}. Si algo se acaba o llega, márcalo de nuevo.</>
            : <>⏰ <b>Falta revisar los sabores de hoy.</b> Hazlo desde las 9:00: marca lo que hay y lo que no.</>}
        </p>
        <form action={marcarSaboresRevisados}>
          <button className={`rounded-full px-4 py-2 text-sm font-extrabold text-white active:scale-95 ${revisadoHoy ? "bg-green-600" : "bg-amber-500"}`}>
            {revisadoHoy ? "🔄 Revisé de nuevo" : "✅ Listo, revisé los sabores"}
          </button>
        </form>
      </div>

      {conSabores.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          No hay productos con sabores publicados en la tienda todavía.
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          {conSabores.map((p) => {
            const sabores = saboresDe(p);
            const noDisp = new Set(listaSabores(p.saboresNoDisp));
            const hay = sabores.filter((s) => !noDisp.has(s)).length;
            const nada = hay === 0;
            const todos = hay === sabores.length;
            return (
              <div key={p.id} className={`rounded-2xl border p-4 shadow-sm ${nada ? "border-red-200 bg-red-50/60" : "border-slate-200 bg-white"}`}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-slate-900">{p.nombre}</p>
                    <p className={`text-xs font-bold ${nada ? "text-red-600" : todos ? "text-green-700" : "text-amber-700"}`}>
                      {nada ? "✕ No queda nada hoy (no se puede pedir)" : todos ? `✓ Hay todos los sabores (${sabores.length})` : `Hay ${hay} de ${sabores.length} sabores`}
                    </p>
                  </div>
                  <form action={togglePermiteMixto}>
                    <input type="hidden" name="id" value={p.id} />
                    <button className={`rounded-lg px-2.5 py-1 text-xs font-bold ${p.permiteMixto ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-500"}`}>🎲 Al azar</button>
                  </form>
                </div>
                {/* Todo el producto de una vez: hay de todo, o no queda nada. Después se ajusta de a uno. */}
                <div className="mb-3 grid grid-cols-2 gap-2">
                  <form action={marcarTodosDisponibles}>
                    <input type="hidden" name="id" value={p.id} />
                    <button disabled={todos} className={`w-full rounded-xl py-2 text-sm font-extrabold transition active:scale-95 ${todos ? "bg-green-100 text-green-700 ring-2 ring-green-400" : "bg-white text-green-700 ring-1 ring-green-300"}`}>
                      ✓ Hay todos
                    </button>
                  </form>
                  <form action={marcarTodosAgotados}>
                    <input type="hidden" name="id" value={p.id} />
                    <button disabled={nada} className={`w-full rounded-xl py-2 text-sm font-extrabold transition active:scale-95 ${nada ? "bg-red-100 text-red-700 ring-2 ring-red-400" : "bg-white text-red-600 ring-1 ring-red-300"}`}>
                      ✕ No queda nada
                    </button>
                  </form>
                </div>
                {p.permiteMixto && (
                  <form action={guardarRecargoSabor} className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-purple-50 px-3 py-2 text-xs text-purple-800">
                    <input type="hidden" name="id" value={p.id} />
                    <span>🎲 Al azar: precio normal. Si el cliente elige el sabor, suma</span>
                    <input name="recargo" inputMode="numeric" defaultValue={p.recargoSabor} className="w-20 rounded-lg border border-purple-200 bg-white px-2 py-1 text-right font-bold" />
                    <span>pesos por unidad</span>
                    <button className="rounded-lg bg-purple-600 px-2.5 py-1 font-bold text-white active:scale-95">Guardar</button>
                  </form>
                )}
                <div className="flex flex-wrap gap-2">
                  {sabores.map((s) => {
                    const disp = !noDisp.has(s);
                    return (
                      <form key={s} action={toggleSaborDisponible}>
                        <input type="hidden" name="id" value={p.id} />
                        <input type="hidden" name="sabor" value={s} />
                        <button className={`rounded-full px-3 py-1.5 text-sm font-semibold transition active:scale-95 ${disp ? "bg-green-100 text-green-700 ring-1 ring-green-300" : "bg-slate-100 text-slate-400 line-through"}`}>
                          {disp ? "✓" : "✕"} {s}
                        </button>
                      </form>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {promos.length > 0 && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="font-extrabold text-slate-900">🎁 Promos y box</p>
          <p className="mb-3 text-sm text-slate-500">Con <b>Pronto</b> se ven en la tienda, pero no se pueden pedir. Actívalas cuando tengas el producto. Los sabores salen de lo que marcaste arriba.</p>
          <div className="space-y-2">
            {promos.map((p) => (
              <div key={p.id} className="rounded-xl bg-slate-50 px-3 py-2">
                <form action={toggleTiendaPronto} className="flex items-center justify-between gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <span className="text-sm font-semibold text-slate-800">{p.nombre}</span>
                  <button className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-95 ${p.tiendaPronto ? "bg-amber-100 text-amber-700" : "bg-green-600 text-white"}`}>
                    {p.tiendaPronto ? "⏳ Pronto · Activar" : "✓ Activa · Desactivar"}
                  </button>
                </form>
                <form action={guardarRecargoSabor} className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                  <input type="hidden" name="id" value={p.id} />
                  <span>Si el cliente elige sabores, suma</span>
                  <input name="recargo" inputMode="numeric" defaultValue={p.recargoSabor} className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-right font-bold text-slate-700" />
                  <span>pesos por box</span>
                  <button className="rounded-lg bg-slate-700 px-2 py-0.5 font-bold text-white active:scale-95">Guardar</button>
                </form>
              </div>
            ))}
          </div>
        </div>
      )}
      {conSabores.length > 0 && <MensajeSaboresHoy texto={mensaje} archivo={archivo} acento={acento} />}

      <p className="mt-4 text-[11px] text-slate-400">💡 Usa “Hay todos” o “No queda nada” para todo el producto de una vez, y después toca un sabor para marcarlo agotado (queda tachado) o volver a activarlo. Cambia al instante en la tienda online.</p>
      <Link href={volver.href} className="mt-3 inline-block text-sm font-semibold" style={{ color: acento }}>← {volver.label}</Link>
    </div>
  );
}
