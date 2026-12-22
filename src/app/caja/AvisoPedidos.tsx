"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { contarPedidosPendientes } from "./actions";

/**
 * Aviso EN VIVO de pedidos por preparar, dentro de la app del local.
 * Muestra un badge con el número de pedidos pendientes en el menú y, cuando
 * ENTRA uno nuevo, suena una alarma y el botón parpadea. Consulta cada 15 s.
 *
 * Los navegadores no dejan sonar nada hasta que alguien toca la pantalla una vez:
 * por eso el sonido se "despierta" con el primer toque y, mientras tanto, se ve el
 * botón "🔔 Activar avisos". La alarma se repite hasta que alguien abre Pedidos.
 * Si la pestaña está escondida, además sale una notificación del navegador (si se
 * dio permiso). Con la app cerrada no suena: para eso está el aviso por WhatsApp.
 */
function tono(ctx: AudioContext, inicio: number, freq: number) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.connect(g); g.connect(ctx.destination);
  o.type = "square"; o.frequency.value = freq;
  g.gain.setValueAtTime(0.001, inicio);
  g.gain.exponentialRampToValueAtTime(0.35, inicio + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, inicio + 0.3);
  o.start(inicio); o.stop(inicio + 0.32);
}

/** Alarma corta: tres tonos que suben, bien audible en el local. */
function sonarAlarma(ctx: AudioContext | null) {
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();
  const t = ctx.currentTime;
  tono(ctx, t, 880); tono(ctx, t + 0.35, 1100); tono(ctx, t + 0.7, 1320);
}

export default function AvisoPedidos() {
  const [n, setN] = useState<number | null>(null);
  const [nuevo, setNuevo] = useState(false);
  // ¿Ya se tocó "Activar avisos" en este equipo? (se recuerda en el navegador)
  const [activado, setActivado] = useState(true);
  const prev = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);

  // Crea (o reanuda) el audio con un toque del usuario: sin esto el navegador lo silencia.
  const despertarAudio = () => {
    try {
      if (!ctxRef.current) {
        const AC = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
        ctxRef.current = new AC();
      }
      if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
    } catch { /* sin audio, no pasa nada */ }
  };

  const alarma = () => sonarAlarma(ctxRef.current);

  const notificar = (cuantos: number) => {
    try {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      if (document.visibilityState === "visible") return;
      new Notification("🛒 Nuevo pedido · Benechito", {
        body: cuantos === 1 ? "Hay 1 pedido por preparar." : `Hay ${cuantos} pedidos por preparar.`,
        tag: "pedido-nuevo",
      });
    } catch { /* algunos celulares no lo permiten desde la página */ }
  };

  const activarAvisos = async () => {
    despertarAudio();
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission();
    } catch { /* sin notificaciones, queda el sonido */ }
    alarma(); // prueba: que se escuche al activar
    try { localStorage.setItem("avisosPedidos", "1"); } catch { /* modo privado */ }
    setActivado(true);
  };

  useEffect(() => {
    // Se lee después de montar (en el servidor no existe localStorage).
    const t = setTimeout(() => {
      try { setActivado(localStorage.getItem("avisosPedidos") === "1"); } catch { setActivado(false); }
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // El primer toque en cualquier parte de la caja despierta el sonido.
  useEffect(() => {
    const alTocar = () => despertarAudio();
    window.addEventListener("pointerdown", alTocar);
    window.addEventListener("keydown", alTocar);
    return () => { window.removeEventListener("pointerdown", alTocar); window.removeEventListener("keydown", alTocar); };
  }, []);

  useEffect(() => {
    let vivo = true;
    const revisar = async () => {
      try {
        const c = await contarPedidosPendientes();
        if (!vivo) return;
        if (prev.current != null && c > prev.current) { setNuevo(true); notificar(c); }
        if (c === 0) setNuevo(false);
        prev.current = c; setN(c);
      } catch { /* reintenta luego */ }
    };
    revisar();
    const id = setInterval(revisar, 15000);
    return () => { vivo = false; clearInterval(id); };
  }, []);

  // Mientras haya un pedido nuevo sin abrir, la alarma se repite cada 15 s.
  useEffect(() => {
    if (!nuevo) return;
    const sonar = () => sonarAlarma(ctxRef.current);
    sonar();
    const id = setInterval(sonar, 15000);
    return () => clearInterval(id);
  }, [nuevo]);

  return (
    <span className="flex shrink-0 items-center gap-1">
      <Link
        href="/caja/pedidos"
        onClick={() => setNuevo(false)}
        className={`relative rounded-lg px-3 py-1.5 font-bold ${nuevo ? "animate-pulse bg-amber-400 text-amber-950" : "text-slate-700"}`}
      >
        📋 Pedidos
        {n != null && n > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-extrabold text-white">{n}</span>
        )}
      </Link>
      {!activado && (
        <button type="button" onClick={activarAvisos} className="rounded-lg bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800 active:scale-95">
          🔔 Activar avisos
        </button>
      )}
    </span>
  );
}
