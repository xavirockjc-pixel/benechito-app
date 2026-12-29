import Image from "next/image";
import type { CSSProperties } from "react";
import { site, whatsappLink } from "@/lib/config";

type Var = CSSProperties & Record<`--${string}`, string>;

// Productos recortados que flotan en la escena 3D (posición en % de la escena, profundidad en px).
const PIEZAS: { src: string; alt: string; w: number; h: number; s: Var }[] = [
  { src: "/flotantes/bacha.webp", alt: "Bachas de helado Benechito de 5 litros", w: 440, h: 367,
    s: { left: "0%", top: "6%", width: "36%", "--z": "-30px", "--r": "-10deg", "--t": "8s", "--dl": "-2s" } },
  { src: "/flotantes/tuyyo-grande.webp", alt: "Paletas Tú y Yo Benechito", w: 463, h: 520,
    s: { left: "24%", top: "12%", width: "50%", "--z": "40px", "--r": "-6deg", "--t": "6.5s" } },
  { src: "/flotantes/leche.webp", alt: "Paletas de leche Benechito", w: 352, h: 394,
    s: { left: "-2%", top: "44%", width: "31%", "--z": "120px", "--r": "-16deg", "--t": "7s", "--dl": "-1s" } },
  { src: "/flotantes/agua.webp", alt: "Paletas de agua Benechito", w: 283, h: 340,
    s: { right: "3%", top: "40%", width: "23%", "--z": "90px", "--r": "15deg", "--t": "5.6s", "--dl": "-3s" } },
  { src: "/flotantes/postres.webp", alt: "Postres helados Benechito de 500 ml", w: 435, h: 319,
    s: { right: "6%", bottom: "0%", width: "46%", "--z": "150px", "--r": "4deg", "--t": "6.8s", "--dl": "-4s" } },
  { src: "/flotantes/tuyyo-agua.webp", alt: "Tú y Yo de agua Benechito, limón manzana", w: 269, h: 520,
    s: { left: "31%", bottom: "7%", width: "20%", "--z": "70px", "--r": "-12deg", "--t": "6.2s", "--dl": "-5s" } },
];

// Granas de colores que caen (posiciones fijas para que no cambie entre servidor y navegador).
const CHISPAS = [
  [4, "#f28a1e", 9, 0], [12, "#ffffff", 12, -4], [19, "#e23b2c", 10, -7], [27, "#eccb78", 13, -2],
  [36, "#2f9e44", 11, -9], [45, "#ffffff", 14, -5], [53, "#f28a1e", 9.5, -1], [61, "#e23b2c", 12.5, -6],
  [69, "#eccb78", 10.5, -3], [77, "#ffffff", 13.5, -8], [85, "#2f9e44", 11.5, -2.5], [93, "#f28a1e", 12, -6.5],
] as const;

export default function Hero() {
  return (
    <section id="inicio" className="hero-mov relative isolate overflow-hidden">
      <div className="aurora" aria-hidden>
        <span className="a1" />
        <span className="a2" />
        <span className="a3" />
      </div>
      <div className="doodles-mov" aria-hidden />
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {CHISPAS.map(([x, c, t, dl], i) => (
          <span
            key={i}
            className="chispa"
            style={{ left: `${x}%`, background: c, "--t": `${t}s`, "--dl": `${dl}s` } as Var}
          />
        ))}
      </div>

      <div className="relative mx-auto grid max-w-6xl items-center gap-6 px-4 pb-6 pt-8 md:grid-cols-[1.05fr_1fr] md:pb-10 md:pt-14">
        {/* Texto */}
        <div className="order-2 md:order-1">
          <span className="inline-flex rounded-2xl bg-white px-3 py-2 shadow-lg" data-entra style={{ "--d": "0ms" } as Var}>
            <Image
              src="/marca/logo.png"
              alt="Benechito — Productos Artesanales Helados"
              width={800}
              height={619}
              priority
              className="h-16 w-auto sm:h-20"
            />
          </span>

          <p className="mt-5 script text-xl text-dorado-2" data-entra style={{ "--d": "80ms" } as Var}>
            {site.mantra} ♥
          </p>
          <h1
            className="mt-1 font-display text-[2.6rem] font-extrabold leading-[1.02] sm:text-6xl"
            data-entra
            style={{ "--d": "160ms" } as Var}
          >
            Helados artesanales{" "}
            <span className="texto-brillo">que se sienten de verdad.</span>
          </h1>
          <p className="mt-3 max-w-md text-lg text-white/85" data-entra style={{ "--d": "240ms" } as Var}>
            Hechos en nuestra fábrica de Coronel, con sabores abundantes y mucha
            innovación. <strong className="text-dorado-2">El helado de la Zona del Carbón.</strong>
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3" data-entra style={{ "--d": "320ms" } as Var}>
            <a
              href="/tienda"
              className="btn-luz rounded-full bg-naranja px-7 py-3.5 text-base font-extrabold text-white shadow-[0_12px_30px_rgba(242,138,30,.55)] transition hover:-translate-y-0.5 hover:bg-naranja-2"
            >
              🛒 Comprar online
            </a>
            <a
              href="/mayoristas"
              className="btn-vidrio rounded-full px-6 py-3.5 text-base font-bold text-white transition hover:-translate-y-0.5"
            >
              🏪 Precios por mayor
            </a>
            <a
              href={whatsappLink("¡Hola Benechito! 🙌")}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-verde px-5 py-3.5 text-base font-bold text-white shadow-lg transition hover:-translate-y-0.5"
              aria-label="Escribir por WhatsApp"
            >
              💬
            </a>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 text-sm font-bold" data-entra style={{ "--d": "400ms" } as Var}>
            <span className="vidrio rounded-full px-3 py-1.5">🏭 Fabricación propia</span>
            <span className="vidrio rounded-full px-3 py-1.5">👐 100% artesanal</span>
            <span className="vidrio rounded-full px-3 py-1.5">🕚 {site.horarioCorto}</span>
          </div>
        </div>

        {/* Escena 3D */}
        <div className="order-1 flex justify-center md:order-2" data-entra="giro">
          <div className="escena" data-escena>
            <div className="escena__mundo">
              <div className="escena__anillo" />
              <div className="escena__anillo escena__anillo--2" />
              <div className="escena__disco" />
              {PIEZAS.map((p, i) => (
                <Image
                  key={p.src}
                  src={p.src}
                  alt={p.alt}
                  width={p.w}
                  height={p.h}
                  priority={i < 2}
                  sizes="(max-width: 768px) 45vw, 260px"
                  className="pieza"
                  style={p.s}
                />
              ))}
              <a href="/tienda?t=online" className="sello-giro" aria-label="Ver promociones desde 10.000 pesos">
                <span>
                  <span className="block text-[10px] tracking-wide sm:text-xs">PROMOS</span>
                  <span className="block text-lg sm:text-2xl">10.000</span>
                  <span className="block text-[10px] sm:text-xs">pesos</span>
                </span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Ola hacia la sección siguiente */}
      <svg className="ola relative" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden>
        <path
          d="M0,64 C180,120 360,0 540,40 C720,80 900,120 1080,80 C1260,40 1350,30 1440,48 L1440,120 L0,120 Z"
          fill="var(--bg)"
        />
      </svg>
    </section>
  );
}
