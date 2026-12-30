import { describe, expect, it } from 'vitest';
import { deserialize, serialize } from './save';
import { simulateOffline } from './offline';
import { placeTunnel, upgrade } from './construction';
import { Feat } from './world';
import { REWARD } from './rewards';
import { made } from './stats';
import type { State } from './types';
import type { ItemId } from './items';
import { audit, census, field, flat, line, mint, put, run } from './helpers';

/** Mina de hierro + carbón → fundición → Nexo, con cintas y un túnel. */
function ironLine(): State {
  const s = flat();
  field(s, -30, -10, 2, Feat.Iron); field(s, -30, 10, 2, Feat.Coal);
  put(s, 'extractor_mineral', -31, -11, 0, 'x_hierro'); put(s, 'extractor_mineral', -31, 9, 0, 'x_carbon');
  const f = put(s, 'fundicion', -15, 0, 0, 'hierro');
  line(s, -29, -11, -15, 0, true); line(s, -29, 9, -15, 1, true);
  line(s, -13, 0, -10, 0); placeTunnel(s, 'tunel1', -9, 0, -5, 0); line(s, -4, 0, -2, 0);
  expect(f.recipe).toBe('hierro');
  return s;
}
const clone = (s: State) => { const c = deserialize(JSON.parse(JSON.stringify(serialize(s)))); c.world = s.world; c.unl = s.unl; for (const e of c.ents.values()) e.rich = s.ents.get(e.id)!.rich; return c; };

describe('guardado', () => {
  it('ida y vuelta exacta: mundo, edificios, cintas cargadas, túneles, recetas, historial', () => {
    const s = ironLine(); run(s, 60); s.world.setFeat(5, 200, 0);
    const a = serialize(s, 1), b = serialize(deserialize(JSON.parse(JSON.stringify(a))), 1);
    expect(b).toEqual(a);
    expect(a.ents.some(e => (e.it?.length ?? 0) > 0)).toBe(true);
  });
  it('la partida cargada sigue produciendo lo mismo que la original', () => {
    const s = ironLine(); run(s, 60); const c = clone(s);
    run(s, 300); run(c, 300);
    expect(Math.abs(c.history.lingote_hierro! - s.history.lingote_hierro!)).toBeLessThanOrEqual(2);
  });
  it('rechaza datos corruptos', () => { expect(() => deserialize({} as never)).toThrow(); });
});

describe('producción offline', () => {
  const cmp = (mk: () => State, sec: number, k: ItemId, tol = 0.05) => {
    const a = mk(); run(a, 120); const b = clone(a);
    const h = a.history[k] ?? 0;
    run(a, sec); simulateOffline(b, sec);
    const live = (a.history[k] ?? 0) - h, off = (b.history[k] ?? 0) - h;
    expect(live).toBeGreaterThan(20);
    expect(off / live, `real ${live}, offline ${off}`).toBeGreaterThan(1 - tol); expect(off / live, `real ${live}, offline ${off}`).toBeLessThan(1 + tol);
  };
  it('coincide con la simulación real en una cadena con túnel (30 min y 2 h)', () => { cmp(ironLine, 1800, 'lingote_hierro'); cmp(ironLine, 7200, 'lingote_hierro'); });
  it('respeta el caudal de la cinta cuando es el cuello de botella', () => {
    cmp(() => { const s = mint(flat()), a = put(s, 'almacen2', -20, -1); a.out = { madera: 1e5 }; line(s, -17, 0, -2, 0); return s; }, 1800, 'madera');
  });
  it('un almacén intermedio no estrangula el flujo y uno vacío no inventa nada', () => {
    const mk = () => { const s = mint(flat()), a = put(s, 'almacen2', -30, -1); a.out = { madera: 5000 }; line(s, -27, 0, -15, 0); put(s, 'almacen', -14, 0); line(s, -12, 0, -2, 0); return s; };
    const s = mk(), t0 = census(s, 'madera'); simulateOffline(s, 86400);
    expect(s.history.madera).toBe(5000); expect(census(s, 'madera')).toBe(t0);
    cmp(mk, 900, 'madera', 0.08);
  });
  it('se detiene por falta de ingredientes o por salida llena, y conserva la materia', () => {
    const s = flat(), a = put(s, 'aserradero', 40, 40); a.inv = { madera: 20 }; const m = census(s, 'madera');
    simulateOffline(s, 86400);
    expect(a.out.tablon).toBe(18); expect(a.inv.madera).toBe(8); expect(census(s, 'madera')).toBe(m - 12);
  });
  it('un material que nadie acepta atasca la cinta también offline', () => {
    const s = flat(); const st = put(s, 'almacen', -20, 0); st.out = { eje: 50, madera: 50 };
    line(s, -18, 0, -11, 0); put(s, 'aserradero', -10, 0); line(s, -8, 0, -2, 0);
    simulateOffline(s, 3600); expect(s.history.tablon).toBeUndefined();
  });
  it('divisores y máquinas mejoradas: coincide con la simulación real', () => {
    cmp(() => {
      const s = flat(), a = put(s, 'almacen2', -40, -1); a.out = { madera: 1e5 }; line(s, -37, 0, -31, 0); put(s, 'divisor', -30, 0);
      line(s, -29, 0, -21, 0); const w = put(s, 'aserradero', -20, 0); for (let i = 0; i < 2; i++) upgrade(s, w, 'eficiencia'); upgrade(s, w, 'procesamiento'); line(s, -18, 0, -2, 0);
      line(s, -30, 1, -30, 5); put(s, 'comercio', -30, 6, 1);
      return s;
    }, 1800, 'tablon');
  });
  it('paga lo contribuido sin ti y respeta las unidades que ya se contribuyeron', () => {
    const s = ironLine(); run(s, 120); const c = s.credits, h = s.history.lingote_hierro!;
    const r = simulateOffline(s, 7200), n = s.history.lingote_hierro! - h;
    expect(r.contributed[0]).toEqual(['lingote_hierro', n]); expect(s.credits - c).toBeCloseTo(n * REWARD.lingote_hierro, 3); expect(audit(s)).toEqual([]);
    const o = flat(), a = put(o, 'almacen', -20, 0); a.out = { madera: 300 }; a.old = { madera: 200 }; made(o, 'madera', 300); o.history.madera = 200; o.ledger.rewarded.madera = 200;
    line(o, -18, 0, -2, 0); const c0 = o.credits; simulateOffline(o, 3600);
    expect(o.history.madera).toBe(300); expect(o.credits - c0).toBeCloseTo(100 * REWARD.madera, 3); expect(a.old).toEqual({}); expect(audit(o)).toEqual([]);
  });
  it('24 h de una fábrica de 4.000 cintas y 300 máquinas se calculan rápido', () => {
    const s = flat();
    for (let i = 0; i < 100; i++) {
      const y = 100 + i * 3; const a = put(s, 'almacen', 0, y); a.out = { madera: 1e6 };
      line(s, 2, y, 21, y); put(s, 'aserradero', 22, y); line(s, 24, y, 43, y); put(s, 'almacen', 44, y);
    }
    const t = performance.now(); simulateOffline(s, 86400); const ms = performance.now() - t;
    console.log(`offline 24 h, ${s.ents.size} entidades: ${ms.toFixed(0)} ms`); expect(ms).toBeLessThan(5000);
  });
});

describe('rendimiento', () => {
  it('10.000 cintas llenas simulan más rápido que el tiempo real', () => {
    const s = flat(); for (let i = 0; i < 100; i++) { const a = put(s, 'almacen', 0, 100 + i * 3); a.out = { madera: 1e6 }; line(s, 2, 100 + i * 3, 101, 100 + i * 3); put(s, 'comercio', 102, 100 + i * 3); }
    run(s, 100); let n = 0; s.ents.forEach(e => (n += e.items.length));
    const t = performance.now(); run(s, 10); const per = (performance.now() - t) / 200;
    console.log(`${s.conveyors.length} cintas, ${n} objetos: ${per.toFixed(2)} ms por tick (presupuesto 50 ms)`); expect(per).toBeLessThan(20);
  }, 60000);
});
