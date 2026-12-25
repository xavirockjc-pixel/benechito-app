"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Alarma de pedidos nuevos para TODA la Caja. Mira cada 12 s qué pedidos no ha
 * empezado nadie y suena hasta que alguien abre Pedidos (o toca la pantalla, si ya
 * está ahí). Se compara pedido por pedido y se recuerda en el equipo cuáles se vieron.
 *
 * El navegador no deja sonar nada hasta el primer toque: mientras tanto se avisa
 * arriba, bien visible. También se avisa si no hay conexión, y se pide que la
 * pantalla no se apague. En la máquina antigua del local (/caja/pos) React no corre:
 * ahí hace lo mismo el script de pos/alarma.ts.
 */
const VISTOS = "pedidosVistos";
export const EVENTO_PEDIDOS = "caja-pedidos";
export type EstadoPedidos = { n: number; nuevo: boolean };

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
  const ruta = usePathname(), router = useRouter();
  const enPOS = ruta.startsWith("/caja/pos"), enPedidos = ruta === "/caja/pedidos";
  const [suena, setSuena] = useState<boolean | null>(null); // null = todavía no se sabe
  const [hayNuevo, setHayNuevo] = useState(false);
  const [sinConexion, setSinConexion] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  const sinVer = useRef<string[]>([]);
  const fallas = useRef(0);
  const marcar = useRef(false); // al entrar a Pedidos, lo que ya estaba se da por visto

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

  // El sonido: se intenta al entrar y se despierta con el primer toque en cualquier parte.
  useEffect(() => {
    if (enPOS) return;
    const t = setTimeout(despertar, 0);
    window.addEventListener("pointerdown", despertar);
    window.addEventListener("keydown", despertar);
    return () => { clearTimeout(t); window.removeEventListener("pointerdown", despertar); window.removeEventListener("keydown", despertar); };
  }, [enPOS, despertar]);

  useEffect(() => { marcar.current = enPedidos; }, [enPedidos]);

  // En Pedidos, un toque basta para dar por visto lo que acaba de entrar.
  useEffect(() => {
    if (!enPedidos) return;
    window.addEventListener("pointerdown", visto);
    return () => window.removeEventListener("pointerdown", visto);
  }, [enPedidos, visto]);

  useEffect(() => {
    if (enPOS) return;
    let vivo = true;
    const revisar = async () => {
      try {
        const r = await fetch("/api/caja/pedidos-nuevos", { cache: "no-store", signal: AbortSignal.timeout(10000) });
        if (!r.ok || r.redirected) throw new Error("sin sesión");
        const d: { pendientes: number; nuevos: string[] } = await r.json();
        if (!vivo) return;
        fallas.current = 0; setSinConexion(false);
        if (marcar.current) { guardarVistos(d.nuevos); marcar.current = false; }
        const vistos = new Set(leerVistos());
        const antes = new Set(sinVer.current);
        sinVer.current = d.nuevos.filter((id) => !vistos.has(id));
        setHayNuevo(sinVer.current.length > 0);
        window.dispatchEvent(new CustomEvent<EstadoPedidos>(EVENTO_PEDIDOS, { detail: { n: d.pendientes, nuevo: sinVer.current.length > 0 } }));
        if (sinVer.current.some((id) => !antes.has(id))) {
          if (enPedidos) router.refresh();
          try {
            if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
              new Notification("🛒 Pedido nuevo en Benechito", { body: "Ábrelo en la Caja, en Pedidos.", tag: "pedido-nuevo" });
            }
          } catch { /* algunos celulares no lo permiten desde la página */ }
        }
      } catch {
        if (vivo && ++fallas.current >= 3) setSinConexion(true);
      }
    };
    revisar();
    const id = setInterval(revisar, 12000);
    const alVolver = () => { if (document.visibilityState === "visible") revisar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { vivo = false; clearInterval(id); document.removeEventListener("visibilitychange", alVolver); };
  }, [enPOS, enPedidos, router]);

  // Mientras haya un pedido sin ver, la alarma se repite.
  useEffect(() => {
    if (!hayNuevo || !suena) return;
    sonar();
    const id = setInterval(sonar, 8000);
    return () => clearInterval(id);
  }, [hayNuevo, suena, sonar]);

  // Que la pantalla no se apague mientras la Caja está abierta.
  useEffect(() => {
    if (enPOS) return;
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
  }, [enPOS]);

  if (enPOS) return null;

  const activar = async () => {
    despertar();
    try { if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission(); } catch { /* queda el sonido */ }
    try { await ctx.current?.resume(); } catch { /* el aviso rojo sigue a la vista */ }
    sonar(); // que se escuche al activar, recién cuando el equipo ya deja sonar
  };
  const campana = <span className="animate-bounce" aria-hidden>🔔</span>;
  const barra = "flex w-full items-center justify-center gap-2 px-4 py-3 text-center text-sm font-extrabold";

  return (
    <div className="sticky top-[60px] z-10" aria-live="assertive">
      {hayNuevo && (enPedidos
        ? <p className={`${barra} bg-amber-400 text-amber-950`}>{campana} Entró un pedido nuevo. Toca para callarlo.</p>
        : <button type="button" onClick={() => { visto(); router.push("/caja/pedidos"); }} className={`${barra} bg-amber-400 text-amber-950`}>{campana} Entró un pedido nuevo. Toca para verlo.</button>)}
      {suena === false && <button type="button" onClick={activar} className={`${barra} bg-red-700 text-white`}>🔇 Sonido apagado. Toca para activarlo.</button>}
      {sinConexion && <p className={`${barra} bg-red-700 text-white`}>Sin conexión: los pedidos no avisan.</p>}
    </div>
  );
}
