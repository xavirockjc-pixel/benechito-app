"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Alarma de pedidos con reparto para TODAS las pantallas del vendedor. Mira cada 15 s
 * cuáles esperan que alguien los confirme y suena hasta que se abre Pedidos online (o se
 * toca la pantalla, si ya está ahí). Se recuerda en el teléfono cuáles se vieron.
 *
 * Suena con la app abierta. El navegador no deja sonar nada hasta el primer toque, y con el
 * teléfono bloqueado no suena: para eso está el WhatsApp al vendedor (Pedidos online > Avisos).
 * La Caja tiene la suya, con los pedidos del local.
 */
const VISTOS = "vendedorPedidosVistos", PEDIDOS = "/vendedor/pedidos-online";
export const EVENTO_PEDIDOS = "vendedor-pedidos";
export type EstadoPedidos = { porConfirmar: number };

function leerVistos(): string[] {
  try { const v: unknown = JSON.parse(localStorage.getItem(VISTOS) ?? "[]"); return Array.isArray(v) ? v.map(String) : []; } catch { return []; }
}
function guardarVistos(ids: string[]) {
  try { localStorage.setItem(VISTOS, JSON.stringify([...new Set([...leerVistos(), ...ids])].slice(-200))); } catch { /* modo privado */ }
}

function tono(ctx: AudioContext, inicio: number, freq: number) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.connect(g); g.connect(ctx.destination);
  o.type = "square"; o.frequency.value = freq;
  g.gain.setValueAtTime(0.001, inicio);
  g.gain.exponentialRampToValueAtTime(0.6, inicio + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, inicio + 0.3);
  o.start(inicio); o.stop(inicio + 0.32);
}

export default function AlarmaPedidos() {
  const enPedidos = usePathname() === PEDIDOS, router = useRouter();
  const [suena, setSuena] = useState<boolean | null>(null); // null = todavía no se sabe
  const [hayNuevo, setHayNuevo] = useState(false), [sinConexion, setSinConexion] = useState(false);
  const ctx = useRef<AudioContext | null>(null), sinVer = useRef<string[]>([]), fallas = useRef(0);
  const marcar = useRef(false); // al entrar a Pedidos, lo que ya estaba se da por visto
  const ultima = useRef<string | null>(null); // cómo estaba la lista la última vez

  const despertar = useCallback(() => {
    try {
      if (!ctx.current) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx.current = new AC();
        ctx.current.onstatechange = () => setSuena(ctx.current?.state === "running");
      }
      if (ctx.current.state !== "running") void ctx.current.resume().catch(() => {});
      setSuena(ctx.current.state === "running");
    } catch { setSuena(false); }
  }, []);

  const sonar = useCallback(() => {
    const c = ctx.current;
    if (!c || c.state !== "running") return;
    for (const vuelta of [0, 1.2]) [880, 1100, 1320].forEach((f, i) => tono(c, c.currentTime + vuelta + i * 0.33, f));
    try { navigator.vibrate?.([300, 120, 300]); } catch { /* sin vibración */ }
  }, []);

  const visto = useCallback(() => {
    if (sinVer.current.length === 0) return;
    guardarVistos(sinVer.current);
    sinVer.current = [];
    setHayNuevo(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(despertar, 0);
    window.addEventListener("pointerdown", despertar);
    window.addEventListener("keydown", despertar);
    return () => { clearTimeout(t); window.removeEventListener("pointerdown", despertar); window.removeEventListener("keydown", despertar); };
  }, [despertar]);

  useEffect(() => { marcar.current = enPedidos; }, [enPedidos]);
  useEffect(() => {
    if (!enPedidos) return;
    window.addEventListener("pointerdown", visto);
    return () => window.removeEventListener("pointerdown", visto);
  }, [enPedidos, visto]);

  useEffect(() => {
    let vivo = true;
    const revisar = async () => {
      try {
        const r = await fetch("/api/vendedor/pedidos-nuevos", { cache: "no-store", signal: AbortSignal.timeout(10000) });
        if (!r.ok || r.redirected) throw new Error("sin sesión");
        const d: { abiertos: number; nuevos: string[] } = await r.json();
        if (!vivo) return;
        fallas.current = 0; setSinConexion(false);
        if (marcar.current) { guardarVistos(d.nuevos); marcar.current = false; }
        const vistos = new Set(leerVistos()), antes = new Set(sinVer.current);
        sinVer.current = d.nuevos.filter((id) => !vistos.has(id));
        setHayNuevo(sinVer.current.length > 0);
        window.dispatchEvent(new CustomEvent<EstadoPedidos>(EVENTO_PEDIDOS, { detail: { porConfirmar: d.nuevos.length } }));
        // La lista se pone al día sola cuando algo cambió, sin cerrar lo que está abierto.
        const ahora = `${d.abiertos}:${d.nuevos.join()}`;
        if (enPedidos && ultima.current !== null && ultima.current !== ahora) router.refresh();
        ultima.current = ahora;
        if (sinVer.current.some((id) => !antes.has(id))) {
          try {
            if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
              new Notification("Pedido nuevo con reparto", { body: "Ábrelo en la app, en Pedidos online.", tag: "pedido-reparto", icon: "/icons/icon-192.png" });
            }
          } catch { /* algunos celulares no lo permiten desde la página */ }
        }
      } catch {
        if (vivo && ++fallas.current >= 3) setSinConexion(true);
      }
    };
    void revisar();
    const id = setInterval(revisar, 15000);
    const alVolver = () => { if (document.visibilityState === "visible") void revisar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { vivo = false; clearInterval(id); document.removeEventListener("visibilitychange", alVolver); };
  }, [enPedidos, router]);

  // Mientras haya un pedido sin ver, se repite.
  useEffect(() => {
    if (!hayNuevo || !suena) return;
    sonar();
    const id = setInterval(sonar, 8000);
    return () => clearInterval(id);
  }, [hayNuevo, suena, sonar]);

  // En Pedidos la pantalla no se apaga sola. En las demás sí, para cuidar la batería en ruta.
  useEffect(() => {
    if (!enPedidos) return;
    let bloqueo: WakeLockSentinel | null = null, fuera = false;
    const pedir = async () => {
      try {
        if (document.visibilityState !== "visible" || !navigator.wakeLock) return;
        const b = await navigator.wakeLock.request("screen");
        if (fuera) void b.release(); else bloqueo = b;
      } catch { /* sin batería o no disponible */ }
    };
    void pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => { fuera = true; document.removeEventListener("visibilitychange", pedir); void bloqueo?.release().catch(() => {}); };
  }, [enPedidos]);

  const activar = async () => {
    despertar();
    try { if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission(); } catch { /* queda el sonido */ }
    try { await ctx.current?.resume(); } catch { /* el aviso sigue a la vista */ }
    sonar();
  };
  const barra = "flex min-h-12 w-full items-center justify-center gap-2 px-4 py-3 text-center text-[15px] font-extrabold";

  return (
    <div className="sticky top-[56px] z-10" aria-live="assertive">
      {hayNuevo && (enPedidos
        ? <p className={`${barra} bg-amber-400 text-amber-950`}>Entró un pedido nuevo. Toca para callarlo.</p>
        : <button type="button" onClick={() => { visto(); router.push(PEDIDOS); }} className={`${barra} bg-amber-400 text-amber-950`}>Entró un pedido nuevo. Toca para verlo.</button>)}
      {suena === false && <button type="button" onClick={activar} className={`${barra} bg-red-700 text-white`}>Sonido apagado. Toca para activarlo.</button>}
      {sinConexion && <p className={`${barra} bg-red-700 text-white`}>Sin conexión: los pedidos no avisan.</p>}
    </div>
  );
}
