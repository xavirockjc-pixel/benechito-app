import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { usuarioActual } from "@/lib/auth";
import { ESTADOS_CERRADOS, fmtCLP } from "@/lib/dominio/pedidos";
import { rutaDeComuna } from "@/lib/dominio/sectores";
import { pedidosSinConfirmar } from "@/lib/dominio/pedidos-vendedor";
import { normalizarTelefono } from "@/lib/whatsapp";
import { CHECKLIST_VEHICULO, estadoRevisionColor, estadoRevisionLabel } from "@/lib/dominio/vehiculo";
import MiUbicacion from "./MiUbicacion";
import CatalogoVenta from "./CatalogoVenta";

export const dynamic = "force-dynamic";

const PENDIENTE = ["pendiente", "parcial", "vencido"];
const fmtDia = (d: Date) => new Date(d).toLocaleDateString("es-CL", { day: "2-digit", month: "short" });
const saldoDe = (ventas: { total: unknown; pagos: { monto: unknown }[] }[]) =>
  ventas.reduce((s, v) => s + (Number(v.total) - v.pagos.reduce((a, p) => a + Number(p.monto), 0)), 0);

export default async function VendedorHome({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sector?: string; vista?: string; vendido?: string; t?: string; zona?: string }>;
}) {
  const sp = await searchParams;
  const busca = (sp.q ?? "").trim();
  const sector = (sp.sector ?? "").trim();
  const vista = sp.vista === "todos" ? "todos" : "dia";
  const filtrando = !!busca || !!sector || vista === "todos";
  // Inicio = Resumen de la ruta. Pestañas: resumen (por defecto) | cat | dia.
  const tab = sp.t === "cat" ? "cat" : sp.t === "dia" ? "dia" : "resumen";
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);

  // Pestañas del inicio.
  const Tabs = (
    <div className="mb-4 grid grid-cols-3 gap-2">
      <Link href="/vendedor" className={tabCls(tab === "resumen")}>🏠 Resumen</Link>
      <Link href="/vendedor?t=cat" className={tabCls(tab === "cat")}>🛍️ Catálogo</Link>
      <Link href="/vendedor?t=dia" className={tabCls(tab === "dia")}>📋 Clientes</Link>
    </div>
  );

  // ================= RESUMEN (inicio) =================
  if (tab === "resumen") {
    const u = await usuarioActual();
    const usuarioRow = u?.sub ? await prisma.usuario.findUnique({ where: { id: u.sub }, select: { vehiculoId: true, nombre: true } }) : null;
    const vehiculoId = usuarioRow?.vehiculoId ?? null;

    // Pedidos por entregar: aviso para no saltárselos (atrasados / hoy).
    const finHoy = new Date(hoy); finHoy.setDate(finHoy.getDate() + 1);
    const [ultimaRevision, repHoy, repAtras, pendientesTotal, facturasPend, preventaResp] = await Promise.all([
      prisma.revisionVehiculo.findFirst({ where: vehiculoId ? { vehiculoId } : {}, orderBy: { fecha: "desc" } }),
      prisma.pedidoReparto.count({ where: { estado: { in: ["pendiente", "en_ruta"] }, fecha: { gte: hoy, lt: finHoy } } }),
      prisma.pedidoReparto.count({ where: { estado: { in: ["pendiente", "en_ruta"] }, fecha: { lt: hoy } } }),
      // Los anotados y los de la página que van con reparto: los mismos que muestra Pedidos online.
      pedidosSinConfirmar().then((p) => p.abiertos),
      prisma.documentoVenta.count({ where: { tipo: "factura", estado: "pendiente", venta: { is: { facturada: false } } } }),
      // Respuestas de preventa sin atender (el cliente pidió o dijo que pasa).
      prisma.preventa.count({ where: { atendida: false, estado: { notIn: ["enviada", "sin_respuesta"] } } }),
    ]);

    // Km del día y estado del chequeo (desde la última revisión del vehículo).
    const revHoy = ultimaRevision ? new Date(ultimaRevision.fecha) >= hoy : false;
    const kmRecorrido = ultimaRevision && ultimaRevision.kmEntrada > ultimaRevision.kmSalida
      ? ultimaRevision.kmEntrada - ultimaRevision.kmSalida : null;
    const orden: Record<string, number> = { malo: 2, revisar: 1, ok: 0 };
    let peor = "ok";
    if (ultimaRevision) {
      for (const it of CHECKLIST_VEHICULO) {
        const e = (ultimaRevision as unknown as Record<string, string>)[it.campo] ?? "ok";
        if ((orden[e] ?? 0) > (orden[peor] ?? 0)) peor = e;
      }
    }

    const avisoPend = repAtras > 0 || repHoy > 0
      ? `🔔 ${[repAtras > 0 ? `${repAtras} atrasado${repAtras > 1 ? "s" : ""}` : "", repHoy > 0 ? `${repHoy} para hoy` : ""].filter(Boolean).join(" y ")} sin entregar — revísalos`
      : null;

    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">Hola{usuarioRow?.nombre ? `, ${usuarioRow.nombre.split(" ")[0]}` : ""} 👋</h1>
          <p className="text-xs text-slate-500">Tu día · {new Date().toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" })}</p>
        </div>

        <MiUbicacion />
        {sp.vendido && <p className="rounded-xl bg-green-100 px-4 py-3 text-center text-sm font-bold text-green-700">✓ Venta registrada</p>}
        {avisoPend && (
          <Link href="/vendedor/pedidos-online" className="block rounded-xl bg-rose-600 px-4 py-3 text-center text-sm font-extrabold text-white shadow active:scale-95">
            {avisoPend} →
          </Link>
        )}
        {preventaResp > 0 && (
          <Link href="/vendedor/preventa" className="block rounded-xl bg-[#0f766e] px-4 py-3 text-center text-sm font-extrabold text-white shadow active:scale-95">
            📬 {preventaResp} cliente{preventaResp > 1 ? "s" : ""} respondió{preventaResp > 1 ? "eron" : ""} la preventa →
          </Link>
        )}
        {Tabs}

        {/* Vehículo: km del día + chequeo */}
        <div className="grid grid-cols-2 gap-3">
          <Link href="/vendedor/vehiculo" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm active:bg-slate-50">
            <p className="text-2xl font-extrabold text-slate-900">{kmRecorrido != null ? `${kmRecorrido}` : "—"} <span className="text-sm font-bold text-slate-400">km</span></p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Recorrido {kmRecorrido != null ? "(última salida)" : ""}</p>
            {kmRecorrido == null && ultimaRevision && ultimaRevision.kmSalida > 0 && <p className="mt-0.5 text-xs text-slate-500">Salida: {ultimaRevision.kmSalida} km</p>}
          </Link>
          <Link href="/vendedor/vehiculo" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm active:bg-slate-50">
            <p className="flex items-center gap-1.5 text-base font-extrabold" style={{ color: revHoy ? estadoRevisionColor[peor] : "#dc2626" }}>
              {revHoy ? (peor === "ok" ? "✅ Todo OK" : `⚠️ ${estadoRevisionLabel[peor]}`) : "🚗 Pendiente"}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Chequeo del vehículo</p>
            <p className="mt-0.5 text-xs text-[#1479c4]">{revHoy ? "Ver revisión ›" : "Revisar antes de salir ›"}</p>
          </Link>
        </div>

        {/* Acciones rápidas */}
        <div className="grid grid-cols-2 gap-2">
          <AccionRapida href="/vendedor/venta-rapida" icon="🛒" label="Vender / Facturar" color="#1479c4" />
          <AccionRapida href="/vendedor/venta-mano" icon="✍️" label="Venta a mano" color="#7c3aed" />
          <AccionRapida href="/vendedor/pedidos-online" icon="🛍️" label={`Pedidos online${pendientesTotal > 0 ? ` (${pendientesTotal})` : ""}`} color="#0891b2" />
          <AccionRapida href="/vendedor/nuevo" icon="➕" label="Cliente nuevo" color="#0f766e" />
          <AccionRapida href="/vendedor/camion" icon="📦" label="Cargar camión" color="#b45309" />
          <AccionRapida href="/vendedor/notas" icon="📔" label="Mis notas" color="#7c3aed" />
        </div>

        {/* Por facturar: ventas que esperan su factura (modo manual) */}
        {facturasPend > 0 && (
          <Link href="/vendedor/facturar" className="block rounded-2xl bg-[#0891b2] py-4 text-center text-base font-extrabold text-white shadow active:brightness-110">
            🧾 Por facturar ({facturasPend}) →
          </Link>
        )}

        {/* Rendir cuentas: cuadre de dinero y mercadería del día */}
        <Link href="/vendedor/cierre" className="block rounded-2xl bg-slate-900 py-4 text-center text-base font-extrabold text-white shadow active:brightness-110">
          🧾 Rendir cuentas
        </Link>
      </div>
    );
  }

  // ================= CATÁLOGO =================
  if (tab === "cat") {
    return (
      <div>
        <div className="mb-3"><MiUbicacion /></div>
        {sp.vendido && <p className="mb-3 rounded-xl bg-green-100 px-4 py-3 text-center text-sm font-bold text-green-700">✓ Venta registrada</p>}
        {Tabs}
        <h1 className="mb-2 text-lg font-extrabold text-slate-900">🛍️ Catálogo</h1>
        <p className="mb-2 text-xs text-slate-500">Elige la zona para ver los precios del sector, muéstralo al cliente y cierra la venta.</p>
        {(() => {
          const ZONAS = [{ z: "coronel_lota", l: "📍 Coronel · Lota" }, { z: "metropolitano", l: "📍 San Pedro · Conce" }, { z: "los_angeles", l: "📍 Sta. Juana · L. Ángeles" }];
          const zonaSel = ZONAS.some((x) => x.z === sp.zona) ? sp.zona! : "coronel_lota";
          return (
            <>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {ZONAS.map((x) => (
                  <Link key={x.z} href={`/vendedor?t=cat&zona=${x.z}`} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${zonaSel === x.z ? "border-[#1479c4] bg-blue-50 text-[#1479c4]" : "border-slate-200 bg-white text-slate-500"}`}>{x.l}</Link>
                ))}
              </div>
              <CatalogoVenta zona={zonaSel} />
            </>
          );
        })()}
      </div>
    );
  }

  // RUTAS para el filtro rápido: agrupa las comunas que se recorren juntas
  // (San Pedro de la Paz = San Pedro; Lota Alto = Lota; etc.). Un chip por ruta.
  const comunasRaw = await prisma.negocio.groupBy({ by: ["comuna"], _count: true });
  const rutasPresentes = new Map<string, string>(); // clave -> label
  for (const row of comunasRaw) {
    const r = rutaDeComuna(row.comuna);
    if (r.clave) rutasPresentes.set(r.clave, r.label);
  }
  const rutas = [...rutasPresentes.entries()]
    .map(([clave, label]) => ({ clave, label }))
    .sort((a, b) => a.label.localeCompare(b.label, "es"));
  // Etiqueta de la ruta seleccionada (para el encabezado).
  const sectorLabel = sector ? (rutasPresentes.get(sector) ?? sector) : "";

  // Agendados ONLINE de esta zona: pedidos de reparto (particulares/agendas que
  // NO están en la ruta fija) cuyo sector cae en la ruta elegida. Se muestran
  // junto a los clientes de la ruta para no saltárselos.
  const agendadosZona = sector
    ? (await prisma.pedidoReparto.findMany({
        where: { estado: { in: ["pendiente", "en_ruta"] } },
        orderBy: [{ fecha: "asc" }, { orden: "asc" }], take: 150,
      })).filter((p) => p.sector && rutaDeComuna(p.sector).clave === sector)
    : [];

  // ---- Modo filtro/todos: lista de clientes ----
  // Busca por nombre del negocio, contacto, comuna/sector o TELÉFONO (normalizado,
  // para encontrar al cliente cuando llega un comprobante de un número no agendado).
  const digits = busca.replace(/\D/g, "");
  const incluirVentas = { ventas: { where: { estadoPago: { in: PENDIENTE } }, select: { total: true, pagos: { select: { monto: true } } } } } as const;
  const lista = filtrando
    ? await (async () => {
        const base = await prisma.negocio.findMany({
          where: busca ? { OR: [
            { nombreNegocio: { contains: busca, mode: "insensitive" } },
            { nombreContacto: { contains: busca, mode: "insensitive" } },
            { comuna: { contains: busca, mode: "insensitive" } },
            { sector: { contains: busca, mode: "insensitive" } },
            ...(digits.length >= 3 ? [{ whatsapp: { contains: digits } }] : []),
          ] } : {},
          orderBy: [{ comuna: "asc" }, { nombreNegocio: "asc" }],
          take: 600,
          include: incluirVentas,
        });
        let merged = base;
        // Si el número viene con espacios/+ y el contains no calzó, comparo por los
        // últimos 8 dígitos ya normalizados.
        if (digits.length >= 7) {
          const tail = digits.slice(-8);
          const conTel = await prisma.negocio.findMany({ where: { whatsapp: { not: "" } }, take: 3000, include: incluirVentas });
          const ids = new Set(base.map((b) => b.id));
          const extra = conTel.filter((c) => !ids.has(c.id) && normalizarTelefono(c.whatsapp).includes(tail));
          merged = [...extra, ...base]; // los que calzan por teléfono, primero
        }
        return merged.filter((c) => !sector || rutaDeComuna(c.comuna).clave === sector);
      })()
    : [];

  // ---- Vista del día ----
  const [porCobrarRaw, pedidosPend, porVisitar] = filtrando
    ? [[], [], []]
    : await Promise.all([
        prisma.negocio.findMany({
          where: { ventas: { some: { estadoPago: { in: PENDIENTE } } } },
          include: { ventas: { where: { estadoPago: { in: PENDIENTE } }, select: { total: true, pagos: { select: { monto: true } } } } },
          take: 80,
        }),
        prisma.pedido.findMany({
          where: { estado: { notIn: ESTADOS_CERRADOS } },
          include: { negocio: { select: { id: true, nombreNegocio: true, comuna: true } } },
          orderBy: { createdAt: "asc" }, take: 60,
        }),
        prisma.negocio.findMany({
          where: { estado: { not: "inactivo" }, proximaReposicion: { lte: hoy } },
          select: { id: true, nombreNegocio: true, comuna: true, proximaReposicion: true },
          orderBy: { proximaReposicion: "asc" }, take: 60,
        }),
      ]);

  const porCobrar = porCobrarRaw
    .map((c) => ({ id: c.id, nombre: c.nombreNegocio, comuna: c.comuna, saldo: saldoDe(c.ventas) }))
    .filter((c) => c.saldo > 0).sort((a, b) => b.saldo - a.saldo);
  const deben = new Set(porCobrar.map((c) => c.id));

  const vistos = new Set<string>();
  const conPedido = pedidosPend.filter((p) => (vistos.has(p.negocioId) ? false : (vistos.add(p.negocioId), true)));
  // Por visitar: ocultar a los que deben (ya salen en "Por cobrar").
  const visitar = porVisitar.filter((c) => !deben.has(c.id));
  const nada = !filtrando && porCobrar.length === 0 && conPedido.length === 0 && visitar.length === 0;

  const qs = (patch: { q?: string; sector?: string; vista?: string }) => {
    const m = { q: busca, sector, vista, ...patch };
    const p = new URLSearchParams();
    p.set("t", "dia");
    if (m.q) p.set("q", m.q);
    if (m.sector) p.set("sector", m.sector);
    if (m.vista && m.vista !== "dia") p.set("vista", m.vista);
    return `/vendedor?${p.toString()}`;
  };

  return (
    <div>
      <div className="mb-3"><MiUbicacion /></div>
      {sp.vendido && <p className="mb-3 rounded-xl bg-green-100 px-4 py-3 text-center text-sm font-bold text-green-700">✓ Venta registrada</p>}
      {Tabs}

      {/* Buscador (por cliente o sector/ruta) + mensaje masivo */}
      <form className="flex gap-2">
        <input type="hidden" name="t" value="dia" />
        <input name="q" defaultValue={busca} placeholder="🔎 Nombre, teléfono o sector…" className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-800 outline-none focus:border-[#1479c4]" />
        {sector && <input type="hidden" name="sector" value={sector} />}
        <button className="rounded-xl bg-[#1479c4] px-4 font-bold text-white">Ir</button>
      </form>

      <div className="grid grid-cols-2 gap-2">
        <Link href="/vendedor/difundir" className="flex items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#1479c4] py-2.5 text-xs font-extrabold text-[#1479c4] active:bg-blue-50">
          📢 Mensaje masivo
        </Link>
        <Link href="/vendedor/preventa" className="flex items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#0891b2] py-2.5 text-xs font-extrabold text-[#0891b2] active:bg-cyan-50">
          📅 Preventa por ruta
        </Link>
      </div>
      <Link href="/vendedor/armar-ruta" className="mt-2 flex items-center justify-center gap-1 rounded-xl border-2 border-dashed border-[#0f766e] py-2.5 text-xs font-extrabold text-[#0f766e] active:bg-emerald-50">
        🧭 Armar ruta del día (por ubicación)
      </Link>

      {/* Filtro por SECTOR + Ver todos */}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Link href={qs({ vista: "todos", sector: "" })} className={`rounded-full border px-2.5 py-1 text-xs font-bold ${vista === "todos" && !sector ? "border-[#1479c4] bg-blue-50 text-[#1479c4]" : "border-slate-200 bg-white text-slate-500"}`}>👥 Todos</Link>
        {rutas.map((r) => (
          <Link key={r.clave} href={qs({ sector: sector === r.clave ? "" : r.clave, vista: "todos" })} className={`rounded-full border px-2.5 py-1 text-xs font-bold ${sector === r.clave ? "border-[#1479c4] bg-blue-50 text-[#1479c4]" : "border-slate-200 bg-white text-slate-500"}`}>📍 {r.label}</Link>
        ))}
        {filtrando && <Link href="/vendedor?t=dia" className="rounded-full px-2.5 py-1 text-xs font-bold text-slate-400">✕ Ver del día</Link>}
      </div>

      {filtrando ? (
        /* ---- Lista de clientes (todos / por sector / búsqueda) ---- */
        <div className="mt-4 space-y-2">
          {/* Agendados online de esta zona (particulares que no están en la ruta fija) */}
          {sector && agendadosZona.length > 0 && (
            <div className="rounded-2xl border border-cyan-200 bg-cyan-50/60 p-3">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-[#0891b2]">📬 Agendados online · {sectorLabel} <span className="text-cyan-500">({agendadosZona.length})</span></h2>
                <Link href="/vendedor/pedidos-online" className="text-xs font-bold text-[#0891b2]">Ver todos ›</Link>
              </div>
              <p className="mb-2 text-[11px] text-cyan-700">Particulares/agendas de esta zona que no están en la ruta fija. Inclúyelos en tu día.</p>
              <ul className="space-y-1.5">
                {agendadosZona.map((p) => {
                  const dest = p.lat != null && p.lng != null ? `${p.lat},${p.lng}` : null;
                  return (
                    <li key={p.id} className="rounded-xl border border-cyan-100 bg-white p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-bold text-slate-900">{p.cliente || "Cliente"}{p.estado === "en_ruta" ? " · 🚚 en ruta" : ""}</span>
                          <span className="block truncate text-xs text-slate-500">{p.pedido}{p.monto ? ` · ${fmtCLP(Number(p.monto))}` : ""} · {fmtDia(p.fecha)}</span>
                        </span>
                      </div>
                      <div className="mt-1.5 flex gap-2">
                        {p.telefono && <a href={`https://wa.me/${p.telefono.replace(/\D/g, "")}`} target="_blank" rel="noreferrer" className="flex-1 rounded-lg bg-green-600 py-1.5 text-center text-xs font-bold text-white">💬 WhatsApp</a>}
                        {(dest || p.mapsUrl) && <a href={dest ? `https://www.google.com/maps/dir/?api=1&destination=${dest}` : p.mapsUrl!} target="_blank" rel="noreferrer" className="flex-1 rounded-lg bg-[#1479c4] py-1.5 text-center text-xs font-bold text-white">🗺️ Cómo llegar</a>}
                        <Link href="/vendedor/pedidos-online" className="flex-1 rounded-lg bg-slate-100 py-1.5 text-center text-xs font-bold text-slate-600">Atender</Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">
            {sector ? `📍 ${sectorLabel}` : busca ? "Resultados" : "👥 Todos los clientes"} <span className="text-slate-400">({lista.length})</span>
          </h2>
          {lista.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
              <p className="text-sm text-slate-500">Ningún cliente con ese nombre o teléfono.</p>
              <Link href={`/vendedor/nuevo?${busca ? (digits.length >= 7 ? `tel=${encodeURIComponent(busca)}` : `nombre=${encodeURIComponent(busca)}`) : ""}`}
                className="mt-3 inline-block rounded-xl bg-[#1479c4] px-4 py-2.5 text-sm font-extrabold text-white active:brightness-95">➕ Agregar este cliente</Link>
            </div>
          )}
          {lista.map((c) => {
            const saldo = saldoDe(c.ventas);
            const esProspecto = c.tipoCliente === "prospecto";
            const wa = (c.whatsapp || "").replace(/\D/g, "");
            return (
              <div key={c.id} className={`rounded-xl border bg-white p-3 shadow-sm ${esProspecto ? "border-l-4 border-l-amber-400 border-amber-200" : "border-slate-200"}`}>
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/vendedor/cliente/${c.id}`} className="min-w-0 flex-1">
                    <p className="truncate font-bold text-slate-900">{esProspecto && <span className="mr-1 text-amber-500">●</span>}{c.nombreNegocio}</p>
                    <p className="truncate text-xs text-slate-500">
                      {c.nombreContacto ? `${c.nombreContacto} · ` : ""}{c.comuna || "—"}{c.whatsapp ? ` · 📱 ${c.whatsapp}` : " · sin WhatsApp"}
                    </p>
                  </Link>
                  {saldo > 0 ? <span className="shrink-0 rounded-lg bg-red-100 px-2 py-1 text-xs font-bold text-red-700">Debe {fmtCLP(saldo)}</span>
                    : esProspecto ? <span className="shrink-0 rounded-lg bg-amber-100 px-2 py-1 text-xs font-bold text-amber-700">Prospecto</span> : null}
                </div>
                <div className="mt-2 flex gap-2">
                  {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="flex-1 rounded-lg bg-green-600 py-2 text-center text-xs font-bold text-white">💬 WhatsApp</a>}
                  {c.latitud != null && c.longitud != null
                    ? <a href={`https://www.google.com/maps/dir/?api=1&destination=${c.latitud},${c.longitud}`} target="_blank" rel="noreferrer" className="flex-1 rounded-lg bg-[#1479c4] py-2 text-center text-xs font-bold text-white">🗺️ Cómo llegar</a>
                    : <span className="flex-1 rounded-lg bg-slate-100 py-2 text-center text-xs font-semibold text-slate-400">sin ubicación</span>}
                  <Link href={`/vendedor/cliente/${c.id}`} className="flex-1 rounded-lg bg-slate-100 py-2 text-center text-xs font-bold text-slate-600">Ver / vender</Link>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ---- Vista del día ---- */
        <div className="mt-4 space-y-5">
          {nada && <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">🎉 Nada urgente hoy. Usa 👥 Todos o el buscador, o toca Venta rápida.</p>}

          {conPedido.length > 0 && (
            <Grupo titulo="🧾 Con pedido pendiente" color="#1479c4">
              {conPedido.map((p) => <Fila key={p.id} id={p.negocioId} nombre={p.negocio.nombreNegocio} sub={p.negocio.comuna || "—"} badge={<span className="rounded-lg bg-sky-100 px-2 py-1 text-xs font-bold text-sky-700">Pedido</span>} />)}
            </Grupo>
          )}
          {porCobrar.length > 0 && (
            <Grupo titulo="💰 Quién debe (por cobrar)" color="#e23b2c">
              {porCobrar.map((c) => <Fila key={c.id} id={c.id} nombre={c.nombre} sub={c.comuna || "—"} badge={<span className="rounded-lg bg-red-100 px-2 py-1 text-xs font-bold text-red-700">Debe {fmtCLP(c.saldo)}</span>} />)}
            </Grupo>
          )}
          {visitar.length > 0 && (
            <Grupo titulo="🔁 Por visitar / reponer" color="#f28a1e">
              {visitar.map((c) => <Fila key={c.id} id={c.id} nombre={c.nombreNegocio} sub={c.comuna || "—"} badge={c.proximaReposicion ? <span className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-bold text-amber-700">📅 {fmtDia(c.proximaReposicion)}</span> : null} />)}
            </Grupo>
          )}
        </div>
      )}
    </div>
  );
}

function tabCls(activo: boolean) {
  return `rounded-xl py-2.5 text-center text-sm font-extrabold ${activo ? "bg-[#1479c4] text-white shadow" : "border border-slate-200 bg-white text-slate-500"}`;
}

function AccionRapida({ href, icon, label, color }: { href: string; icon: string; label: string; color: string }) {
  return (
    <Link href={href} className="flex flex-col items-center gap-1 rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm active:scale-95">
      <span className="grid h-11 w-11 place-items-center rounded-xl text-xl" style={{ background: `${color}18` }}>{icon}</span>
      <span className="text-xs font-bold text-slate-700">{label}</span>
    </Link>
  );
}

function Grupo({ titulo, color, children }: { titulo: string; color: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide" style={{ color }}>{titulo}</h2>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function Fila({ id, nombre, sub, badge, prospecto }: { id: string; nombre: string; sub: string; badge?: React.ReactNode; prospecto?: boolean }) {
  // Prospecto = borde ámbar a la izquierda para identificarlo de un vistazo y pasarlo a ruta.
  return (
    <Link href={`/vendedor/cliente/${id}`} className={`flex items-center justify-between rounded-xl border bg-white p-4 shadow-sm active:bg-slate-50 ${prospecto ? "border-l-4 border-l-amber-400 border-amber-200" : "border-slate-200"}`}>
      <div className="min-w-0">
        <p className="truncate font-bold text-slate-900">{prospecto && <span className="mr-1 text-amber-500">●</span>}{nombre}</p>
        <p className="truncate text-xs text-slate-500">{sub}</p>
      </div>
      {badge ?? <span className="ml-2 shrink-0 text-slate-300">›</span>}
    </Link>
  );
}
