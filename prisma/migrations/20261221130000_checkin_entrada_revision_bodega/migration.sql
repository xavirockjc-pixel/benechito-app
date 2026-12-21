-- Check-in de entrada (cada trabajador al llegar) y revisión de la mañana del bodeguero.
-- Cada campo trae lo normal (rango de temperatura o respuesta esperada) y qué hacer si
-- sale mal; la app avisa al momento y el panel lo muestra en rojo.
-- Idempotente: si ya existen (por id) no se tocan, así lo editado en el panel se respeta.

INSERT INTO "Formulario" ("id", "nombre", "categoria", "rol", "frecuencia", "campos", "orden") VALUES
(
  'checkin_entrada',
  'Check-in de entrada',
  'higiene', 'produccion', 'diaria',
  '[{"id": "manos", "label": "¿Te lavaste las manos con jabón y las secaste?", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "Lávate las manos ahora, antes de tocar cualquier cosa."}, {"id": "cofia", "label": "¿Pelo tomado con cofia y delantal o uniforme limpio?", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "Ponte cofia y delantal limpio antes de entrar a la sala."}, {"id": "implementos", "label": "¿Tienes tus implementos: calzado cerrado, guantes y mascarilla?", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "Pide tus implementos al encargado antes de empezar."}, {"id": "unas", "label": "¿Uñas cortas, sin esmalte, sin anillos ni pulseras?", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "Sácate anillos y pulseras y guárdalos. Si las uñas no están cortas, avisa al encargado."}, {"id": "salud", "label": "¿Llegaste sano? (sin fiebre, vómitos, diarrea ni heridas abiertas en las manos)", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "No toques helado. Avisa al encargado para que te dé otra tarea."}, {"id": "puesto", "label": "¿Tu puesto, mesón y utensilios están limpios para empezar?", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "Limpia y sanitiza tu puesto antes de partir."}]',
  0
),
(
  'revision_bodega_manana',
  'Revisión de la mañana (bodega)',
  'temperatura', 'bodega', 'diaria',
  '[{"id": "t_camara1", "label": "Temperatura cámara de frío 1 (°C)", "tipo": "numero", "requerido": true, "min": -35, "max": -18, "siFalla": "Revisa que la puerta cierre bien y no la abras de más. Si en una hora sigue sobre -18, avisa a Javier y pasa el helado a la otra cámara."}, {"id": "t_camara2", "label": "Temperatura cámara de frío 2 (°C)", "tipo": "numero", "requerido": true, "min": -35, "max": -18, "siFalla": "Revisa que la puerta cierre bien y no la abras de más. Si en una hora sigue sobre -18, avisa a Javier y pasa el helado a la otra cámara."}, {"id": "t_camioneta", "label": "Temperatura camioneta con frío (°C), si sale hoy", "tipo": "numero", "requerido": false, "min": -35, "max": -15, "siFalla": "Enciende el frío antes de cargar. No cargues helado hasta que baje de -15."}, {"id": "duros", "label": "¿Los helados están duros, sin derretir y sin escarcha ni hielo por fuera?", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "Separa ese helado, no lo vendas y avisa a Javier."}, {"id": "envases", "label": "¿Envases y bolsas sanos, bien sellados y con etiqueta?", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "Separa los dañados y anota cuántos en Notas."}, {"id": "vencidos", "label": "¿Hay helado vencido o que vence esta semana?", "tipo": "si_no", "requerido": true, "esperado": "no", "siFalla": "Sepáralo y avisa a Javier para venderlo primero o darlo de baja."}, {"id": "puertas", "label": "¿Las puertas de las cámaras cierran bien y sin hielo acumulado?", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "Avisa hoy para revisar las gomas o descongelar."}, {"id": "maquinas", "label": "¿Las máquinas encienden y funcionan bien? (paleteras, productora, selladoras, dosificadoras)", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "Escribe en Notas cuál falla y avisa al encargado. No la uses hasta que la revisen."}, {"id": "limpieza", "label": "¿Bodega limpia, ordenada y sin señales de plagas?", "tipo": "si_no", "requerido": true, "esperado": "si", "siFalla": "Ordena y limpia. Si ves plagas, avisa a Javier hoy."}]',
  0
)
ON CONFLICT ("id") DO NOTHING;

-- El check-in de entrada reemplaza al checklist antiguo de higiene personal (mismas
-- preguntas, ahora por trabajador). Se desactiva, no se borra: se reactiva desde el panel.
UPDATE "Formulario" SET "activo" = false WHERE "id" = 'bpm_higiene_personal';
