"use client";

import { useEffect } from "react";
import { PYA_SCRIPT } from "./estilos";

/** Corre el script del formulario cuando se llega navegando dentro de la app (ahí el
 *  navegador no ejecuta los <script> del HTML) y cada vez que hay un formulario nuevo. */
export default function Activar({ marca }: { marca: string }) {
  useEffect(() => {
    const s = document.createElement("script");
    s.text = PYA_SCRIPT;
    document.body.appendChild(s);
    s.remove();
  }, [marca]);
  return null;
}
