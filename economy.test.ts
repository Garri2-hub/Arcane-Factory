import { describe, expect, it } from 'vitest';
import { newGame } from './game';
import { REWARD } from './rewards';
import { BUILDING } from './buildings';
import { Feat } from './world';
import type { State } from './types';
import { deserialize, migrate, serialize } from './save';
import { rewardOf } from './economy';
import { collect, withdraw } from './inventory';
import { store } from './machines';
import { deliver, deliverAll } from './nexus';
import { checkLine, checkPlace, demolish, place, placeLine, planPath } from './construction';
import raw from './partida-v1.json?raw';
import { audit, field, flat, give, line, put, run } from './helpers';

const reload = (s: State) => deserialize(JSON.parse(JSON.stringify(serialize(s))));
const world = () => { const s = flat(); s.inventory = {}; s.credits = 1000; return s; };

describe('contribuciones automáticas', () => {
  it('contribuir paga al instante, suma al historial y no gasta el material', () => {
    const s = newGame(9), c = s.credits; s.inventory = {};
    give(s, { escudo: 3, madera: 500 });
    expect(s.history).toEqual({}); expect(s.credits).toBe(c); // tenerlo no es contribuirlo
    expect(deliver(s, 'escudo')).toEqual({ n: 3, cr: 3 * REWARD.escudo });
    expect(s.history).toEqual({ escudo: 3 }); expect(s.inventory.escudo).toBe(3); expect(s.fresh.escudo).toBeUndefined();
    expect(s.credits - c).toBeCloseTo(3 * REWARD.escudo);
    deliverAll(s); expect(s.inventory.madera).toBe(500); expect(s.history.madera).toBe(500);
  });
  it('repetir la contribución no paga ni duplica el historial', () => {
    const s = world(); give(s, { eje: 10 }); deliverAll(s); const c = s.credits;
    for (let i = 0; i < 5; i++) expect(deliverAll(s)).toEqual({ n: 0, cr: 0 });
    expect(s.credits).toBe(c); expect(s.history.eje).toBe(10); expect(audit(s)).toEqual([]);
  });
  it('una línea que llega al Nexo paga sola y deja el material disponible', () => {
    const s = world(), n = [...s.ents.values()][0]; s.inventory = { madera: 500, piedra: 500 };
    field(s, n.x - 10, n.y + 1, 1, Feat.Iron); put(s, 'extractor_mineral', n.x - 10, n.y + 1, 0, 'x_hierro'); line(s, n.x - 8, n.y + 1, n.x - 1, n.y + 1);
    const c = s.credits; run(s, 120);
    const h = s.history.mineral_hierro!; expect(h).toBeGreaterThan(20);
    expect(s.inventory.mineral_hierro).toBe(h); expect(s.fresh.mineral_hierro).toBeUndefined();
    expect(s.credits - c).toBeCloseTo(h * REWARD.mineral_hierro, 5); expect(s.ledger.rewarded.mineral_hierro).toBe(h); expect(audit(s)).toEqual([]);
  });
  it('dar vueltas al mismo material por almacén y cinta no vuelve a pagar', () => {
    const s = flat(), n = [...s.ents.values()][0]; s.inventory.eje = 0; give(s, { eje: 40 }); deliverAll(s);
    const a = put(s, 'almacen', n.x - 8, n.y + 1); line(s, n.x - 6, n.y + 1, n.x - 1, n.y + 1);
    for (let i = 0; i < 4; i++) {
      const c = s.credits, w = withdraw(s, 'eje', 40); expect(w).toEqual({ n: 40, old: 40 });
      store(s, a, 'eje', w.n, w.old); run(s, 40);
      expect(s.inventory.eje).toBe(40); expect(s.credits).toBe(c); expect(s.history.eje).toBe(40);
    }
    expect(audit(s)).toEqual([]);
  });
  it('mezclar unidades nuevas y contribuidas paga solo las nuevas', () => {
    const s = flat(), n = [...s.ents.values()][0]; s.inventory.eje = 0; give(s, { eje: 10 }); deliverAll(s); give(s, { eje: 5 });
    const a = put(s, 'almacen', n.x - 8, n.y + 1); line(s, n.x - 6, n.y + 1, n.x - 1, n.y + 1);
    const w = withdraw(s, 'eje', 15); store(s, a, 'eje', w.n, w.old); const c = s.credits; run(s, 30);
    expect(s.credits - c).toBeCloseTo(5 * REWARD.eje, 5); expect(s.history.eje).toBe(15); expect(audit(s)).toEqual([]);
  });
  it('guardar en almacenes, cambiar receta o derribar conserva la marca', () => {
    const s = world(); s.inventory = { madera: 200, piedra: 200 }; give(s, { eje: 30 }); deliverAll(s); give(s, { eje: 4 });
    const a = put(s, 'almacen', 40, 40), w = withdraw(s, 'eje', 34); store(s, a, 'eje', w.n, w.old);
    expect(a.old.eje).toBe(30); demolish(s, a);
    expect(s.inventory.eje).toBe(34); expect(s.fresh.eje).toBe(4);
    const b = put(s, 'almacen', 40, 40), v = withdraw(s, 'eje', 34); store(s, b, 'eje', v.n, v.old); collect(s, b, 'out');
    expect(s.fresh.eje).toBe(4); expect(audit(s)).toEqual([]);
  });
  it('el puesto comercial paga solo producción nueva y devuelve lo ya contribuido', () => {
    const s = flat(), t = put(s, 'comercio', 40, 40); s.inventory.eje = 0; give(s, { eje: 6 }); deliver(s, 'eje', 4);
    const w = withdraw(s, 'eje', 6), c = s.credits; store(s, t, 'eje', w.n, w.old);
    expect(s.credits - c).toBeCloseTo(2 * REWARD.eje); expect(s.inventory.eje).toBe(4); expect(s.history.eje).toBe(4); expect(audit(s)).toEqual([]);
  });
  it('construir y derribar no da dinero ni convierte material viejo en nuevo', () => {
    const s = flat(); give(s, { madera: 100 }); const c = s.credits, f = s.fresh.madera;
    for (let i = 0; i < 20; i++) demolish(s, put(s, 'almacen', 40, 40));
    deliverAll(s); expect(s.credits - c).toBeCloseTo(f! * REWARD.madera); expect(audit(s)).toEqual([]);
  });
  it('el libro frena cualquier pago por encima de lo producido, aunque una marca se pierda', () => {
    const s = world(); give(s, { eje: 5 }); deliverAll(s); const c = s.credits;
    s.fresh.eje = 5; deliverAll(s); // fallo simulado
    expect(s.credits).toBe(c); expect(s.history.eje).toBe(5);
  });
  it('la bonificación comercial se aplica a la recompensa', () => {
    const s = world(); s.unl.bonus.venta = 0.5; expect(rewardOf(s, 'eje')).toBeCloseTo(REWARD.eje * 1.5);
  });
});

describe('guardado de la economía', () => {
  it('guardar y cargar muchas veces no duplica dinero, historial ni recompensas', () => {
    let s = world(); s.inventory = { madera: 300, piedra: 300 }; const n = [...s.ents.values()][0];
    give(s, { eje: 20, madera: 50 }); deliver(s, 'eje', 12);
    const a = put(s, 'almacen', n.x - 8, n.y + 1); line(s, n.x - 6, n.y + 1, n.x - 1, n.y + 1); const w = withdraw(s, 'eje', 15); store(s, a, 'eje', w.n, w.old); run(s, 2);
    const c = s.credits, b = serialize(s, 1);
    expect(b.ents.some(e => e.it?.some((v, i) => i % 5 === 4 && v === 1))).toBe(true); // hay objetos marcados en la cinta
    for (let i = 0; i < 6; i++) s = reload(s);
    expect(serialize(s, 1)).toEqual(b); expect(s.unl.bonus.venta).toBeCloseTo(0.15); // las tecnologías vuelven con su bonificación
    for (let i = 0; i < 6; i++) { s = reload(s); deliverAll(s); }
    run(s, 40); deliver(s, 'eje');
    expect(s.history.eje).toBe(20); expect(s.credits).toBeCloseTo(c + (8 * REWARD.eje + 50 * REWARD.madera) * 1.15, 5); expect(audit(s)).toEqual([]);
  });
});

describe('partidas de la versión 1', () => {
  const v1 = () => JSON.parse(raw);
  it('se abre una partida antigua real sin perder progreso', () => {
    const d = v1(), s = deserialize(d), { paid } = migrate(v1());
    expect(d.v).toBe(1); expect(s.history).toEqual(d.history); expect([...s.techs]).toEqual(d.techs); expect(s.ents.size).toBe(d.ents.length);
    for (const k of new Set([...Object.keys(d.backpack), ...Object.keys(d.reserve)])) expect(s.inventory[k as 'eje'], k).toBe((d.backpack[k] ?? 0) + (d.reserve[k] ?? 0));
    expect(s.fresh).toEqual(d.backpack); expect(paid).toBeGreaterThan(0); expect(s.credits).toBeCloseTo(d.credits + paid);
    expect(audit(s)).toEqual([]);
    let belt = 0; for (const e of s.ents.values()) belt += e.items.length;
    expect(belt).toBe(d.ents.reduce((a: number, e: { it?: number[] }) => a + (e.it?.length ?? 0) / 4, 0));
  });
  it('la migración ocurre una sola vez: guardar y volver a cargar no paga de nuevo', () => {
    const s = deserialize(v1()), r = reload(reload(s));
    expect(r.credits).toBe(s.credits); expect(r.ledger).toEqual(s.ledger); expect(migrate(serialize(s)).paid).toBe(0);
  });
  it('la fábrica antigua sigue produciendo, contribuyendo y cobrando', () => {
    const s = deserialize(v1()), h = s.history.madera ?? 0, c = s.credits; run(s, 180);
    expect(s.credits).toBeGreaterThan(c); expect(Object.values(s.history).reduce((a, b) => a + b!, 0)).toBeGreaterThan(h); expect(audit(s)).toEqual([]);
  });
});

describe('colocación', () => {
  const def = BUILDING.cinta1;
  it('una línea se construye entera o no se construye', () => {
    const s = flat(); put(s, 'almacen', 45, 40);
    const p = planPath(s, 40, 40, 50, 40, 0, false), k = checkLine(s, def, p), n = s.ents.size;
    expect(k.ok).toBe(false); expect(k.why).toBe('Casilla ocupada'); expect(k.cells.filter(x => !x).length).toBe(2);
    expect(placeLine(s, def, p)).toBe(0); expect(s.ents.size).toBe(n);
    const q = planPath(s, 40, 44, 50, 44, 0, false); expect(checkLine(s, def, q)).toMatchObject({ ok: true, build: 11 }); expect(placeLine(s, def, q)).toBe(11);
  });
  it('no deja cortar otra cinta por la mitad ni gastar de más', () => {
    const s = flat(); line(s, 45, 35, 45, 45, true);
    expect(checkLine(s, def, planPath(s, 40, 40, 50, 40, 0, false)).why).toMatch(/túnel/);
    s.inventory.madera = 5; const p = planPath(s, 40, 50, 49, 50, 0, false);
    expect(checkLine(s, def, p).why).toMatch(/Faltan/); expect(placeLine(s, def, p)).toBe(0); expect(s.inventory.madera).toBe(5);
  });
  it('colocar descuenta el coste exacto y rechaza solapes', () => {
    const s = flat(), c = s.credits, m = s.inventory.madera!; const d = BUILDING.almacen;
    expect(place(s, 'almacen', 40, 40, 1)).toBeTruthy(); expect(c - s.credits).toBe(d.cost.cr); expect(m - s.inventory.madera!).toBe(d.cost.items.madera);
    expect(s.ledger.spent.construccion).toBe(d.cost.cr);
    expect(checkPlace(s, d, 41, 41, 0)).toEqual({ ok: false, why: 'Casilla ocupada' }); expect(place(s, 'almacen', 41, 41, 0)).toBeNull(); expect(c - s.credits).toBe(d.cost.cr);
  });
});

