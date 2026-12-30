import { BUILDING } from './buildings';
import { ITEMS, type ItemId, type Stock } from './items';
import { REWARD } from './rewards';
import { TECHS } from './techs';
import { add, entries, newLedger, TPS, type State } from './types';
import { emptyState } from './game';
import { createEnt, refreshExtractors, register } from './construction';
import { recomputeUnlocks } from './progression';
import { rebuildTopology } from './transport';

/** v1: mochila y reserva separadas, venta manual. v2: inventario único, lotes contribuidos y libro de cuentas. */
export const SAVE_VERSION = 2;
const IDX = new Map(ITEMS.map((i, n) => [i.id, n]));

/** Convierte la partida en JSON plano. El terreno no se guarda: se regenera con la semilla más los cambios. */
export function serialize(s: State, savedAt = Date.now()) {
  return {
    v: SAVE_VERSION, savedAt, seed: s.seed, tick: s.tick, credits: s.credits, nextId: s.nextId, inventory: { ...s.inventory }, fresh: { ...s.fresh }, history: { ...s.history },
    techs: [...s.techs], ledger: structuredClone(s.ledger), won: s.won,
    // Los índices de material se resuelven con esta tabla, así añadir materiales no rompe partidas viejas.
    items: ITEMS.map(i => i.id),
    mods: [...s.world.mods].map(([k, m]) => [k, [...m].flat()] as [string, number[]]),
    ents: [...s.ents.values()].map(e => ({
      i: e.id, d: e.def.id, x: e.x, y: e.y, r: e.rot,
      ...(e.items.length && { it: e.items.flatMap(o => [IDX.get(o.k)!, o.p, o.f, o.o ?? -1, o.s ? 1 : 0]) }),
      ...(e.pair && { pr: e.pair, ex: e.isExit ? 1 : 0, ln: e.len }),
      ...(e.def.router || e.def.kind === 'store' ? { cf: [...e.cfg], rr: e.rr } : {}),
      ...(e.def.recipes && { rc: e.recipe, inv: { ...e.inv }, pg: e.prog, rn: e.run, ps: e.paused ? 1 : 0, fr: { ...e.frac } }),
      ...(Object.keys(e.out).length && { out: { ...e.out } }),
      ...(Object.keys(e.old).length && { ol: { ...e.old } }),
      ...(Object.keys(e.upg).length && { up: { ...e.upg } }),
      ...(e.made && { md: e.made }),
    })),
  };
}
export type SaveData = ReturnType<typeof serialize>;

/** Partida de la versión 1: solo los campos que cambian. */
interface SaveV1 { v: 1; backpack: Stock; reserve: Stock; history: Stock; items: ItemId[]; ents: (Omit<SaveData['ents'][number], 'ol'>)[] }

/**
 * Convierte una partida antigua sin perder nada:
 *  · mochila (sin contribuir) + reserva (ya contribuida) → inventario único, conservando qué parte es nueva;
 *  · el historial se mantiene tal cual;
 *  · lo que ya se vendió cuenta como pagado. Lo contribuido que seguía en la reserva sin vender nunca se cobró,
 *    así que se paga ahora, una sola vez (`migrated`).
 */
export function migrate(raw: unknown): { data: SaveData; paid: number } {
  const d = raw as SaveData;
  if (d?.v !== 1 as number) return { data: d, paid: 0 };
  const o = structuredClone(raw) as SaveV1 & Record<string, unknown>, ledger = newLedger(), inventory: Stock = { ...o.reserve };
  const produced: Stock = { ...o.history };
  const plus = (s: Stock) => { for (const [k, n] of entries(s)) add(produced, k, n); };
  for (const [k, n] of entries(o.backpack)) add(inventory, k, n);
  plus(o.backpack);
  for (const e of o.ents) {
    plus(e.inv ?? {}); plus(e.out ?? {});
    if (e.it) { const it: number[] = []; for (let i = 0; i < e.it.length; i += 4) { it.push(...e.it.slice(i, i + 4), 0); add(produced, o.items[e.it[i]], 1); } e.it = it; }
  }
  const techs = new Set(d.techs), bonus = 1 + TECHS.reduce((a, t) => a + (techs.has(t.id) ? t.bonus?.venta ?? 0 : 0), 0);
  let paid = 0;
  for (const [k, n] of entries(o.reserve)) { const u = Math.min(n, o.history[k] ?? 0); if (u > 0) { const c = u * REWARD[k] * bonus; paid += c; add(ledger.income, k, c); } }
  ledger.produced = produced; ledger.rewarded = { ...o.history }; ledger.earned = paid;
  ledger.histEnd = Math.floor(d.tick / (60 * TPS));
  const { backpack: _b, reserve: _r, sell: _s, ...rest } = o;
  return { data: { ...rest, v: 2, credits: d.credits + paid, inventory, fresh: { ...o.backpack }, ledger } as unknown as SaveData, paid };
}

export function deserialize(raw: SaveData): State {
  const d = raw && typeof raw === 'object' && Array.isArray(raw.ents) ? migrate(raw).data : raw;
  if (!d || typeof d !== 'object' || d.v > SAVE_VERSION || !Array.isArray(d.ents)) throw new Error('La partida no es válida o es de una versión más nueva');
  const s = emptyState(d.seed);
  Object.assign(s, { tick: d.tick, credits: d.credits, inventory: { ...d.inventory }, fresh: { ...d.fresh }, history: { ...d.history }, ledger: { ...newLedger(), ...structuredClone(d.ledger) }, won: d.won });
  s.techs = new Set(d.techs);
  recomputeUnlocks(s);
  for (const [k, m] of d.mods) { const mm = new Map<number, number>(); for (let i = 0; i < m.length; i += 2) mm.set(m[i], m[i + 1]); s.world.mods.set(k, mm); }
  for (const o of d.ents) {
    const def = BUILDING[o.d];
    if (!def) continue;
    const e = createEnt(s, def, o.x, o.y, o.r);
    e.id = o.i;
    if (o.it) for (let i = 0; i < o.it.length; i += 5) e.items.push({ k: d.items[o.it[i]], p: o.it[i + 1], m: 0, f: o.it[i + 2], ...(o.it[i + 3] >= 0 && { o: o.it[i + 3] }), ...(o.it[i + 4] && { s: true }) });
    if (o.pr) { e.pair = o.pr; e.isExit = !!o.ex; e.len = o.ln!; }
    if (o.cf) { e.cfg = o.cf; e.rr = o.rr!; }
    if (o.rc !== undefined) { e.recipe = o.rc; e.inv = { ...o.inv }; e.prog = o.pg!; e.run = o.rn!; e.paused = !!o.ps; e.frac = o.fr!; }
    if (o.out) e.out = { ...o.out };
    if (o.ol) e.old = { ...o.ol };
    if (o.up) e.upg = o.up;
    if (o.md) e.made = o.md;
    register(s, e);
  }
  s.nextId = d.nextId;
  refreshExtractors(s);
  rebuildTopology(s);
  return s;
}
