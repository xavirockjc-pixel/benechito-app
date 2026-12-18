import Image from "next/image";
import type { CSSProperties } from "react";
import { site, whatsappLink } from "@/lib/config";

type Var = CSSProperties & Record<`--${string}`, string>;

/* ---------- Cinta de sabores que corre ---------- */
const SABORES_A = [
  "🍫 Chocolate Brownie", "🍪 Vainilla Oreo", "🥜 Pistacho Maní", "🌿 Menta Chocolate", "🍓 Frutos Rojos",
  "🍯 Manjar Nueces", "🍌 Banana Split", "🥥 Coco Chips", "☕ Café Mocha", "🍒 Valentín",
];
const SABORES_B = [
  "🍋 Limón", "🍍 Piña", "🍊 Naranja", "🍏 Manzana", "🍓 Frutilla", "🥛 Vainilla", "🍫 Chocolate",
  "🫐 Mora", "🍮 Arroz con leche", "🍰 Cheesecake frambuesa",
];

function Pista({ items, clase }: { items: string[]; clase: string }) {
  const todos = [...items, ...items];
  return (
    <div className="cinta__pista py-2.5">
      {todos.map((s, i) => (
        <span key={i} className={`rounded-full px-4 py-1.5 text-sm font-extrabold ${clase}`} aria-hidden={i >= items.length}>
          {s}
        </span>
      ))}
    </div>
  );
}

export function CintaSabores() {
  return (
    <section aria-label="Algunos de nuestros sabores" className="relative z-10 -mt-2 overflow-hidden py-6">
      <div className="cinta -rotate-2 bg-naranja shadow-lg">
        <Pista items={SABORES_A} clase="bg-white/20 text-white" />
      </div>
      <div className="cinta cinta--reversa -mt-1 rotate-1 bg-azul shadow-lg">
        <Pista items={SABORES_B} clase="bg-white/15 text-white" />
      </div>
    </section>
  );
}

/* ---------- ¿Cómo quieres comprar? (perfiles de la tienda) ---------- */
const PERFILES = [
  { t: "detalle", icono: "🧍", titulo: "Particular", texto: "Para tu casa, tu cumpleaños o tu evento. Retiras en el local.", color: "from-[#1f8fdc] to-[#0f5e9c]" },
  { t: "online", icono: "🎉", titulo: "Promociones", texto: "Packs a 10.000 pesos y box surtidas para compartir.", color: "from-[#ff9f43] to-[#e0730c]" },
  { t: "comerciante", icono: "🏪", titulo: "Mayorista / negocio", texto: "Desde 50 unidades, con reparto a tu negocio en día de ruta.", color: "from-[#e8534a] to-[#c2281b]" },
  { t: "distribuidor", icono: "🚚", titulo: "Volumen / distribuidor", texto: "Precio especial con tu código de distribuidor.", color: "from-[#3fb35b] to-[#23793a]" },
];

export function ComoCompras() {
  return (
    <section id="comprar" className="fondo-crema-mov relative py-14 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="text-center" data-revelar>
          <span className="script text-2xl text-naranja">Pide en línea</span>
          <h2 className="mt-1 text-3xl font-extrabold text-tinta sm:text-5xl">¿Cómo quieres comprar?</h2>
          <p className="mx-auto mt-3 max-w-xl text-tinta/75">
            Elige tu perfil y la tienda te muestra tus precios. Pides en minutos y te
            confirmamos por WhatsApp.
          </p>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PERFILES.map((p, i) => (
            <a
              key={p.t}
              href={`/tienda?t=${p.t}`}
              data-revelar
              data-tilt
              style={{ "--d": `${i * 90}ms` } as Var}
              className={`tarjeta-3d group block overflow-hidden rounded-3xl bg-gradient-to-br ${p.color} p-6 text-white shadow-xl`}
            >
              <span className="brillo-3d" />
              <span className="salta block text-5xl drop-shadow-md transition group-hover:scale-110">{p.icono}</span>
              <h3 className="salta mt-4 font-display text-2xl font-extrabold text-white">{p.titulo}</h3>
              <p className="mt-1 text-sm text-white/90">{p.texto}</p>
              <span className="mt-5 inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-sm font-bold transition group-hover:bg-white group-hover:text-tinta">
                Ver mis precios →
              </span>
            </a>
          ))}
        </div>
        {/* Portal de socios: registro de negocios */}
        <a
          href="/portal"
          data-revelar
          className="mt-6 flex flex-col items-center gap-3 rounded-3xl bg-white p-5 text-center shadow-lg ring-2 ring-azul/20 transition hover:-translate-y-0.5 hover:shadow-xl sm:flex-row sm:text-left"
        >
          <span className="text-5xl">🤝</span>
          <span className="flex-1">
            <span className="block font-display text-xl font-extrabold text-tinta">¿Tienes un negocio? Hazte socio Benechito</span>
            <span className="mt-1 block text-sm text-tinta/75">
              Regístrate en el Portal de socios: precios por cantidad, agenda la visita de la ruta, novedades, promociones y factura.
            </span>
          </span>
          <span className="shrink-0 rounded-full bg-azul px-5 py-3 text-sm font-extrabold text-white shadow">Portal de socios →</span>
        </a>
      </div>
    </section>
  );
}

/* ---------- Promos y box (carrusel 3D) ---------- */
export type PromoPortada = { nombre: string; img: string; pronto: boolean };

export function PromosPortada({ promos }: { promos: PromoPortada[] }) {
  if (promos.length === 0) return null;
  return (
    <section id="promociones" className="fondo-noche relative overflow-hidden py-14 text-white md:py-20">
      <div className="aurora opacity-60" aria-hidden>
        <span className="a1" />
        <span className="a2" />
      </div>
      <div className="relative mx-auto max-w-6xl px-4 text-center" data-revelar>
        <span className="script text-2xl text-dorado-2">Para compartir</span>
        <h2 className="mt-1 text-3xl font-extrabold text-white sm:text-5xl">
          Promos a <span className="texto-brillo">10.000 pesos</span> y box surtidas
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-white/80">
          Precio con retiro en el local, {site.salaVentas.replace(/^Sala de ventas:\s*/i, "")}.
          Eliges los sabores entre los disponibles del día.
        </p>
        <p className="mt-2 text-sm text-white/60 md:hidden">Desliza para ver todas →</p>
      </div>
      <div className="carrusel relative mt-4">
        {promos.map((p) => (
          <a
            key={p.nombre}
            href="/tienda?t=online"
            className="block w-[72vw] max-w-[300px]"
            aria-label={p.pronto ? `${p.nombre}, pronto` : `Pedir ${p.nombre}`}
          >
            <div data-tilt className="tarjeta-3d overflow-hidden rounded-3xl shadow-2xl ring-1 ring-white/15">
              <span className="brillo-3d" />
              <Image
                src={p.img}
                alt={p.nombre}
                width={640}
                height={800}
                sizes="(max-width: 768px) 72vw, 300px"
                className={`h-auto w-full ${p.pronto ? "opacity-70 grayscale-[35%]" : ""}`}
              />
              {p.pronto ? (
                <span className="absolute left-3 top-3 z-10 rounded-full bg-dorado px-3 py-1 text-xs font-extrabold text-tinta shadow">
                  ⏳ Pronto
                </span>
              ) : null}
            </div>
          </a>
        ))}
      </div>
      <div className="relative mt-2 flex justify-center px-4">
        <a
          href="/tienda?t=online"
          className="btn-luz rounded-full bg-naranja px-7 py-3.5 text-base font-extrabold text-white shadow-[0_12px_30px_rgba(242,138,30,.5)] transition hover:-translate-y-0.5"
        >
          🎉 Pedir una promo
        </a>
      </div>
    </section>
  );
}

/* ---------- Números que cuentan ---------- */
export function Numeros({ clientesRuta = 0 }: { clientesRuta?: number }) {
  const datos = [
    ...(clientesRuta > 0 ? [{ n: clientesRuta, suf: "", t: "clientes en nuestra ruta" }] : []),
    { n: site.clientesDistribuidores, suf: "+", t: "negocios con nuestros distribuidores" },
    { n: site.puntosActivos, suf: "", t: "Puntos Benechito en negocios" },
    { n: 21, suf: "+", t: "sabores de postres y bachas" },
    { n: 3, suf: "", t: "comunas con ruta cada semana" },
    { n: 100, suf: "%", t: "artesanal, hecho en Coronel" },
  ];
  return (
    <section className="fondo-azul-mov relative overflow-hidden py-12 text-white">
      <div className="doodles-mov" aria-hidden />
      <div className="relative mx-auto grid max-w-5xl grid-cols-2 gap-4 px-4 md:grid-cols-3">
        {datos.map((d, i) => (
          <div key={d.t} className="vidrio rounded-3xl p-5 text-center" data-revelar style={{ "--d": `${i * 90}ms` } as Var}>
            <p className="font-display text-4xl font-extrabold text-dorado-2 sm:text-5xl">
              <span data-contar={d.n}>{d.n}</span>
              {d.suf}
            </p>
            <p className="mt-1 text-sm font-semibold text-white/85">{d.t}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- Reparto a negocios ---------- */
const RUTA = [
  { comuna: "Lota", dias: "Lunes y jueves", color: "bg-azul" },
  { comuna: "San Pedro", dias: "Martes y sábado", color: "bg-naranja" },
  { comuna: "Coronel", dias: "Miércoles y viernes", color: "bg-rojo" },
];

export function RepartoPortada() {
  return (
    <section id="reparto" className="fondo-crema-mov relative overflow-hidden py-14 md:py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 md:grid-cols-2">
        <div data-revelar="izq">
          <span className="script text-2xl text-azul">Reparto a negocios</span>
          <h2 className="mt-1 text-3xl font-extrabold text-tinta sm:text-5xl">Llegamos a tu negocio</h2>
          <p className="mt-4 text-lg text-tinta/75">
            Entre San Pedro y Lota pasamos con la ruta. En el día de ruta desde{" "}
            <strong className="text-naranja-2">50 unidades</strong> (postres 16), y otro día desde{" "}
            <strong className="text-naranja-2">100 unidades</strong>.
          </p>
          <p className="mt-3 text-tinta/75">
            Chiguayante, Hualpén, Talcahuano y otras comunas se juntan en un solo día agendado:
            salimos cuando juntamos unos 10 pedidos o más de 500 unidades en total.
          </p>
          <p className="mt-3 rounded-2xl bg-white/80 p-4 text-sm text-tinta shadow-sm ring-1 ring-crema-2">
            🧍 Particulares, promos y box: <strong>retiro en el local</strong>,{" "}
            {site.salaVentas.replace(/^Sala de ventas:\s*/i, "")}, {site.horarioRetiro}.
          </p>
          <a
            href="/tienda?t=comerciante"
            className="btn-luz mt-6 inline-block rounded-full bg-azul px-7 py-3.5 text-base font-extrabold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-azul-2"
          >
            🚚 Pedir con reparto
          </a>
        </div>
        <div className="grid gap-4">
          {RUTA.map((r, i) => (
            <div
              key={r.comuna}
              data-revelar="der"
              data-tilt
              style={{ "--d": `${i * 110}ms` } as Var}
              className="tarjeta-3d flex items-center gap-4 rounded-3xl bg-white p-5 shadow-lg ring-1 ring-crema-2"
            >
              <span className="brillo-3d" />
              <span className={`salta grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-2xl text-white shadow-md ${r.color}`}>🚚</span>
              <div>
                <p className="font-display text-xl font-extrabold text-tinta">{r.comuna}</p>
                <p className="text-tinta/70">{r.dias}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Horario y ubicación ---------- */
export function Visitanos() {
  return (
    <section className="relative py-6">
      <div className="mx-auto max-w-5xl px-4">
        <div className="borde-arcoiris rounded-3xl" data-revelar>
          <div className="grid gap-4 rounded-3xl bg-white p-6 sm:grid-cols-[auto_1fr_auto] sm:items-center">
            <span className="text-5xl">📍</span>
            <div>
              <p className="font-display text-xl font-extrabold text-tinta">{site.salaVentas}</p>
              <p className="text-tinta/70">Atendemos {site.horarioRetiro}.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={site.mapsSala}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-azul px-5 py-3 text-sm font-bold text-white shadow transition hover:-translate-y-0.5"
              >
                🗺️ Cómo llegar
              </a>
              <a
                href={whatsappLink("¡Hola Benechito! 🙌")}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-verde px-5 py-3 text-sm font-bold text-white shadow transition hover:-translate-y-0.5"
              >
                💬 WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
