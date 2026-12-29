"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* Tipos mínimos del dictado del navegador (Web Speech API). */
type Resultado = { isFinal: boolean; 0: { transcript: string } };
type Rec = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { results: ArrayLike<Resultado> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null; onend: (() => void) | null;
};
type ConVoz = { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };

/**
 * Dictado en español: muestra lo que va oyendo y entrega la frase completa al terminar. El navegador corta
 * en cada pausa: si `alTerminar` devuelve true, sigue escuchando la frase que viene hasta que se toque Listo,
 * se quede callado o ya no se entienda.
 */
export function useDictado(alTerminar: (texto: string) => boolean | void) {
  const [disponible, setDisponible] = useState(false);
  const [oyendo, setOyendo] = useState(false);
  const [oido, setOido] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<Rec | null>(null), parado = useRef(false);
  const fin = useRef(alTerminar);
  useEffect(() => { fin.current = alTerminar; });
  useEffect(() => {
    const w = window as unknown as ConVoz;
    const t = setTimeout(() => setDisponible(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition)), 0);
    return () => { clearTimeout(t); parado.current = true; rec.current?.abort(); };
  }, []);

  const dictar = useCallback(() => {
    if (rec.current) { parado.current = true; rec.current.stop(); return; } // segundo toque: terminé
    const w = window as unknown as ConVoz, Voz = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Voz) return;
    parado.current = false;
    const escuchar = (vuelta: number) => {
      const r = new Voz();
      r.lang = "es-CL"; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
      let texto = "", fallo = "";
      r.onresult = (e) => { texto = Array.from(e.results, (x) => x[0].transcript).join(" ").trim(); setOido(texto); };
      r.onerror = (e) => { fallo = e.error ?? "error"; };
      r.onend = () => {
        rec.current = null; setOido("");
        if (texto && fin.current(texto) === true && !parado.current && vuelta < 20 && escuchar(vuelta + 1)) return;
        setOyendo(false);
        if (!texto && vuelta === 0 && fallo !== "aborted") setError(fallo === "not-allowed" || fallo === "service-not-allowed" ? "Falta permitir el micrófono en el navegador." : fallo === "network" ? "Para dictar hace falta internet." : "No escuché nada. Prueba de nuevo.");
      };
      try { r.start(); rec.current = r; setOyendo(true); return true; } catch { return false; }
    };
    setError(""); setOido("");
    if (!escuchar(0)) setError("No se pudo usar el micrófono.");
  }, []);
  /** Deja de escuchar sin tocar Listo: lo que alcanzó a oír entra igual. */
  const parar = useCallback(() => { parado.current = true; rec.current?.stop(); }, []);
  return { disponible, oyendo, oido, error, dictar, parar };
}
