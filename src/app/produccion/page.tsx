import Link from "next/link";
import { prisma } from "@/lib/prisma";
import ProduccionForm from "./ProduccionForm";
import HeladosProducidos from "./HeladosProducidos";
import { crearNotaProduccion } from "./actions";
import { LINEA_TUYYO_AGUA, UNICOS, esAguaDeRuta } from "@/lib/dominio/bodega-familias";
import { inicioDelDia } from "@/lib/dominio/empresa";
import { gananciasProduccion, resumenPorPersona, semanaDePago, pagoPorTurno, CLP, fmtU, NOMBRE_TURNO } from "@/lib/dominio/pago-produccion";
import TarjetaTurnoPago from "@/app/_shared/TarjetaTurnoPago";
import AvisoChecklistHoy from "@/app/_shared/AvisoChecklistHoy";

export const dynamic = "force-dynamic";

const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });

export default async function ProduccionHome({ searchParams }: { searchParams: Promise<{ ok?: string; u?: string; g?: string; n?: string }> }) {
  const { ok, u: uOk, g: gOk, n: nOk } = await searchParams;
  const unidadesOk = Number(uOk) || 0, ganadoOk = Number(gOk) || 0, personasOk = Math.max(1, Number(nOk) || 1);

  const bodega = await prisma.ubicacion.findFirst({ where: { tipo: "bodega" } });
  if (!bodega) {
    return (
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Producción</h1>
        <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          No hay una bodega configurada. Créala en el panel (Inventario → Ubicaciones).
        </p>
      </div>
    );
  }

  const hoy = await inicioDelDia();

  const empresa = await prisma.empresa.findFirst({ select: { pinesProduccion: true } });
  let pines: Record<string, string> = {};
  try { pines = empresa?.pinesProduccion ? JSON.parse(empresa.pinesProduccion) : {}; } catch { pines = {}; }

  const [registroHoy, saboresAll, equipoTratoRaw, recs] = await Promise.all([
    prisma.movimientoBodega.findMany({ where: { fecha: { gte: hoy }, zona: "produccion" }, orderBy: { fecha: "desc" }, take: 100 }),
    prisma.sabor.findMany({ where: { activo: true }, select: { nombre: true, linea: true }, orderBy: { nombre: "asc" } }),
    prisma.trabajador.findMany({
      // Tablet compartido: cualquier trabajador de producción puede registrar su producción por su nombre.
      where: { activo: true, cargo: { in: ["operario", "otro"] } },
      select: { id: true, nombre: true },
      orderBy: { nombre: "asc" },
    }),
    prisma.recomendacionProduccion.findMany({ where: { activo: true }, orderBy: { createdAt: "desc" }, take: 40 }),
  ]);

  const saboresPorLinea: Record<string, string[]> = {};
  for (const s of saboresAll) (saboresPorLinea[s.linea] ??= []).push(s.nombre);
  const saboresProd: Record<string, string[]> = {};
  for (const l of ["tuyyo", "tuyyo_agua", "paletas", "cremas", "paletas_premium", "postres_500", "cassatas", "trufas", "cuchufli"]) {
    const alias = l === "trufas" ? ["trufas", "trufa"] : [l];
    saboresProd[l] = [...new Set(alias.flatMap((a) => saboresPorLinea[a] ?? []))];
  }
  // Recomendaciones de la central por producto (más las de "todos" bajo la clave __todas__).
  const recomendaciones: Record<string, string[]> = {};
  for (const r of recs) (recomendaciones[r.linea ?? "__todas__"] ??= []).push(r.texto);
  const equipoTrato = equipoTratoRaw.map((t) => ({ id: t.id, nombre: t.nombre }));
  const totalHoy = registroHoy.reduce((s, m) => s + m.cantidad, 0);

  // Helados que fabrica producción (sin reventa ni "solo local"), para registrar producción + pago.
  const heladosProd = (await prisma.producto.findMany({
    where: { activo: true, tipo: "propio", soloLocal: false, OR: [{ categoria: "Helados" }, { linea: "helado" }] },
    orderBy: { nombre: "asc" }, select: { id: true, nombre: true, seccion: true },
  })).filter((p) => !esAguaDeRuta(p));
  // El Tú y Yo de agua se anota solo cuando su producto existe: si no, Bodega no tendría dónde recibirlo.
  const hayTuyyoAgua = await prisma.producto.findFirst({ where: { sku: UNICOS.agua.sku, activo: true }, select: { id: true } });
  // Nota obligatoria de lunes a viernes: ¿ya anotaron lo del día?
  const diaSemana = new Date().getDay(); // 0 dom … 6 sáb
  const notaHoy = await prisma.nota.findFirst({ where: { area: "produccion", createdAt: { gte: hoy } }, select: { id: true } });
  const faltaNota = diaSemana >= 1 && diaSemana <= 5 && !notaHoy;
  // Lo ganado HOY y en la SEMANA de pago (sábado a viernes), por persona.
  const medianoche = new Date(); medianoche.setHours(0, 0, 0, 0);
  const semana = semanaDePago(new Date());
  const lineasSemana = await gananciasProduccion(semana.desde, semana.hasta);
  const ganadoSemana = resumenPorPersona(lineasSemana);
  const claveHoy = `${medianoche.getFullYear()}-${String(medianoche.getMonth() + 1).padStart(2, "0")}-${String(medianoche.getDate()).padStart(2, "0")}`;
  const viernesTxt = semana.viernes.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "short" });
  // Hoy POR TURNO: lo fabricado y el pago de cada turno (día + turno + lugar).
  const finHoy = new Date(medianoche); finHoy.setDate(medianoche.getDate() + 1);
  const turnosHoy = await pagoPorTurno(medianoche, finHoy);
  const pagoHoy = turnosHoy.reduce((s, t) => s + t.monto, 0);
  const unidadesTurnosHoy = turnosHoy.reduce((s, t) => s + t.unidades, 0);
  // Registro diario: qué turno ya anotó lo fabricado hoy (1er, 2do y 3er turno).
  const anotadoPorTurno = ["1", "2", "3"].map((n) => ({
    n, nombre: NOMBRE_TURNO[n], unidades: turnosHoy.filter((t) => t.turno === n).reduce((s, t) => s + t.unidades, 0),
  }));
  const nadaAnotadoHoy = diaSemana >= 1 && diaSemana <= 6 && unidadesTurnosHoy === 0;
  // Suma de la semana (sábado a viernes): lo fabricado y el pago.
  const pagoSemana = ganadoSemana.reduce((s, p) => s + p.monto, 0);
  const unidadesSemana = ganadoSemana.reduce((s, p) => s + p.unidades, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">🏭 Producción</h1>
        <p className="text-xs text-slate-500">Anota el reporte del turno. Simple y rápido.</p>
      </div>

      {/* Check-in de entrada de cada trabajador (lavado de manos, implementos, aseo) */}
      <AvisoChecklistHoy area="produccion" />

      {/* Nota OBLIGATORIA de lunes a viernes: qué se hizo en el día */}
      {faltaNota && (
        <section className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 shadow-sm">
          <p className="text-sm font-extrabold text-amber-800">📝 Falta anotar lo del día</p>
          <p className="mb-2 text-[11px] text-amber-700">De lunes a viernes hay que dejar la nota del día (qué se hizo, novedades…).</p>
          <form action={crearNotaProduccion} className="flex gap-2">
            <input name="texto" required placeholder="Ej: 1er turno Villamora, 3.000 Tú y Yo, sin novedades" className="min-w-0 flex-1 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm" />
            <button className="shrink-0 rounded-lg bg-amber-600 px-4 py-2 text-sm font-extrabold text-white active:brightness-95">Guardar</button>
          </form>
        </section>
      )}

      {/* Registro diario: aviso grande si hoy nadie ha anotado lo fabricado, y qué turno ya anotó */}
      <section className={nadaAnotadoHoy ? "rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 shadow-sm" : "rounded-2xl border border-slate-200 bg-white p-3 shadow-sm"}>
        {nadaAnotadoHoy ? (
          <>
            <p className="text-base font-extrabold text-amber-800">⚠️ Hoy todavía no se anota lo fabricado</p>
            <p className="mt-1 text-xs text-amber-700">Antes de irse, cada turno anota aquí abajo lo que hizo: producto, sabor, cantidad y quiénes trabajaron. Así se actualiza solo el stock y el pago.</p>
          </>
        ) : (
          <p className="text-xs font-extrabold text-slate-700">📋 Lo anotado hoy</p>
        )}
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          {anotadoPorTurno.map((t) => (
            <div key={t.n} className={t.unidades > 0 ? "rounded-lg bg-emerald-100 px-2 py-1.5 text-emerald-800" : "rounded-lg bg-slate-100 px-2 py-1.5 text-slate-500"}>
              <p className="text-[11px] font-bold">{t.nombre}</p>
              <p className="text-xs font-extrabold">{t.unidades > 0 ? `✓ ${fmtU(t.unidades)} u.` : "Sin anotar"}</p>
            </div>
          ))}
        </div>
      </section>

      <Link href="/produccion/mantenimiento" className="flex items-center gap-3 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 px-4 py-3 text-amber-950 shadow-sm active:opacity-90">
        <span className="text-2xl">🐝</span>
        <span className="min-w-0">
          <span className="block text-sm font-extrabold">Socio Benechito · Mantenimiento</span>
          <span className="block text-[11px] font-semibold leading-tight">Pendientes, mejoras y recordatorios. Anota lo que falta.</span>
        </span>
      </Link>

      <div className="grid grid-cols-2 gap-2">
        <Link href="/produccion/checklist" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 shadow-sm active:bg-slate-50">
          🧼 Higiene y BPM
        </Link>
        <Link href="/produccion/bitacora" className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 shadow-sm active:bg-slate-50">
          📓 Bitácora
        </Link>
        <Link href="/produccion/notas" className="col-span-2 flex items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2.5 text-sm font-bold text-teal-700 active:bg-teal-100">
          📔 Mis notas (recordatorios privados)
        </Link>
      </div>

      {ok && (
        <div className="rounded-xl bg-green-100 px-4 py-3 text-center text-sm font-bold text-green-700">
          <p>✓ Guardado. ¡Gracias! Toca otro producto para seguir.</p>
          {unidadesOk > 0 && ganadoOk > 0 && (
            <p className="mt-1 text-base font-extrabold text-green-800">
              💵 {unidadesOk} u. = {CLP(ganadoOk)}{personasOk > 1 ? ` · ${CLP(ganadoOk / personasOk)} cada uno` : ""}
            </p>
          )}
        </div>
      )}

      {/* Reporte por producto (elige → ventana del producto → guarda → ← Volver) */}
      <ProduccionForm saboresPorLinea={saboresProd} equipo={equipoTrato} recomendaciones={recomendaciones} pines={pines} ocultas={hayTuyyoAgua ? [] : [LINEA_TUYYO_AGUA]} />

      {/* Helados producidos (para el pago por producción) */}
      {heladosProd.length > 0 && (
        <details className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
          <summary className="cursor-pointer text-sm font-extrabold text-emerald-800">🍦 Helados producidos (turno)</summary>
          <p className="mb-2 mt-1 text-[11px] text-emerald-700/80">Cuántos helados hizo el turno: alimenta el pago por producción.</p>
          <HeladosProducidos productos={heladosProd} />
        </details>
      )}

      {/* Pago por producción */}
      <Link href="/produccion/pagos" className="flex items-center justify-between rounded-2xl bg-emerald-600 px-4 py-4 text-white shadow active:brightness-110">
        <span className="min-w-0">
          <span className="block text-sm font-extrabold">💵 Pago por producción</span>
          <span className="block text-[11px] font-semibold text-emerald-100">Por turno y por día · suma de la semana para el viernes</span>
        </span>
        <span className="text-xl">›</span>
      </Link>

      {/* Hoy por turno: lo fabricado y el pago de cada turno */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">🧾 Hoy por turno</h2>
          {turnosHoy.length > 0 && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
              {fmtU(unidadesTurnosHoy)} u. · {CLP(pagoHoy)}
            </span>
          )}
        </div>
        {turnosHoy.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-500 shadow-sm">
            {totalHoy > 0 ? `Hoy van ${totalHoy} u. registradas, sin turnos de fabricación todavía.` : "Aún no registras producción hoy."}
          </p>
        ) : (
          turnosHoy.map((t) => <TarjetaTurnoPago key={t.clave} t={t} />)
        )}
      </section>

      {/* Semana de pago (sábado a viernes): lo fabricado y el pago, por persona */}
      {ganadoSemana.length > 0 && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
          <h2 className="text-sm font-extrabold text-emerald-900">💵 Pago por lo fabricado · semana</h2>
          <p className="mb-2 text-[11px] text-emerald-700/80">De sábado a viernes. Se paga el {viernesTxt}.</p>
          <div className="mb-2 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-lg bg-white px-2 py-2">
              <p className="text-base font-extrabold tabular-nums text-slate-900">{fmtU(unidadesSemana)} u.</p>
              <p className="text-[10px] font-bold uppercase text-slate-400">Fabricado</p>
            </div>
            <div className="rounded-lg bg-emerald-600 px-2 py-2 text-white">
              <p className="text-base font-extrabold tabular-nums">{CLP(pagoSemana)}</p>
              <p className="text-[10px] font-bold uppercase text-emerald-100">Pago de la semana</p>
            </div>
          </div>
          <ul className="space-y-1.5 text-sm">
            {ganadoSemana.map((p) => {
              const hoyP = p.porDia.get(claveHoy);
              return (
                <li key={p.persona} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2">
                  <span className="min-w-0 truncate font-semibold text-slate-800">👤 {p.persona}</span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xs font-bold text-slate-500">Hoy {hoyP ? `${fmtU(hoyP.unidades)} u. · ${CLP(hoyP.monto)}` : "—"}</span>
                    <span className="block font-extrabold text-emerald-700">Semana {fmtU(p.unidades)} u. · {CLP(p.monto)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Calendario / registro por día, semana y mes (quién fabricó cuántos) */}
      <Link href="/produccion/registro" className="flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-4 text-white shadow active:brightness-110">
        <span className="min-w-0">
          <span className="block text-sm font-extrabold">📅 Registro / calendario</span>
          <span className="block text-[11px] font-semibold text-slate-300">Por día, semana y mes · quién fabricó cuántos</span>
        </span>
        <span className="text-xl">›</span>
      </Link>
    </div>
  );
}
