import { describe, expect, it } from 'vitest';
import { newGame, step } from './game';
import { SPACING, TPS } from './types';
import { batchOf, machineTick, setRecipe, countSources } from './machines';
import { checkPlace, checkTunnel, demolish, explore, gather, place, placeTunnel, upgrade } from './construction';
import { deliver, deliverAll } from './nexus';
import { research, techStatus } from './progression';
import { sellReserve, setSell } from './economy';
import { BUILDING } from './buildings';
import { TECH } from './techs';
import { Feat, World } from './world';
import { census, field, flat, line, put, run } from './helpers';
import type { BeltItem } from './types';
import type { ItemId } from './items';

const it_ = (k: ItemId, p: number): BeltItem => ({ k, p, m: 0, f: 0 });

describe('mundo', () => {
  it('la misma semilla da el mismo mundo y semillas distintas no', () => {
    const a = new World(42), b = new World(42), c = new World(43);
    let same = true, diff = false;
    for (let y = -60; y < 60; y++) for (let x = -60; x < 60; x++) {
      if (a.terrain(x, y) !== b.terrain(x, y) || a.feat(x, y) !== b.feat(x, y)) same = false;
      if (a.terrain(x, y) !== c.terrain(x, y)) diff = true;
    }
    expect(same).toBe(true); expect(diff).toBe(true);
  });
  it('100 semillas: dos Nexos edificables y todos los recursos iniciales alcanzables', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const s = newGame(seed), w = s.world;
      const n = [...s.ents.values()].filter(e => e.def.kind === 'nexus');
      expect(n.length).toBe(2);
      for (const e of n) for (let j = -2; j < 5; j++) for (let i = -2; i < 5; i++) expect(w.buildable(e.x + i, e.y + j), `semilla ${seed}`).toBe(true);
      const c: Record<string, number> = {};
      for (let y = -24; y < 24; y++) for (let x = -24; x < 24; x++) for (const k of ['tree', 'stone', 'iron', 'copper', 'coal', 'sand'] as const) if (w.isSource(x, y, k)) c[k] = (c[k] ?? 0) + 1;
      for (const k of ['tree', 'stone', 'iron', 'copper', 'coal', 'sand']) expect(c[k] ?? 0, `${k} semilla ${seed}`).toBeGreaterThan(14);
      let arc = 0;
      for (let y = -20; y < 24; y++) for (let x = -20; x < 24; x++) if (w.isSource(n[1].x + x, n[1].y + y, 'arcane')) arc++;
      expect(arc, `arcano semilla ${seed}`).toBeGreaterThan(14);
    }
  });
  it('descarga chunks lejanos y conserva los cambios al volver', () => {
    const w = new World(5);
    w.setFeat(3, 3, Feat.Ruin);
    for (let i = 0; i < 1500; i++) w.chunk(i + 50, 900);
    expect(w.loaded).toBeLessThan(1000);
    expect(w.feat(3, 3)).toBe(Feat.Ruin);
  });
});

describe('extracción', () => {
  it('produce según la abundancia y se detiene al llenarse sin perder nada', () => {
    const s = flat(); field(s, 10, 10, 1, Feat.Iron); // 9 de 14 casillas → 64 %
    const e = put(s, 'extractor_mineral', 10, 10, 0, 'x_hierro');
    expect(countSources(s, 10, 10, 2, 2, 'x_hierro')).toBe(9);
    run(s, 40);
    expect(e.out.mineral_hierro).toBeGreaterThanOrEqual(12); expect(e.out.mineral_hierro).toBeLessThanOrEqual(13);
    run(s, 60);
    expect(e.out.mineral_hierro).toBe(20); expect(e.state).toBe('blocked');
  });
  it('no se puede construir un extractor sin recursos cerca', () => {
    const s = flat();
    expect(checkPlace(s, BUILDING.extractor_madera, 30, 30, 0).ok).toBe(false);
  });
});

describe('producción', () => {
  it('consume los ingredientes al 100 %, no antes', () => {
    const s = flat(), e = put(s, 'aserradero', 10, 10);
    e.inv = { madera: 2 };
    run(s, 3.9);
    expect(e.state).toBe('working'); expect(e.inv.madera).toBe(2); expect(e.out.tablon).toBeUndefined();
    run(s, 0.2);
    expect(e.inv.madera).toBeUndefined(); expect(e.out.tablon).toBe(3); expect(e.state).toBe('waiting');
  });
  it('con la salida llena se bloquea sin consumir', () => {
    const s = flat(), e = put(s, 'aserradero', 10, 10);
    e.inv = { madera: 10 }; e.out = { tablon: 18 };
    run(s, 20);
    expect(e.state).toBe('blocked'); expect(e.inv.madera).toBe(10); expect(e.out.tablon).toBe(18);
  });
  it('estados: sin receta, detenida y vuelta a producir', () => {
    const s = flat(), e = put(s, 'fundicion', 10, 10);
    run(s, 0.1); expect(e.state).toBe('norecipe');
    setRecipe(s, e, 'hierro'); e.inv = { mineral_hierro: 4, carbon: 2 }; e.paused = true;
    run(s, 10); expect(e.state).toBe('stopped'); expect(e.inv.mineral_hierro).toBe(4);
    e.paused = false; run(s, 9); expect(e.out.lingote_hierro).toBe(4);
  });
  it('cambiar de receta devuelve los materiales a la mochila', () => {
    const s = flat(), e = put(s, 'fundicion', 10, 10, 0, 'hierro');
    e.inv = { mineral_hierro: 7 }; e.out = { lingote_hierro: 3 };
    setRecipe(s, e, 'cobre');
    expect(s.backpack).toEqual({ mineral_hierro: 7, lingote_hierro: 3 });
  });
  it('mejoras: velocidad, procesamiento, eficiencia y ahorro hacen lo que dicen', () => {
    const s = flat(), e = put(s, 'aserradero', 10, 10);
    for (const u of ['velocidad', 'procesamiento', 'eficiencia', 'consumo'] as const) for (let i = 0; i < 3; i++) expect(upgrade(s, e, u)).toBe(true);
    expect(upgrade(s, e, 'velocidad')).toBe(false); expect(batchOf(e)).toBe(4);
    let used = 0, made = 0;
    for (let i = 0; i < 400 * TPS; i++) { const b = e.inv.madera ?? 0; if (b < 20) { e.inv.madera = 40; used += 40 - b; } e.out = {}; const m0 = e.made; machineTick(s, e); made += e.made - m0; }
    used -= e.inv.madera!;
    const cycles = 400 / (4 / 1.75);
    expect(made / (cycles * 12)).toBeCloseTo(1.18, 1); expect(used / (cycles * 8)).toBeCloseTo(0.82, 1);
  });
});

describe('cintas', () => {
  it('conserva orden, identidad y separación, y se acumula al bloquearse', () => {
    const s = flat(), b = line(s, 10, 10, 19, 10), seq: ItemId[] = ['madera', 'piedra', 'carbon', 'vidrio', 'eje'];
    let n = 0;
    for (let t = 0; t < 40 * TPS; t++) { const f = b[0], l = f.items.at(-1); if (n < 60 && (!l || l.p >= SPACING)) { f.items.push(it_(seq[n % 5], 0)); n++; } step(s); }
    const all = [...b].reverse().flatMap(e => e.items);
    expect(all.length).toBe(n); expect(n).toBe(21); // 10 casillas × 2 objetos, más el que espera en el borde
    all.forEach((o, i) => expect(o.k).toBe(seq[i % 5]));
    for (const e of b) for (let i = 1; i < e.items.length; i++) expect(e.items[i - 1].p - e.items[i].p).toBeGreaterThanOrEqual(SPACING);
  });
  it('el caudal coincide con el anunciado en los tres niveles', () => {
    for (const [id, rate] of [['cinta1', 3], ['cinta2', 6], ['cinta3', 10]] as const) {
      const s = flat(), st = put(s, 'almacen', 10, 10); st.out = { madera: 1e6 };
      line(s, 12, 10, 19, 10, false, id); put(s, 'comercio', 20, 10);
      run(s, 20); const c = s.credits; run(s, 60);
      expect((s.credits - c) / 60 / rate, id).toBeGreaterThan(0.97); expect((s.credits - c) / 60 / rate).toBeLessThan(1.03);
    }
  });
  it('una incorporación lateral saturada reparte el turno entre las dos entradas', () => {
    const s = flat(), a = put(s, 'almacen', 10, 10), c = put(s, 'almacen', 14, 5, 1);
    a.out = { madera: 1e5 }; c.out = { piedra: 1e5 };
    line(s, 12, 10, 19, 10); line(s, 15, 7, 15, 10); put(s, 'comercio', 20, 10);
    run(s, 120);
    const wa = 1e5 - census(s, 'madera') + 1e6, wc = 1e5 - census(s, 'piedra') + 1e6;
    expect(Math.abs(wa - wc)).toBeLessThan(120); expect(wa).toBeGreaterThan(100);
  });
  it('no entra en máquinas por lados sin puerto', () => {
    const s = flat(), m = put(s, 'aserradero', 14, 10), b = line(s, 14, 6, 14, 9); // llega por arriba
    b[0].items.push(it_('madera', 0)); run(s, 20);
    expect(m.inv.madera).toBeUndefined(); expect(b.at(-1)!.items.length).toBe(1);
  });
  it('divisor reparte a partes iguales; filtro y distribuidor clasifican', () => {
    const go = (id: string, cfg?: (ItemId | '*' | null)[]) => {
      const s = flat(), st = put(s, 'almacen', 10, 10); st.out = { madera: 300, piedra: 300, carbon: 300 };
      line(s, 12, 10, 14, 10); const r = put(s, id, 15, 10, 0); if (cfg) r.cfg = cfg;
      const d = [[16, 10, 20, 10], [15, 11, 15, 14], [15, 9, 15, 6]].map(([a, b, c, e], i) => { line(s, a, b, c, e); const p = ([[21, 10, 0], [15, 15, 1], [14, 4, 3]] as const)[i]; return put(s, 'almacen', p[0], p[1], p[2]); });
      run(s, 180); return d.map(x => x.out);
    };
    const t = go('divisor').map(o => Object.values(o).reduce((a, b) => a + b!, 0));
    expect(Math.max(...t) - Math.min(...t)).toBeLessThan(5);
    const f = go('filtro', ['madera']);
    expect(Object.keys(f[0])).toEqual(['madera']); expect(f[1].madera).toBeUndefined(); expect(f[2].madera).toBeUndefined(); expect((f[1].piedra ?? 0) + (f[2].piedra ?? 0)).toBeGreaterThan(100);
    const q = go('distribuidor', ['carbon', 'piedra', '*']);
    expect(q.map(o => Object.keys(o))).toEqual([['carbon'], ['piedra'], ['madera']]);
  });
  it('una rama atascada de un divisor no detiene a las demás', () => {
    const s = flat(), a = put(s, 'almacen', 10, 10); a.out = { madera: 5000 };
    line(s, 12, 10, 14, 10); put(s, 'divisor', 15, 10); line(s, 15, 11, 15, 14); line(s, 16, 10, 20, 10); put(s, 'comercio', 21, 10);
    run(s, 60); const c = s.credits; run(s, 60); expect((s.credits - c) / 60).toBeGreaterThan(2.9);
  });
  it('mejorar una cinta conserva los objetos que llevaba', () => {
    const s = flat(), b = line(s, 10, 10, 12, 10); b[1].items.push(it_('eje', 100));
    const n = put(s, 'cinta2', 11, 10, 0);
    expect(n.items.length).toBe(1); expect(s.backpack.eje).toBeUndefined();
  });
});

describe('túneles', () => {
  it('conserva orden e identidad y cruza bajo cintas', () => {
    const s = flat(), cross = line(s, 15, 5, 15, 15), a = line(s, 10, 10, 11, 10);
    const t = placeTunnel(s, 'tunel1', 12, 10, 18, 10)!; expect(t).toBeTruthy();
    const out = line(s, 19, 10, 25, 10), seq: ItemId[] = ['madera', 'eje', 'vidrio', 'carbon'];
    for (let i = 0; i < 8; i++) { a[0].items.push(it_(seq[i % 4], 0)); run(s, 0.5); }
    run(s, 20);
    expect([...out].reverse().flatMap(e => e.items).map(i => i.k)).toEqual([...seq, ...seq]);
    expect(cross.every(c => !c.items.length)).toBe(true);
  });
  it('respeta alcance, rectitud y edificios; derribar una boca quita la pareja y devuelve la carga', () => {
    const s = flat(), d = BUILDING.tunel1;
    expect(checkTunnel(s, d, 10, 10, 17, 10).ok).toBe(false); expect(checkTunnel(s, d, 10, 10, 12, 12).ok).toBe(false);
    put(s, 'almacen', 12, 10); expect(checkTunnel(s, d, 10, 10, 15, 10).ok).toBe(false);
    const t = placeTunnel(s, 'tunel1', 10, 20, 15, 20)!; t.items.push(it_('eje', 500));
    demolish(s, s.ents.get(t.pair)!);
    expect(s.ents.has(t.id)).toBe(false); expect(s.backpack.eje).toBe(1);
  });
});

describe('Nexo, economía y progresión', () => {
  it('registra solo lo entregado; gastar o vender no baja el historial', () => {
    const s = newGame(9);
    s.backpack = { escudo: 3, madera: 500 };
    deliver(s, 'escudo', 3);
    expect(s.history).toEqual({ escudo: 3 });
    deliverAll(s); expect(s.history.madera).toBe(500);
    sellReserve(s, 'madera', 400); expect(s.history.madera).toBe(500); expect(s.reserve.madera).toBe(220);
  });
  it('acepta mezclas por sus cuatro entradas y ambos Nexos comparten historial', () => {
    const s = flat(), [n1, n2] = [...s.ents.values()];
    const l = [line(s, n1.x - 5, n1.y + 1, n1.x - 1, n1.y + 1), line(s, n1.x + 7, n1.y + 1, n1.x + 3, n1.y + 1), line(s, n1.x + 1, n1.y - 5, n1.x + 1, n1.y - 1), line(s, n1.x + 1, n1.y + 7, n1.x + 1, n1.y + 3), line(s, n2.x - 5, n2.y + 1, n2.x - 1, n2.y + 1)];
    for (const b of l) b[0].items.push(it_('madera', 240), it_('eje', 120), it_('carbon', 0));
    run(s, 15);
    expect(s.history).toEqual({ madera: 5, eje: 5, carbon: 5 });
  });
  it('venta automática respeta la reserva mínima', () => {
    const s = newGame(9); setSell(s, 'madera', true, 50); const c = s.credits;
    run(s, 2); expect(s.reserve.madera).toBe(50); expect(s.credits - c).toBe(70);
  });
  it('los desbloqueos exigen historial, prerrequisitos y nivel, y no gastan el historial', () => {
    const s = newGame(9);
    expect(research(s, 'ext1')).toBe(false);
    s.backpack = { madera: 40, piedra: 30 }; deliverAll(s);
    expect(techStatus(s, TECH.ext1)).toBe('ready'); expect(research(s, 'ext1')).toBe(true);
    expect(s.unl.buildings.has('extractor_mineral')).toBe(true); expect(s.history.madera).toBe(40);
    expect(techStatus(s, TECH.ext2)).toBe('locked'); // faltan 3 tecnologías de nivel 1
  });
  it('construir y derribar no crea ni destruye valor, ni infla el historial', () => {
    const s = newGame(9), c = s.credits;
    let e = null; for (let x = 4; x < 14 && !e; x++) for (let y = -8; y < 12 && !e; y++) e = place(s, 'comercio', x, y, 0);
    expect(s.credits).toBe(c - 60); demolish(s, e!);
    expect(s.credits).toBe(c); expect(s.reserve.madera).toBe(120); expect(s.history).toEqual({});
  });
  it('recolección a mano y ruinas de un solo uso', () => {
    const s = flat(); s.world.setFeat(50, 50, Feat.Tree); s.world.setFeat(80, 0, Feat.Ruin);
    expect(gather(s, 50, 50)).toBe('madera'); expect(gather(s, 51, 50)).toBeNull();
    expect(explore(s, 80, 0)).toEqual({ cr: 280, crystals: 4 }); expect(explore(s, 80, 0)).toBeNull();
  });
});
