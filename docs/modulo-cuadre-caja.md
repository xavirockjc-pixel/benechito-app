# Módulo: cuadre automático del cierre de caja

Hace solo lo que el dueño revisaba a mano al final del día.

## Qué hace la cajera (POS y caja normal)
1. Cuenta el efectivo del cajón. Si hubo plata y escribe 0, la app no deja cerrar.
2. Anota el total que marca la máquina de tarjetas. La app lo compara al tiro con las ventas con tarjeta.
3. Si la Caja Vecina está abierta (POS), cuenta su efectivo y el cupo de su máquina en el mismo cierre. Cada caja guarda su plata aparte.
4. Cierra y envía el resumen por WhatsApp, como siempre.

## Qué le llega al dueño
El resumen de siempre + el bloque "🧮 Cuadre": máquina vs tarjeta, efectivo y "Qué revisar":
- Pagos con tarjeta anotados como efectivo (o ventas con tarjeta que no pasaron por la app).
- Plata mezclada con Caja Vecina (por ejemplo, un giro pagado con plata de ventas).
- Venta (o dos) en efectivo que calza con lo que falta.
- Diferencia chica (hasta $1.000): vuelto.
- Fiados del turno y transferencias por revisar.

## Para otros negocios (Panal)
- Lógica pura en `src/lib/dominio/cuadre-caja.ts` (sin base de datos), datos en `cuadre-caja-datos.ts`.
- Se apaga con la variable de entorno `CUADRE_CAJA=off`. Encendido por defecto.
- No cambia la base: el total de la máquina se guarda en las notas del cierre ("Máquina tarjetas: N").
