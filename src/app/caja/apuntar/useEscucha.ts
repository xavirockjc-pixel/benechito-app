"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { OidoVentas } from "@/lib/dominio/cuadrar-dia";

type Rec = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number; start: () => void; abort: () => void;
  onresult: ((e: { resultIndex?: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null; onend: (() => void) | null;
};
type ConVoz = { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
/** Si después de "venta" se queda callado este rato, lo que alcanzó a decir se guarda igual. */
const SILENCIO = 7_000;

/**
 * Escucha seguido, después de un toque, y avisa solo de lo que va entre "venta" y "suma". El navegador se corta en
 * cada pausa, así que se vuelve a prender solo. Se apaga al tocar Parar, al salir o si se apaga la pantalla.
 */
export function useEscucha(alOir: (nota: string) => void) {
  const [disponible, setDisponible] = useState(false), [oyendo, setOyendo] = useState(false), [abierta, setAbierta] = useState(false), [error, setError] = useState("");
  const rec = useRef<Rec | null>(null), sigue = useRef(false), oido = useRef(new OidoVentas()), aviso = useRef(alOir), reloj = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { aviso.current = alOir; });

  const parar = useCallback(() => {
    sigue.current = false; clearTimeout(reloj.current);
    const r = rec.current; rec.current = null; r?.abort();
    oido.current.cerrar().forEach((n) => aviso.current(n));
    setOyendo(false); setAbierta(false);
  }, []);
  useEffect(() => {
    const w = window as unknown as ConVoz, t = setTimeout(() => setDisponible(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition)), 0);
    const tapar = () => { if (document.visibilityState === "hidden" && sigue.current) parar(); };
    document.addEventListener("visibilitychange", tapar);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", tapar); parar(); };
  }, [parar]);

  const escuchar = useCallback(() => {
    const w = window as unknown as ConVoz, Voz = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Voz) return;
    sigue.current = true; setError("");
    let fallas = 0;
    const vuelta = () => {
      if (!sigue.current) return;
      const r = new Voz();
      let hasta = 0, fallo = "";
      r.lang = "es-CL"; r.interimResults = false; r.continuous = true; r.maxAlternatives = 1;
      r.onresult = (e) => {
        fallas = 0;
        for (let i = hasta; i < e.results.length; i++) if (e.results[i].isFinal) {
          hasta = i + 1;
          oido.current.oir(e.results[i][0].transcript).forEach((n) => aviso.current(n));
        }
        clearTimeout(reloj.current); setAbierta(oido.current.esperando);
        if (oido.current.esperando) reloj.current = setTimeout(() => { oido.current.cerrar().forEach((n) => aviso.current(n)); setAbierta(false); }, SILENCIO);
      };
      r.onerror = (e) => { fallo = e.error ?? "error"; };
      r.onend = () => {
        if (rec.current !== r) return;
        rec.current = null;
        if (!sigue.current) return;
        const permiso = fallo === "not-allowed" || fallo === "service-not-allowed";
        if (fallo && fallo !== "no-speech" && fallo !== "aborted") fallas += 1;
        if (permiso || fallas >= 4) { parar(); setError(permiso ? "Falta permitir el micrófono en el navegador." : fallo === "network" ? "Para escuchar hace falta internet." : "El micrófono se cortó. Toca Escuchar de nuevo."); return; }
        setTimeout(vuelta, 250 + fallas * 1000);
      };
      try { r.start(); rec.current = r; setOyendo(true); } catch { parar(); setError("No se pudo usar el micrófono."); }
    };
    vuelta();
  }, [parar]);
  return { disponible, oyendo, abierta, error, escuchar, parar };
}
