import { BUILDING } from './buildings';
import { ITEMS } from './items';
import type { State } from './types';
import { emptyState } from './game';
import { createEnt, refreshExtractors, register } from './construction';
import { recomputeUnlocks } from './progression';
import { rebuildTopology } from './transport';

export const SAVE_VERSION = 1;
const IDX = new Map(ITEMS.map((i, n) => [i.id, n]));

/** Convierte la partida en JSON plano. El terreno no se guarda: se regenera con la semilla más los cambios. */
export function serialize(s: State, savedAt = Date.now()) {
  return {
    v: SAVE_VERSION, savedAt, seed: s.seed, tick: s.tick, credits: s.credits, nextId: s.nextId, backpack: { ...s.backpack }, reserve: { ...s.reserve }, history: { ...s.history },
    techs: [...s.techs], sell: structuredClone(s.sell), won: s.won,
    // Los índices de material se resuelven con esta tabla, así añadir materiales no rompe partidas viejas.
    items: ITEMS.map(i => i.id),
    mods: [...s.world.mods].map(([k, m]) => [k, [...m].flat()] as [string, number[]]),
    ents: [...s.ents.values()].map(e => ({
      i: e.id, d: e.def.id, x: e.x, y: e.y, r: e.rot,
      ...(e.items.length && { it: e.items.flatMap(o => [IDX.get(o.k)!, o.p, o.f, o.o ?? -1]) }),
      ...(e.pair && { pr: e.pair, ex: e.isExit ? 1 : 0, ln: e.len }),
      ...(e.def.router || e.def.kind === 'store' ? { cf: [...e.cfg], rr: e.rr } : {}),
      ...(e.def.recipes && { rc: e.recipe, inv: { ...e.inv }, pg: e.prog, rn: e.run, ps: e.paused ? 1 : 0, fr: { ...e.frac } }),
      ...(Object.keys(e.out).length && { out: { ...e.out } }),
      ...(Object.keys(e.upg).length && { up: { ...e.upg } }),
      ...(e.made && { md: e.made }),
    })),
  };
}
export type SaveData = ReturnType<typeof serialize>;

export function deserialize(d: SaveData): State {
  if (!d || typeof d !== 'object' || d.v > SAVE_VERSION || !Array.isArray(d.ents)) throw new Error('La partida no es válida o es de una versión más nueva');
  const s = emptyState(d.seed);
  Object.assign(s, { tick: d.tick, credits: d.credits, backpack: d.backpack, reserve: d.reserve, history: d.history, sell: d.sell, won: d.won });
  s.techs = new Set(d.techs);
  recomputeUnlocks(s);
  for (const [k, m] of d.mods) { const mm = new Map<number, number>(); for (let i = 0; i < m.length; i += 2) mm.set(m[i], m[i + 1]); s.world.mods.set(k, mm); }
  for (const o of d.ents) {
    const def = BUILDING[o.d];
    if (!def) continue;
    const e = createEnt(s, def, o.x, o.y, o.r);
    e.id = o.i;
    if (o.it) for (let i = 0; i < o.it.length; i += 4) e.items.push({ k: d.items[o.it[i]], p: o.it[i + 1], m: 0, f: o.it[i + 2], ...(o.it[i + 3] >= 0 && { o: o.it[i + 3] }) });
    if (o.pr) { e.pair = o.pr; e.isExit = !!o.ex; e.len = o.ln!; }
    if (o.cf) { e.cfg = o.cf; e.rr = o.rr!; }
    if (o.rc !== undefined) { e.recipe = o.rc; e.inv = o.inv!; e.prog = o.pg!; e.run = o.rn!; e.paused = !!o.ps; e.frac = o.fr!; }
    if (o.out) e.out = o.out;
    if (o.up) e.upg = o.up;
    if (o.md) e.made = o.md;
    register(s, e);
  }
  s.nextId = d.nextId;
  refreshExtractors(s);
  rebuildTopology(s);
  return s;
}
