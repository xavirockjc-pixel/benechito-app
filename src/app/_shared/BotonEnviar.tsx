"use client";

import { useFormStatus } from "react-dom";

/**
 * Botón de formulario que se desactiva mientras se envía. Evita que un doble toque
 * haga la acción dos veces (por ejemplo, abrir dos cajas).
 */
export default function BotonEnviar({ children, className, enviando, disabled = false }: { children: React.ReactNode; className?: string; enviando?: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || disabled} className={className}>
      {pending ? enviando ?? "Guardando…" : children}
    </button>
  );
}
