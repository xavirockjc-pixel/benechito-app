// Pruebas del dictado por voz de la app vendedor y Bodega (src/lib/dominio/voz.ts).
// Correr con: node scripts/probar-voz.mjs   (Node 22 lee el .ts directo)
import { test } from "node:test";
import assert from "node:assert/strict";
import { interpretarComandoVenta as voz } from "../src/lib/dominio/voz.ts";

const lista = (...n) => n.map((nombre) => ({ id: nombre, nombre }));
// Nombres reales: app vendedor (productos de ruta) y Bodega / Caja > Distribución (lista general).
const VENDEDOR = lista("Tú y Yo", "Tú y Yo de agua", "Paletas de leche surtidas", "Paletas de agua surtidas", "Postres sueltos", "Bacha 5 litros");
const BODEGA = lista("Tú y Yo Surtido", "Tú y Yo Tradicional", "Tú y Yo de Agua", "Paleta de Agua", "Paleta de Leche", "Paleta Premium", "Postre 500 ml", "Trufas");
const dice = (frase, prods) => voz(frase, prods).map((c) => `${c.delta} ${c.nombre}`).join(" + ");

for (const [nombre, prods] of [["Bodega", BODEGA], ["Bodega, de agua primero", [...BODEGA].reverse()]]) {
  test(`${nombre}: cada Tú y Yo a su variante`, () => {
    assert.equal(dice("dos tú y yo surtido", prods), "2 Tú y Yo Surtido");
    assert.equal(dice("cinco tú y yo tradicional", prods), "5 Tú y Yo Tradicional");
    assert.equal(dice("tres tú y yo de agua", prods), "3 Tú y Yo de Agua");
    assert.equal(dice("cincuenta tuyo de agua", prods), "50 Tú y Yo de Agua");
  });
  test(`${nombre}: "tú y yo" a secas nunca es el de agua`, () => {
    for (const f of ["diez tú y yo", "veinte tuyos", "cincuenta y tres tú y yo"]) {
      const r = voz(f, prods);
      assert.equal(r.length, 1, f);
      assert.notEqual(r[0].nombre, "Tú y Yo de Agua", f);
      assert.ok(r[0].nombre.startsWith("Tú y Yo"), f);
    }
    assert.equal(voz("cincuenta y tres tú y yo", prods)[0].delta, 53);
  });
  test(`${nombre}: paletas y varios seguidos`, () => {
    assert.equal(dice("cuatro paletas de agua", prods), "4 Paleta de Agua");
    assert.equal(dice("dos paletas de leche", prods), "2 Paleta de Leche");
    assert.equal(dice("dos tú y yo surtido y tres tú y yo de agua y una paleta de leche", prods), "2 Tú y Yo Surtido + 3 Tú y Yo de Agua + 1 Paleta de Leche");
    assert.equal(dice("tres tú y yo de agua y dos paletas de agua", prods), "3 Tú y Yo de Agua + 2 Paleta de Agua");
  });
}

for (const [nombre, prods] of [["App vendedor", VENDEDOR], ["App vendedor, de agua primero", [...VENDEDOR].reverse()]]) {
  test(`${nombre}: Tú y Yo, de agua y paletas`, () => {
    assert.equal(dice("diez tú y yo", prods), "10 Tú y Yo");
    assert.equal(dice("dos tú y yo surtido", prods), "2 Tú y Yo");
    assert.equal(dice("tres tú y yo de agua", prods), "3 Tú y Yo de agua");
    assert.equal(dice("veinte tú y yo y diez paletas de agua", prods), "20 Tú y Yo + 10 Paletas de agua surtidas");
    assert.equal(dice("dos tú y yo y tres tú y yo de agua y una paleta de leche", prods), "2 Tú y Yo + 3 Tú y Yo de agua + 1 Paletas de leche surtidas");
    assert.equal(dice("quita un tú y yo de agua", prods), "-1 Tú y Yo de agua");
  });
}

test("Sin Tú y Yo de agua en la lista también funciona", () => {
  const antes = lista("Tú y Yo Surtido", "Tú y Yo Tradicional", "Paleta de Agua", "Paleta de Leche", "Trufas");
  assert.equal(dice("tres trufas y dos paletas de leche", antes), "3 Trufas + 2 Paleta de Leche");
  assert.equal(dice("dos tú y yo tradicional", antes), "2 Tú y Yo Tradicional");
  assert.equal(dice("cuatro paletas de agua", antes), "4 Paleta de Agua");
});
