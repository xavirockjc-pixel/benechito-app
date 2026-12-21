import { prisma } from "@/lib/prisma";
import { inicioDelDia } from "@/lib/dominio/empresa";
import MovimientoBodegaVoz from "./MovimientoBodegaVoz";
import CorregirStock from "./CorregirStock";
import StockActualFix from "./StockActualFix";
import SalidaDestino from "./SalidaDestino";
import NuevoProductoBodega from "./NuevoProductoBodega";
import RetirosDepto from "@/app/_shared/RetirosDepto";
import EmpezarNuevoDia from "@/app/_shared/EmpezarNuevoDia";
import EnviarWhatsApp from "@/components/EnviarWhatsApp";
import { site } from "@/lib/config";
import Link from "next/link";
import { ubicacionProduccionId } from "@/lib/dominio/ubicaciones";
import { POSTRE_LINEAS } from "@/lib/dominio/produccion";
import { palabraPack } from "@/lib/dominio/empaque";
import { esEntrada, esSalida, esCorreccion, motivoDe, motivoLabel, MOTIVOS_SALIDA } from "@/lib/dominio/movimientos";
import TuyYoPorSabor from "./TuyYoPorSabor";
import AvisoChecklistHoy from "@/app/_shared/AvisoChecklistHoy";
import { empezarNuevoDia, productosPostre, registrarDineroBodega, cerrarDineroBodega } from "./actions";

const CLP = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");

export const dynamic = "force-dynamic";

const fmtHora = (d: Date) => new Date(d).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });

export default async function BodegaHome({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;

  const bodega = await prisma.ubicacion.findFirst({ where: { tipo: "bodega" } });
  if (!bodega) {
    return (
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">Bodega</h1>
        <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          No hay una bodega configurada. Créala en el panel (Inventario → Ubicaciones).
        </p>
      </div>
    );
  }

  const hoy = await inicioDelDia();
  // Asegura que existan los 2 ítems de postres de bodega (sueltos + pack x16).
  await productosPostre();

  const [productos, sabores, postresSabores, stockProd, stockSab, registroHoy] = await Promise.all([
    prisma.producto.findMany({ where: { activo: true, soloLocal: false }, orderBy: [{ linea: "asc" }, { nombre: "asc" }] }),
    prisma.sabor.findMany({ where: { activo: true, linea: { notIn: POSTRE_LINEAS } }, orderBy: [{ linea: "asc" }, { nombre: "asc" }] }),
    prisma.sabor.findMany({ where: { activo: true, linea: { in: POSTRE_LINEAS } }, orderBy: { nombre: "asc" } }),
    prisma.stock.findMany({ where: { ubicacionId: bodega.id }, include: { producto: { select: { nombre: true, fotoUrl: true, linea: true } } } }),
    prisma.stockSabor.findMany({ where: { ubicacionId: bodega.id }, include: { sabor: { select: { nombre: true, linea: true } } } }),
    prisma.movimientoBodega.findMany({ where: { fecha: { gte: hoy }, zona: "bodega" }, orderBy: { fecha: "desc" }, take: 100 }),
  ]);

  const postreIds = new Set(postresSabores.map((s) => s.id));
  const catalogo = [
    ...productos.map((p) => ({ id: `prod:${p.id}`, nombre: p.nombre })),
    ...sabores.map((s) => ({ id: `sab:${s.id}`, nombre: s.nombre })),
    ...postresSabores.map((s) => ({ id: `sab:${s.id}`, nombre: s.nombre })),
  ];

  // Clientes para sugerir en "salió para…".
  const negocios = await prisma.negocio.findMany({ select: { nombreNegocio: true, nombreContacto: true }, take: 400 });
  const clientes = [...new Set(negocios.map((n) => n.nombreNegocio || n.nombreContacto).filter((x): x is string => !!x))].sort();

  const enBodega = stockProd.filter((s) => s.cantidad !== 0).sort((a, b) => a.producto.nombre.localeCompare(b.producto.nombre));
  // Sabores con stock, SIN los de postres (esos van en su propio bloque "Postres por sabor").
  const saboresBodega = stockSab.filter((s) => s.cantidad !== 0 && !postreIds.has(s.saborId)).sort((a, b) => a.sabor.nombre.localeCompare(b.sabor.nombre));

  // --- Dos sectores del stock actual ---
  // 1) Por PACK/BOLSA: los productos que se cuentan en bolsas/packs (postres 16,
  //    paletas y tú y yo 50). Siempre se muestran, aunque estén en 0.
  const packProds = productos.filter((p) => (p.unidadesPack ?? 0) > 0);
  const packIds = new Set(packProds.map((p) => p.id));
  const itemsPack = packProds.map((p) => ({
    id: `prod:${p.id}`,
    nombre: `${p.nombre} · ${palabraPack(p.unidadesPack!)} ×${p.unidadesPack}`,
    cantidad: stockProd.find((s) => s.productoId === p.id)?.cantidad ?? 0,
    grupo: "Productos" as const,
    fotoUrl: p.fotoUrl,
    linea: p.linea,
    esProducto: true,
  }));
  // 2) POR UNIDAD / POR SABOR: productos sin pack (con stock) + sabores (con stock).
  //    Lo que el bodeguero lleva por unidad y por sabor (manual o por voz).
  const itemsUnidad = [
    ...enBodega.filter((s) => !packIds.has(s.productoId)).map((s) => ({ id: `prod:${s.productoId}`, nombre: s.producto.nombre, cantidad: s.cantidad, grupo: "Productos" as const, fotoUrl: s.producto.fotoUrl, linea: s.producto.linea, esProducto: true })),
    ...saboresBodega.map((s) => ({ id: `sab:${s.saborId}`, nombre: s.sabor.nombre, cantidad: s.cantidad, grupo: "Sabores" as const, linea: s.sabor.linea, esProducto: false })),
  ];
  // Postres por sabor: SIEMPRE visibles (aunque estén en 0) para cargarlos a mano.
  const stockSabMapTodos = new Map(stockSab.map((s) => [s.saborId, s.cantidad]));
  const itemsPostreSabor = postresSabores.map((s) => ({ id: `sab:${s.id}`, nombre: s.nombre, cantidad: stockSabMapTodos.get(s.id) ?? 0, grupo: "Sabores" as const, linea: s.linea, esProducto: false }));

  // Conteo/corrección: TODOS los productos y sabores con su stock actual (0 si no hay).
  const stockProdMap = new Map(stockProd.map((s) => [s.productoId, s.cantidad]));
  const stockSabMap = new Map(stockSab.map((s) => [s.saborId, s.cantidad]));
  const itemsConteo = [
    ...productos.map((p) => ({ id: `prod:${p.id}`, nombre: p.nombre, actual: stockProdMap.get(p.id) ?? 0, grupo: "Productos" as const, fotoUrl: p.fotoUrl, linea: p.linea, esProducto: true })),
    ...sabores.map((s) => ({ id: `sab:${s.id}`, nombre: s.nombre, actual: stockSabMap.get(s.id) ?? 0, grupo: "Sabores" as const, linea: s.linea, esProducto: false })),
  ];

  // Texto del stock para enviar por WhatsApp (al dueño): SOLO lo que cuenta en
  // bodega (los packs/bolsas de arriba). Lo de "por sabor / por unidad" es aparte.
  const fechaTxt = new Date().toLocaleDateString("es-CL", { weekday: "long", day: "2-digit", month: "long" });
  const packConStock = itemsPack.filter((i) => i.cantidad > 0);
  const lineasStock = [`📦 *Stock Bodega* · ${fechaTxt}`, ""];
  if (packConStock.length) lineasStock.push(...packConStock.map((i) => `• ${i.nombre}: ${i.cantidad}`));
  else lineasStock.push("Sin packs en bodega.");
  const textoStock = lineasStock.join("\n");

  // El registro del día, por sección: entradas, salidas (por motivo) y las
  // correcciones de conteo aparte (plegadas) para no saturar.
  const movEntradas = registroHoy.filter(esEntrada);
  const movSalidas = registroHoy.filter(esSalida);
  const movCorrecciones = registroHoy.filter(esCorreccion);
  const salidasPorMotivo = new Map<string, typeof movSalidas>();
  for (const m of movSalidas) {
    const k = motivoDe(m);
    if (!salidasPorMotivo.has(k)) salidasPorMotivo.set(k, []);
    salidasPorMotivo.get(k)!.push(m);
  }
  const motivosHoy = [...salidasPorMotivo.keys()].sort((a, b) => MOTIVOS_SALIDA.indexOf(a as never) - MOTIVOS_SALIDA.indexOf(b as never));
  const totalMovimientos = movEntradas.length + movSalidas.length;

  // Pendiente por recibir de Producción (stock que fabricó Producción y aún no entra a bodega).
  const prodUb = await ubicacionProduccionId();
  const [pendSab, pendProd] = prodUb
    ? await Promise.all([
        prisma.stockSabor.aggregate({ _sum: { cantidad: true }, _count: true, where: { ubicacionId: prodUb, cantidad: { gt: 0 } } }),
        prisma.stock.aggregate({ _sum: { cantidad: true }, _count: true, where: { ubicacionId: prodUb, cantidad: { gt: 0 } } }),
      ])
    : [{ _sum: { cantidad: 0 }, _count: 0 }, { _sum: { cantidad: 0 }, _count: 0 }];
  const pendItems = Number(pendSab._count ?? 0) + Number(pendProd._count ?? 0);
  const pendU = Number(pendSab._sum.cantidad ?? 0) + Number(pendProd._sum.cantidad ?? 0);

  // Dinero recibido en bodega/fábrica del turno (sin cerrar).
  const dinero = await prisma.dineroBodega.findMany({ where: { cerrado: false }, orderBy: { fecha: "desc" }, take: 100 });
  const dineroTotal = dinero.reduce((s, d) => s + Number(d.monto), 0);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900">📦 Bodega</h1>
          <p className="text-xs text-slate-500">Lo que entra y sale, y lo que hay ahora en bodega.</p>
        </div>
        {/* Accesos ocasionales (antes saturaban la barra inferior) */}
        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
          <Link href="/bodega/sabores" className="rounded-lg border border-green-200 bg-green-50 px-2.5 py-1.5 text-xs font-bold text-green-700 active:bg-green-100">🍧 Sabores tienda</Link>
          <Link href="/bodega/notas" className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-[#b45309] active:bg-amber-100">📔 Mis notas</Link>
          <Link href="/bodega/insumos" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 active:bg-slate-50">🧪 Insumos</Link>
          <Link href="/bodega/checklist" className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 active:bg-slate-50">🧼 Higiene</Link>
        </div>
      </div>

      {/* Revisión de la mañana: cámaras, temperatura y estado del helado, máquinas */}
      <AvisoChecklistHoy area="bodega" />

      {ok && <p className="rounded-xl bg-green-100 px-4 py-3 text-center text-sm font-bold text-green-700">✓ Stock actualizado</p>}

      {/* Recibir de producción (lo que fabricó Producción y aún no entra a bodega) */}
      <Link href="/bodega/recibir"
        className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-sm active:opacity-90 ${pendItems > 0 ? "bg-gradient-to-br from-teal-500 to-teal-600 text-white" : "border border-slate-200 bg-white text-slate-700"}`}>
        <span className="flex items-center gap-2">
          <span className="text-2xl">📥</span>
          <span className="min-w-0">
            <span className="block text-sm font-extrabold">Recibir de producción</span>
            <span className={`block text-[11px] font-semibold leading-tight ${pendItems > 0 ? "text-white/90" : "text-slate-400"}`}>
              {pendItems > 0 ? `${pendItems} por recibir · ${pendU} u.` : "Nada pendiente por ahora"}
            </span>
          </span>
        </span>
        <span className="text-lg">›</span>
      </Link>

      {/* Crear producto nuevo (foto + voz) */}
      <NuevoProductoBodega />

      {/* Entró de fabricación */}
      <section className="rounded-2xl border border-green-200 bg-green-50/50 p-4 shadow-sm">
        <h2 className="mb-2 text-sm font-extrabold text-green-800">📥 Entró de fabricación</h2>
        <MovimientoBodegaVoz catalogo={catalogo} signo={1} etiqueta="Agregar por voz"
          hint="Lo que llega de la fábrica. Di por ejemplo: “cincuenta trufas”, “cien vasos”." colorBoton="bg-green-600" textoConfirmar="Ingresar a bodega" />
      </section>

      {/* Salió de bodega (traslado): camión, local, distribuidor o cliente. */}
      <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
        <h2 className="mb-1 text-sm font-extrabold text-[#b45309]">📤 Salió de bodega</h2>
        <p className="mb-2 text-[11px] text-amber-700">Lo que sacas para trasladar: al camión (ruta), al local, a un distribuidor o a un cliente. Ej: “salieron 20 tú y yo para don Juan”.</p>
        <SalidaDestino catalogo={catalogo} clientes={clientes} />
      </section>

      {/* Corregir/poner el stock real directo (conteo), sin pasar por ventas/entradas */}
      <CorregirStock items={itemsConteo} />

      {/* Sector 1 — Stock de BODEGA por PACK / BOLSA (lo que cuenta) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold text-slate-900">📦 Stock de bodega (packs / bolsas)</h2>
        <p className="mb-2 text-[11px] text-slate-400">Lo que hay <b>disponible en bodega</b>, por bolsas/packs (postres ×16, paletas y tú y yo ×50). Tócalo para corregir.</p>
        {itemsPack.length === 0 ? (
          <p className="text-sm text-slate-500">No hay productos por pack configurados.</p>
        ) : (
          <StockActualFix items={itemsPack} />
        )}

        {/* Enviar el stock (de bodega) por WhatsApp al dueño */}
        <details className="mt-3 border-t border-slate-100 pt-3">
          <summary className="cursor-pointer text-sm font-bold text-[#1faa55]">📲 Enviar el stock por WhatsApp</summary>
          <div className="mt-2">
            <EnviarWhatsApp texto={textoStock} telefono={site.whatsapp} />
          </div>
        </details>
      </section>

      {/* Sector 2 — Por UNIDAD / por SABOR (OCULTO, aparte: NO suma con los packs) */}
      <details className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <summary className="cursor-pointer text-sm font-bold text-slate-900">📝 Por unidad / por sabor (aparte)</summary>
        <p className="mt-1 text-[11px] text-slate-400">
          Registro <b>aparte</b> para ir cargando por unidad y por sabor (postres, tú y yo, paletas, premium…).
          Es lo que viene de fabricación y <b>aún no cuenta</b> con los packs de arriba.
        </p>

        {/* Postres por sabor: siempre visibles para cargarlos a mano */}
        {itemsPostreSabor.length > 0 && (
          <div className="mt-3 rounded-xl border border-[#b45309]/20 bg-amber-50/40 p-3">
            <p className="mb-1 text-xs font-extrabold text-[#b45309]">🍨 Postres por sabor (unidades)</p>
            <StockActualFix items={itemsPostreSabor} />
          </div>
        )}

        <div className="mt-3">
          {itemsUnidad.length === 0 ? (
            <p className="text-sm text-slate-500">Nada más por unidad todavía.</p>
          ) : (
            <StockActualFix items={itemsUnidad} />
          )}
        </div>
      </details>

      {/* Registro del día (plegado) + enlace al calendario por día */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">🧾 Registro de hoy <span className="text-xs font-normal text-slate-400">({totalMovimientos})</span></h2>
          <Link href="/bodega/historial" className="shrink-0 rounded-lg bg-[#b45309]/10 px-3 py-1.5 text-xs font-bold text-[#b45309]">📅 Ver por día</Link>
        </div>
        {registroHoy.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">Aún no registras movimientos hoy.</p>
        ) : (
          <>
            {movEntradas.length > 0 && (
              <div className="mt-2">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-green-700">📥 Entradas</p>
                <ul className="divide-y divide-slate-100 text-sm">
                  {movEntradas.map((m) => (
                    <li key={m.id} className="flex items-center justify-between py-1.5">
                      <span className="min-w-0">
                        <span className="font-bold text-green-700">{m.tipo === "mixto" ? "🍬 " : "+"}{m.cantidad}</span>{" "}
                        <span className="text-slate-800">{m.nombre}</span>
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">{m.nombreUsuario ? `${m.nombreUsuario} · ` : ""}{fmtHora(m.fecha)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {movSalidas.length > 0 && (
              <div className="mt-3">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-red-600">📤 Salidas</p>
                <div className="space-y-2">
                  {motivosHoy.map((mot) => {
                    const lista = salidasPorMotivo.get(mot)!;
                    const total = lista.reduce((s, m) => s + Math.abs(m.cantidad), 0);
                    const { emoji, label } = motivoLabel(mot);
                    return (
                      <div key={mot} className="rounded-lg bg-slate-50 p-2">
                        <p className="mb-0.5 flex justify-between text-xs font-bold text-slate-600">
                          <span>{emoji} {label}</span><span className="text-red-600">−{total} u.</span>
                        </p>
                        <ul className="divide-y divide-slate-100 text-sm">
                          {lista.map((m) => (
                            <li key={m.id} className="flex items-center justify-between py-1">
                              <span className="min-w-0 text-slate-800">{m.nombre}</span>
                              <span className="shrink-0 text-xs text-slate-500"><b className="text-red-600">−{Math.abs(m.cantidad)}</b> · {m.nombreUsuario ? `${m.nombreUsuario} · ` : ""}{fmtHora(m.fecha)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {totalMovimientos === 0 && (
              <p className="mt-2 text-sm text-slate-500">Hoy solo hay correcciones de conteo.</p>
            )}
            {movCorrecciones.length > 0 && (
              <details className="mt-2 border-t border-slate-100 pt-2">
                <summary className="cursor-pointer text-xs font-semibold text-blue-600">✏️ Correcciones de conteo ({movCorrecciones.length})</summary>
                <ul className="mt-1 divide-y divide-slate-100 text-sm">
                  {movCorrecciones.map((m) => (
                    <li key={m.id} className="flex items-center justify-between py-1.5">
                      <span className="min-w-0">
                        <span className="font-bold text-blue-600">✏️ {m.cantidad}</span>{" "}
                        <span className="text-slate-800">{m.nombre}</span>
                        {m.detalle && <span className="text-xs text-slate-400"> · {m.detalle}</span>}
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">
                        {m.nombreUsuario ? `${m.nombreUsuario} · ` : ""}{fmtHora(m.fecha)}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
        <p className="mt-2 text-[11px] leading-tight text-slate-400">
          El historial por día (movimientos, ventas y devoluciones) está en <b>📅 Registro por día</b>.
        </p>
        <EmpezarNuevoDia action={empezarNuevoDia} />
      </section>

      {/* Tú y Yo por sabores: apartar/vender 50u por sabor (texto libre) */}
      <details className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <summary className="cursor-pointer text-sm font-extrabold text-slate-900">🍦 Tú y Yo por sabores (apartar)</summary>
        <p className="mb-2 mt-1 text-[11px] text-slate-400">Para apartar/vender Tú y Yo de 50 por cada sabor. Escribe el sabor y las bolsas.</p>
        <TuyYoPorSabor />
      </details>

      {/* Caja de fábrica: dinero recibido en bodega (ventas directas) + cierre */}
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-emerald-800">💵 Dinero recibido en bodega</h2>
          {dineroTotal > 0 && <span className="text-sm font-extrabold text-emerald-700">{CLP(dineroTotal)}</span>}
        </div>
        <p className="mb-2 text-[11px] text-emerald-700/80">Ventas directas desde la fábrica. Anota el monto y de quién. Al cerrar, llega a la central.</p>

        <form action={registrarDineroBodega} className="grid grid-cols-[1fr_auto] gap-2">
          <input name="contraparte" placeholder="¿De quién / a quién?" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
          <input name="monto" inputMode="numeric" placeholder="$ monto" required className="w-28 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold" />
          <input name="concepto" placeholder="¿Qué vendió? (opcional)" className="col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
          <button className="col-span-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-extrabold text-white active:brightness-95">➕ Agregar dinero recibido</button>
        </form>

        {dinero.length > 0 && (
          <>
            <ul className="mt-3 divide-y divide-emerald-100 text-sm">
              {dinero.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0">
                    <span className="font-bold text-slate-900">{CLP(Number(d.monto))}</span>
                    {d.contraparte && <span className="text-slate-500"> · {d.contraparte}</span>}
                    {d.concepto && <span className="block text-[11px] text-slate-400">{d.concepto}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-slate-400">{fmtHora(d.fecha)}</span>
                </li>
              ))}
            </ul>
            <form action={cerrarDineroBodega} className="mt-3">
              <button className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-extrabold text-white active:brightness-110">🧾 Cerrar caja de fábrica ({CLP(dineroTotal)})</button>
            </form>
          </>
        )}
      </section>

      <RetirosDepto destino="bodega" acento="#b45309" />
    </div>
  );
}
