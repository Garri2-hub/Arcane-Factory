import type { ItemId, Stock } from './items';
import { EXTRACTION, RECIPE } from './recipes';
import { UP, type UpgradeId } from './upgrades';
import { add, entries, take, total, TPS, type Ent, type State } from './types';
import { made, used } from './stats';
import { arrive } from './nexus';
import { reward } from './economy';
import { collect } from './inventory';

const lv = (e: Ent, u: UpgradeId) => e.upg[u] ?? 0;
export const BASE_RADIUS = 2;
/** Casillas de recurso para rendir al 100 %, y tope por abundancia. */
export const RICH_FULL = 14, RICH_MAX = 1.5;

export interface Job { in: Stock; out: Stock; time: number }
const jobs: Record<string, Job> = {};
/** Unifica recetas de fábrica y extracciones. */
export function jobOf(recipe: string): Job {
  return (jobs[recipe] ??= RECIPE[recipe] ?? { in: {}, out: { [EXTRACTION[recipe].item]: 1 }, time: EXTRACTION[recipe].time });
}
export const batchOf = (e: Ent) => 1 + lv(e, 'procesamiento') * UP.procesamiento;
export const capOf = (e: Ent) => Math.round((e.def.cap ?? 0) * (1 + lv(e, 'capacidad') * UP.capacidad));
export const inCap = (e: Ent, need: number) => Math.max(capOf(e), need * batchOf(e) * 2);
export const outCap = (e: Ent, qty: number) => Math.max(capOf(e), qty * batchOf(e) * 3);
export const radiusOf = (e: Ent) => BASE_RADIUS + lv(e, 'radio') * UP.radio;
export const levelOf = (e: Ent) => 1 + Object.values(e.upg).reduce((a, b) => a + (b ?? 0), 0);
/** Aspecto visual 0..2 según las mejoras compradas. */
export const tierOf = (e: Ent) => { const l = levelOf(e); return l >= 7 ? 2 : l >= 3 ? 1 : 0; };

export function speedOf(s: State, e: Ent): number {
  const v = 1 + lv(e, 'velocidad') * UP.velocidad;
  return e.def.kind === 'extractor' ? v * (1 + s.unl.bonus.extraccion) * e.rich : v * (1 + s.unl.bonus.produccion);
}
/** Segundos reales por ciclo con mejoras y abundancia. */
export const cycleSeconds = (s: State, e: Ent) => { const v = speedOf(s, e); return e.recipe && v > 0 ? jobOf(e.recipe).time / v : Infinity; };

export function countSources(s: State, x: number, y: number, size: number, radius: number, recipe: string): number {
  const src = EXTRACTION[recipe].source;
  let n = 0;
  for (let j = y - radius; j < y + size + radius; j++) for (let i = x - radius; i < x + size + radius; i++) if (s.world.isSource(i, j, src)) n++;
  return n;
}
export const richness = (n: number) => (n ? Math.min(RICH_MAX, Math.max(0.15, n / RICH_FULL)) : 0);
export function refreshRichness(s: State, e: Ent) {
  e.rich = e.recipe ? richness(countSources(s, e.x, e.y, e.def.size, radiusOf(e), e.recipe)) : 0;
}

/** ¿Cuánto más de `k` admite este edificio? Es la única regla de aceptación (cintas, manual y offline). */
export function room(e: Ent, k: ItemId): number {
  switch (e.def.kind) {
    case 'nexus': case 'trader': return Infinity;
    case 'store': return Math.max(0, capOf(e) - total(e.out));
    case 'machine': {
      const need = e.recipe ? jobOf(e.recipe).in[k] : undefined;
      return need ? Math.max(0, inCap(e, need) - (e.inv[k] ?? 0)) : 0;
    }
    default: return 0;
  }
}
/** ¿Puede llegar a aceptar este material alguna vez con su configuración actual? */
export const everAccepts = (e: Ent, k: ItemId) =>
  e.def.kind === 'nexus' || e.def.kind === 'trader' || e.def.kind === 'store' || (e.def.kind === 'machine' && !!e.recipe && !!jobOf(e.recipe).in[k]);

/** Guarda `n` unidades; `old` de ellas ya se habían contribuido. */
export function store(s: State, e: Ent, k: ItemId, n: number, old = 0) {
  if (n <= 0) return;
  switch (e.def.kind) {
    case 'nexus': arrive(s, k, n, old); e.made += n; break;
    // Lo ya contribuido no puede cobrarse otra vez: vuelve al inventario intacto.
    case 'trader': reward(s, k, n - old); if (old) add(s.inventory, k, old); e.made += n - old; break;
    case 'store': add(e.out, k, n); if (old) add(e.old, k, old); break;
    default: add(e.inv, k, n); if (old) add(e.old, k, old);
  }
}
export function receive(s: State, e: Ent, k: ItemId, old = false): boolean {
  if (room(e, k) < 1) return false;
  store(s, e, k, 1, old ? 1 : 0);
  return true;
}

/** Lotes que caben en la salida. */
export function outRuns(e: Ent, j: Job): number {
  let n = Infinity;
  for (const k in j.out) { const q = j.out[k as ItemId]!; n = Math.min(n, Math.floor((outCap(e, q) - (e.out[k as ItemId] ?? 0)) / q)); }
  return Math.max(0, n);
}
export function inRuns(e: Ent, j: Job): number {
  let n = Infinity;
  for (const k in j.in) n = Math.min(n, Math.floor((e.inv[k as ItemId] ?? 0) / j.in[k as ItemId]!));
  return n;
}

/** Consume y produce `n` lotes aplicando ahorro y eficiencia sin azar (acumulan fracciones). */
export function complete(s: State, e: Ent, j: Job, n: number) {
  const save = lv(e, 'consumo') * UP.consumo, eff = lv(e, 'eficiencia') * UP.eficiencia;
  for (const [k, q] of entries(j.in)) {
    let c = q * n;
    if (save) { const f = (e.frac['-' + k] ?? 0) + c * save, w = Math.floor(f); e.frac['-' + k] = f - w; c -= w; }
    c = Math.min(c, e.inv[k] ?? 0);
    add(e.inv, k, -c); take(e.old, k, c); used(s, k, c);
  }
  for (const [k, q] of entries(j.out)) {
    let c = q * n;
    if (eff) { const f = (e.frac['+' + k] ?? 0) + c * eff, w = Math.floor(f); e.frac['+' + k] = f - w; c += w; }
    add(e.out, k, c); made(s, k, c); e.made += c;
  }
}

/** Un tick de máquina. Los ingredientes se reservan al empezar y se consumen al llegar al 100 %. */
export function machineTick(s: State, e: Ent) {
  if (!e.recipe) { e.state = 'norecipe'; return; }
  if (e.paused) { e.state = 'stopped'; return; }
  const j = jobOf(e.recipe), T = j.time * TPS;
  if (!e.run && !tryStart(e, j)) { e.prog = 0; return; }
  e.state = 'working';
  e.prog += speedOf(s, e);
  if (e.prog < T) return;
  if (inRuns(e, j) < e.run) { e.run = 0; e.prog = 0; return; } // el jugador retiró ingredientes a mitad de ciclo
  complete(s, e, j, e.run);
  e.prog -= T; e.run = 0;
  if (!tryStart(e, j)) e.prog = 0;
}
function tryStart(e: Ent, j: Job): boolean {
  if (e.def.kind === 'extractor' && e.rich <= 0) { e.state = 'waiting'; return false; }
  const o = outRuns(e, j);
  if (o < 1) { e.state = 'blocked'; return false; }
  const i = inRuns(e, j);
  if (i < 1) { e.state = 'waiting'; return false; }
  e.run = Math.min(batchOf(e), o, i);
  return true;
}
export const progressOf = (e: Ent) => (e.recipe && e.run ? Math.min(1, e.prog / (jobOf(e.recipe).time * TPS)) : 0);

/** Cambia la receta; lo que sobra vuelve al inventario, nunca se pierde. */
export function setRecipe(s: State, e: Ent, recipe: string | null) {
  if (e.recipe === recipe) return;
  if (recipe && (!e.def.recipes?.includes(recipe) || !s.unl.recipes.has(recipe))) return;
  collect(s, e, 'inv'); collect(s, e, 'out');
  e.prog = 0; e.run = 0; e.recipe = recipe;
  if (e.def.kind === 'extractor') refreshRichness(s, e);
}
