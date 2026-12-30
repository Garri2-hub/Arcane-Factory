import { describe, expect, it } from 'vitest';
import { ITEMS } from './items';
import { REWARD, valueOf as val } from './rewards';
import { EXTRACTIONS, RECIPES } from './recipes';
import { BUILDINGS, BUILDING, CATEGORIES } from './buildings';
import { LEVELS, PREV_LEVEL_TECHS, START_UNLOCKS, TECHS } from './techs';
import { UPGRADES, type UpgradeId } from './upgrades';

describe('datos centralizados', () => {
  it('el grafo de recetas no tiene ciclos', () => {
    const state: Record<string, number> = {};
    const visit = (k: string, path: string[]) => {
      if (state[k] === 2) return;
      if (state[k] === 1) throw new Error('Ciclo: ' + [...path, k].join(' → '));
      state[k] = 1;
      for (const r of RECIPES) if (k in r.out) for (const i in r.in) visit(i, [...path, k]);
      state[k] = 2;
    };
    ITEMS.forEach(i => visit(i.id, []));
  });
  it('todo producto vale más que sus ingredientes, y ninguno se dispara', () => {
    for (const r of RECIPES) { const m = val(r.out) / val(r.in); expect(m, r.id).toBeGreaterThan(1.1); expect(m, r.id).toBeLessThan(1.8); }
  });
  it('la recompensa por segundo de trabajo crece con el nivel tecnológico', () => {
    const gain = (l: number) => { const r = RECIPES.filter(x => x.level === l).map(x => (val(x.out) - val(x.in)) / x.time); return r.reduce((a, b) => a + b, 0) / r.length; };
    for (let l = 3; l <= 5; l++) expect(gain(l), `nivel ${l}`).toBeGreaterThan(gain(l - 1) * 1.3);
    for (const i of ITEMS) expect(REWARD[i.id], i.id).toBeGreaterThan(0);
    expect(REWARD.nucleo_arcano).toBeGreaterThan(REWARD.madera * 100);
  });
  it('las seis categorías de construcción tienen edificios y ninguno queda fuera', () => {
    expect(CATEGORIES.map(c => c.id)).toEqual(['extraccion', 'procesamiento', 'manufactura', 'transporte', 'almacenamiento', 'infraestructura']);
    for (const c of CATEGORIES) expect(BUILDINGS.some(b => b.cat === c.id), c.id).toBe(true);
    for (const b of BUILDINGS) expect(CATEGORIES.some(c => c.id === b.cat), b.id).toBe(true);
  });
  it('cada receta pertenece a un edificio y se desbloquea', () => {
    const unl = new Set([...START_UNLOCKS.recipes, ...TECHS.flatMap(t => t.unlock?.recipes ?? [])]);
    for (const r of [...RECIPES, ...EXTRACTIONS]) { expect(BUILDINGS.some(b => b.recipes?.includes(r.id)), r.id).toBe(true); expect(unl.has(r.id), r.id).toBe(true); }
    const ub = new Set([...START_UNLOCKS.buildings, ...TECHS.flatMap(t => t.unlock?.buildings ?? [])]);
    for (const b of BUILDINGS) expect(ub.has(b.id), b.id).toBe(true);
  });
  it('todo material se usa en algo: receta, tecnología o construcción', () => {
    for (const i of ITEMS) {
      const u = RECIPES.some(r => i.id in r.in) || TECHS.some(t => i.id in t.need) || BUILDINGS.some(b => i.id in b.cost.items);
      if (i.id !== 'escudo') expect(u, i.id).toBe(true); // el escudo es el producto de recompensa del nivel 3
    }
  });
  it('los cinco niveles tienen tecnologías en las cinco ramas; 6-10 no están marcados como jugables', () => {
    for (let l = 1; l <= 5; l++) expect(new Set(TECHS.filter(t => t.level === l).map(t => t.branch)).size).toBe(5);
    expect(LEVELS.filter(l => l.ready).map(l => l.n)).toEqual([1, 2, 3, 4, 5]);
    expect(TECHS.every(t => t.level <= 5)).toBe(true);
  });
  it('todas las tecnologías se pueden alcanzar usando solo lo obtenible en cada momento', () => {
    const techs = new Set<string>(), b = new Set(START_UNLOCKS.buildings), r = new Set(START_UNLOCKS.recipes);
    const up: Partial<Record<UpgradeId, number>> = {};
    let items = new Set<string>();
    const grow = () => {
      for (let ch = true; ch;) {
        ch = false;
        const add = (k: string) => { if (!items.has(k)) { items.add(k); ch = true; } };
        const can = (id: string) => BUILDINGS.some(d => b.has(d.id) && d.recipes?.includes(id) && Object.keys(d.cost.items).every(k => items.has(k)));
        for (const e of EXTRACTIONS) if (r.has(e.id) && can(e.id)) add(e.item);
        for (const x of RECIPES) if (r.has(x.id) && can(x.id) && Object.keys(x.in).every(k => items.has(k))) Object.keys(x.out).forEach(add);
      }
    };
    items = new Set(['madera', 'piedra']); // recolección a mano
    for (let ch = true; ch;) {
      ch = false; grow();
      for (const t of TECHS) {
        if (techs.has(t.id) || !t.pre.every(p => techs.has(p))) continue;
        if (t.level > 1 && TECHS.filter(o => o.level === t.level - 1 && techs.has(o.id)).length < PREV_LEVEL_TECHS) continue;
        if (!Object.keys(t.need).every(k => items.has(k))) continue;
        techs.add(t.id); ch = true;
        t.unlock?.buildings?.forEach(x => b.add(x)); t.unlock?.recipes?.forEach(x => r.add(x)); Object.assign(up, t.unlock?.upgrades);
        grow();
        for (const x of t.unlock?.buildings ?? []) for (const k in BUILDING[x].cost.items) expect(items.has(k), `${x} necesita ${k} al desbloquearse`).toBe(true);
        for (const [u, l] of Object.entries(t.unlock?.upgrades ?? {})) for (const k in UPGRADES.find(z => z.id === u)!.mats[l! - 1]) {
          if (!items.has(k)) console.warn(`Aviso: ${u} ${l} pide ${k} antes de poder fabricarlo (${t.id})`);
        }
      }
    }
    expect(TECHS.filter(t => !techs.has(t.id)).map(t => t.id)).toEqual([]);
    expect(ITEMS.filter(i => !items.has(i.id)).map(i => i.id)).toEqual([]);
    for (const u of UPGRADES) expect(up[u.id], u.id).toBe(3);
  });
});
