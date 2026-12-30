import { newGame, step } from './game';
import { add, entries, TPS, type Ent, type State } from './types';
import { BUILDING, BUILDINGS } from './buildings';
import { ITEMS, type ItemId } from './items';
import { EXTRACTIONS, RECIPE, RECIPES } from './recipes';
import { TECHS, type TechDef } from './techs';
import { checkPlace, place, upgrade } from './construction';
import { sellReserve } from './economy';
import { countSources, inCap, room, store } from './machines';
import { deliver } from './nexus';
import { research, techStatus } from './progression';

export interface Log { sec: number; tech: TechDef }

/**
 * Jugador automático: usa exactamente las mismas acciones que una persona (construir, recoger, rellenar,
 * entregar, vender, investigar) sobre un mundo generado, sin regalar recursos. Mueve los materiales a mano.
 */
export function playthrough(seed: number, maxSec: number): { s: State; log: Log[] } {
  const s = newGame(seed), log: Log[] = [];
  const spots: Record<string, [number, number, number][]> = {};
  const centers = [[0, 0], [s.world.nexusB.x, s.world.nexusB.y]];
  const spotFor = (id: string, rec: string) => {
    const l = (spots[rec] ??= centers.flatMap(([cx, cy]) => { const o: [number, number, number][] = []; for (let y = -34; y < 34; y++) for (let x = -34; x < 34; x++) { const n = countSources(s, cx + x, cy + y, 2, 2, rec); if (n > 5) o.push([cx + x, cy + y, n]); } return o; }).sort((a, b) => b[2] - a[2]));
    return l.find(([x, y]) => checkPlace(s, BUILDING[id], x, y, 0).ok);
  };
  const free = (id: string) => { for (let r = 5; r < 45; r++) for (let x = -r; x <= r; x += 2) for (const y of [-r, r]) if (checkPlace(s, BUILDING[id], x, y, 0).ok) return [x, y] as const; return null; };
  const of = (rec: string) => [...s.ents.values()].filter(e => e.recipe === rec);
  const goal = () => TECHS.filter(t => ['ready', 'progress'].includes(techStatus(s, t))).sort((a, b) => a.level - b.level || a.cr - b.cr)[0];
  let last = 0;

  for (let sec = 0; sec < maxSec; sec += 5) {
    for (let i = 0; i < 5 * TPS; i++) step(s);
    const g = goal();
    if (!g || sec - last > 2 * 3600) break; // sin avances en 2 h: la progresión está rota
    // Qué hace falta, directa o indirectamente, para la investigación en curso.
    const want = new Set<string>();
    const mark = (k: string) => { if (want.has(k)) return; want.add(k); for (const r of RECIPES) if (k in r.out && s.unl.recipes.has(r.id)) Object.keys(r.in).forEach(mark); };
    for (const k in g.need) if ((s.history[k as ItemId] ?? 0) < g.need[k as ItemId]!) mark(k);
    const outs = (e: Ent) => Object.keys(RECIPE[e.recipe!].out) as ItemId[];
    const urgent = (e: Ent) => outs(e).some(k => want.has(k));
    // Recoger y rellenar.
    for (const e of s.ents.values()) if (e.def.recipes) for (const [k, n] of entries(e.out)) { add(s.backpack, k, n); delete e.out[k]; }
    const costs: Partial<Record<ItemId, number>> = {};
    for (const b of BUILDINGS) if (s.unl.buildings.has(b.id)) for (const [k, n] of entries(b.cost.items)) costs[k] = Math.max(costs[k] ?? 0, n * 2);
    for (const [k, n] of entries(costs)) { const d = Math.min(s.backpack[k] ?? 0, n - (s.reserve[k] ?? 0)); if (d > 0) deliver(s, k, d); }
    const machines = [...s.ents.values()].filter(e => e.def.kind === 'machine' && e.recipe && (urgent(e) || outs(e).some(k => (s.backpack[k] ?? 0) < 60))).sort((a, b) => Number(urgent(b)) - Number(urgent(a)) || RECIPE[b.recipe!].level - RECIPE[a.recipe!].level);
    for (const e of machines) for (const [k, q] of entries(RECIPE[e.recipe!].in)) { const n = Math.min(room(e, k), s.backpack[k] ?? 0, inCap(e, q)); if (n > 0) { add(s.backpack, k, -n); store(s, e, k, n); } }
    // Entregar lo que pide la investigación en curso y los excedentes; vender lo que sobra de la reserva.
    for (const { id: k } of ITEMS) {
      const have = s.backpack[k] ?? 0, miss = Math.max(0, (g.need[k] ?? 0) - (s.history[k] ?? 0));
      const pend = Math.max(miss, (costs[k] ?? 0) - (s.reserve[k] ?? 0), have - 60);
      if (have > 0 && pend > 0) deliver(s, k, Math.min(have, pend));
      sellReserve(s, k, (s.reserve[k] ?? 0) - (costs[k] ?? 0) - 40);
    }
    if (techStatus(s, g) === 'ready' && research(s, g.id)) { log.push({ sec, tech: g }); last = sec; continue; }
    // Construir: extractores y una o dos máquinas por receta desbloqueada.
    const lvl = g.level;
    for (const x of EXTRACTIONS) if (s.unl.recipes.has(x.id)) {
      const id = BUILDINGS.find(b => b.recipes?.includes(x.id))!.id;
      if (!s.unl.buildings.has(id)) continue;
      if (of(x.id).length < 2 + lvl) { const p = spotFor(id, x.id); if (p) place(s, id, p[0], p[1], 0, x.id); }
    }
    for (const b of BUILDINGS) if (b.kind === 'machine' && s.unl.buildings.has(b.id)) for (const r of b.recipes!) {
      if (!s.unl.recipes.has(r) || r.endsWith('_veg') || r === 'escudo') continue;
      const needed = Object.keys(RECIPE[r].out).some(k => want.has(k)), goalN = r === 'hierro' ? 3 + lvl : needed ? 3 : lvl >= 4 ? 2 : 1;
      if (of(r).length < goalN && s.credits > b.cost.cr * 1.1) { const p = free(b.id); if (p) place(s, b.id, p[0], p[1], 0, r); }
    }
    if (sec % 60 === 0 && s.credits > g.cr * 1.5) for (const e of s.ents.values()) if (e.def.recipes && (e.upg.velocidad ?? 0) < 2 && upgrade(s, e, 'velocidad')) break;
  }
  return { s, log };
}
