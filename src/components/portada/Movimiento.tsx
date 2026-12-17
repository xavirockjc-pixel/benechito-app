"use client";

import { useEffect } from "react";

/**
 * Movimiento de la portada, liviano (sin librerías):
 * - Aparecer al hacer scroll: [data-revelar] recibe la clase .visto.
 * - Contadores: [data-contar="23"] cuenta desde 0 cuando se ve.
 * - Tarjetas 3D: [data-tilt] se inclinan siguiendo el mouse (solo con mouse).
 * - Escena 3D del inicio: [data-escena] gira según el mouse (en el teléfono se mece sola por CSS).
 * - Cabecera: [data-cabecera] recibe data-abajo al bajar.
 * Con "reducir movimiento" activado en el sistema, todo queda quieto y visible.
 */
export default function Movimiento() {
  useEffect(() => {
    (window as unknown as { __mov?: number }).__mov = 1;
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const limpiar: (() => void)[] = [];

    const contar = (el: HTMLElement) => {
      const fin = Number(el.dataset.contar);
      if (!Number.isFinite(fin) || quieto) return;
      const t0 = performance.now();
      const dur = 1400;
      const paso = (t: number) => {
        const k = Math.min(1, (t - t0) / dur);
        el.textContent = String(Math.round(fin * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    };

    // 1) Aparecer + contadores
    const revelar = document.querySelectorAll<HTMLElement>("[data-revelar], [data-contar]");
    if (quieto || !("IntersectionObserver" in window)) {
      revelar.forEach((e) => e.classList.add("visto"));
    } else {
      const io = new IntersectionObserver(
        (entradas) => {
          for (const en of entradas) {
            if (!en.isIntersecting) continue;
            const el = en.target as HTMLElement;
            el.classList.add("visto");
            if (el.dataset.contar) contar(el);
            io.unobserve(el);
          }
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
      );
      revelar.forEach((e) => io.observe(e));
      limpiar.push(() => io.disconnect());
    }

    // 2) Cabecera al bajar
    const cab = document.querySelector<HTMLElement>("[data-cabecera]");
    let raf = 0;
    const alScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        cab?.toggleAttribute("data-abajo", window.scrollY > 16);
      });
    };
    alScroll();
    window.addEventListener("scroll", alScroll, { passive: true });
    limpiar.push(() => window.removeEventListener("scroll", alScroll));

    // 3) Inclinación 3D con el mouse (solo computadores)
    const conMouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (conMouse && !quieto) {
      document.querySelectorAll<HTMLElement>("[data-tilt]").forEach((el) => {
        const mover = (e: PointerEvent) => {
          const r = el.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width - 0.5;
          const y = (e.clientY - r.top) / r.height - 0.5;
          el.style.setProperty("--rx", `${(-y * 12).toFixed(2)}deg`);
          el.style.setProperty("--ry", `${(x * 14).toFixed(2)}deg`);
          el.style.setProperty("--mx", `${((x + 0.5) * 100).toFixed(1)}%`);
          el.style.setProperty("--my", `${((y + 0.5) * 100).toFixed(1)}%`);
        };
        const salir = () => {
          el.style.setProperty("--rx", "0deg");
          el.style.setProperty("--ry", "0deg");
        };
        el.addEventListener("pointermove", mover);
        el.addEventListener("pointerleave", salir);
        limpiar.push(() => {
          el.removeEventListener("pointermove", mover);
          el.removeEventListener("pointerleave", salir);
        });
      });

      const escena = document.querySelector<HTMLElement>("[data-escena]");
      if (escena) {
        let r2 = 0;
        const mover = (e: PointerEvent) => {
          if (r2) return;
          r2 = requestAnimationFrame(() => {
            r2 = 0;
            escena.style.setProperty("--px", ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3));
            escena.style.setProperty("--py", ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3));
          });
        };
        window.addEventListener("pointermove", mover, { passive: true });
        limpiar.push(() => window.removeEventListener("pointermove", mover));
      }
    }

    return () => limpiar.forEach((f) => f());
  }, []);

  return null;
}
