"use client";

import { usePathname } from "next/navigation";

/**
 * Oculta su contenido en las rutas indicadas (comparación exacta).
 * Se usa para no repetir el aviso de apertura en la propia pantalla /caja,
 * que ya muestra el flujo guiado para abrir el día.
 */
export default function OcultarEnRutas({ rutas, children }: { rutas: string[]; children: React.ReactNode }) {
  const pathname = usePathname();
  if (rutas.includes(pathname)) return null;
  return <>{children}</>;
}
