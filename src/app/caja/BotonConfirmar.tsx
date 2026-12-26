"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

/**
 * El último paso de un cobro. Aparece apagado un instante, para que un doble toque en el botón
 * anterior no lo apriete, y se apaga mientras guarda. Solo él manda la señal de "confirmado".
 */
export default function BotonConfirmar({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  const [listo, setListo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setListo(true), 600); return () => clearTimeout(t); }, []);
  return <button type="submit" name="confirmado" value="si" disabled={!listo || pending} className="l-b !min-h-[60px] !text-xl">{pending ? "Guardando…" : children}</button>;
}
