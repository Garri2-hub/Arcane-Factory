import { BUILDING, type BuildingDef } from './buildings';
import { MAX_UPGRADE, upgradeCost, type UpgradeId } from './upgrades';
import type { ItemId } from './items';
import { cellKey, DX, DY } from './grid';
import { TILE_LEN, type Ent, type State } from './types';
import { made } from './stats';
import { collect, stow } from './inventory';
import { Feat } from './world';
import { canPay, pay, refund } from './economy';
import { countSources, radiusOf, refreshRichness, BASE_RADIUS } from './machines';

export type Check = { ok: true } | { ok: false; why: string };
const no = (why: string): Check => ({ ok: false, why });
const YES: Check = { ok: true };

export function createEnt(s: State, def: BuildingDef, x: number, y: number, rot: number): Ent {
  const e: Ent = {
    id: s.nextId++, def, x, y, rot, items: [], len: TILE_LEN, rr: 0, wait: [-9, -9, -9, -9], served: [0, 0, 0, 0], seq: 0, pair: 0, isExit: false,
    cfg: def.router === 'dist' ? ['*', '*', '*'] : [null], recipe: null, inv: {}, out: {}, old: {}, prog: 0, run: 0, paused: false, state: 'norecipe',
    upg: {}, frac: {}, made: 0, rich: 0, links: [], feeders: 0,
  };
  return e;
}
export function register(s: State, e: Ent) {
  s.ents.set(e.id, e);
  for (let j = 0; j < e.def.size; j++) for (let i = 0; i < e.def.size; i++) s.grid.set(cellKey(e.x + i, e.y + j), e);
  s.topoDirty = true;
}
function unregister(s: State, e: Ent) {
  s.ents.delete(e.id);
  for (let j = 0; j < e.def.size; j++) for (let i = 0; i < e.def.size; i++) s.grid.delete(cellKey(e.x + i, e.y + j));
  s.topoDirty = true;
}
export const entAt = (s: State, x: number, y: number) => s.grid.get(cellKey(x, y));

const replaceable = (e: Ent, def: BuildingDef) => def.size === 1 && (e.def.kind === 'belt' || (e.def.kind === 'router' && def.kind !== 'tunnel'));

export function checkPlace(s: State, def: BuildingDef, x: number, y: number, rot: number): Check {
  if (!s.unl.buildings.has(def.id)) return no('Aún no desbloqueado');
  for (let j = 0; j < def.size; j++) for (let i = 0; i < def.size; i++) {
    if (!s.world.buildable(x + i, y + j)) return no('Terreno no edificable');
    if (s.world.feat(x + i, y + j) === Feat.Ruin) return no('Hay unas ruinas: explóralas primero');
    const o = entAt(s, x + i, y + j);
    if (!o) continue;
    if (!replaceable(o, def)) return no('Casilla ocupada');
    if (o.def === def && o.rot === rot) return no('Ya está construido');
  }
  if (def.kind === 'extractor' && !def.recipes!.some(r => s.unl.recipes.has(r) && countSources(s, x, y, def.size, BASE_RADIUS, r) > 0)) return no('No hay recursos en su radio');
  if (!canPay(s, def.cost)) return no('Faltan materiales o créditos');
  return YES;
}
/** Qué casillas del edificio chocan con algo, para pintarlas en la previsualización. */
export function clashes(s: State, def: BuildingDef, x: number, y: number): boolean[] {
  return Array.from({ length: def.size ** 2 }, (_, n) => {
    const i = x + (n % def.size), j = y + Math.floor(n / def.size), o = entAt(s, i, j);
    return !s.world.buildable(i, j) || s.world.feat(i, j) === Feat.Ruin || (!!o && !replaceable(o, def));
  });
}
/** Material nuevo obtenido a mano: cuenta como producción y llega sin contribuir. */
function gain(s: State, k: ItemId, n: number) { made(s, k, n); stow(s, k, n, n); }
/** Construir despeja árboles y rocas; el material va al inventario. */
function clearGround(s: State, def: BuildingDef, x: number, y: number) {
  for (let j = 0; j < def.size; j++) for (let i = 0; i < def.size; i++) {
    const f = s.world.feat(x + i, y + j);
    if (f === Feat.Tree) gain(s, 'madera', 2);
    if (f === Feat.Rock) gain(s, 'piedra', 2);
    if (f === Feat.Tree || f === Feat.Rock || f === Feat.Bush || f === Feat.Flower) s.world.setFeat(x + i, y + j, Feat.None);
  }
}
/** Los extractores miran qué queda en su radio cuando cambia el terreno. */
export function refreshExtractors(s: State) { for (const e of s.ents.values()) if (e.def.kind === 'extractor') refreshRichness(s, e); }

export function place(s: State, id: string, x: number, y: number, rot: number, recipe?: string | null): Ent | null {
  const def = BUILDING[id];
  if (def.kind === 'tunnel' || !checkPlace(s, def, x, y, rot).ok) return null;
  const old = def.size === 1 ? entAt(s, x, y) : undefined;
  const e = createEnt(s, def, x, y, rot);
  if (old) {
    if (old.def.kind === 'belt' && def.kind === 'belt') { e.items = old.items; old.items = []; }
    demolish(s, old);
  }
  pay(s, def.cost, 'construccion');
  const v = s.world.version;
  clearGround(s, def, x, y);
  register(s, e);
  if (def.recipes) {
    const open = def.recipes.filter(r => s.unl.recipes.has(r));
    if (recipe && open.includes(recipe)) e.recipe = recipe;
    else if (def.kind === 'extractor') e.recipe = open.map(r => [r, countSources(s, x, y, def.size, BASE_RADIUS, r)] as const).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    else if (open.length === 1) e.recipe = open[0];
    if (def.kind === 'extractor') refreshRichness(s, e);
  }
  if (s.world.version !== v) refreshExtractors(s);
  return e;
}

/** Comprueba una pareja de túnel: recta, dentro de alcance y sin edificios encima. */
export function checkTunnel(s: State, def: BuildingDef, x0: number, y0: number, x1: number, y1: number): Check & { rot?: number; dist?: number } {
  const dx = x1 - x0, dy = y1 - y0, dist = Math.abs(dx) + Math.abs(dy);
  if (dx && dy) return no('El túnel debe ser recto');
  if (dist < 2) return no('Arrastra desde la entrada hasta la salida');
  if (dist > def.range!) return no(`Alcance máximo: ${def.range} casillas`);
  const rot = dx > 0 ? 0 : dx < 0 ? 2 : dy > 0 ? 1 : 3;
  for (const [x, y] of [[x0, y0], [x1, y1]]) { const c = checkPlace(s, def, x, y, rot); if (!c.ok) return c; }
  for (let i = 1; i < dist; i++) {
    const o = entAt(s, x0 + DX[rot] * i, y0 + DY[rot] * i);
    if (o && o.def.size > 1) return no('No puede pasar bajo un edificio');
  }
  return { ok: true, rot, dist };
}
export function placeTunnel(s: State, id: string, x0: number, y0: number, x1: number, y1: number): Ent | null {
  const def = BUILDING[id], c = checkTunnel(s, def, x0, y0, x1, y1);
  if (!c.ok) return null;
  for (const [x, y] of [[x0, y0], [x1, y1]]) { const o = entAt(s, x, y); if (o) demolish(s, o); }
  pay(s, def.cost, 'construccion');
  const v = s.world.version;
  clearGround(s, def, x0, y0); clearGround(s, def, x1, y1);
  const a = createEnt(s, def, x0, y0, c.rot!), b = createEnt(s, def, x1, y1, c.rot!);
  a.pair = b.id; b.pair = a.id; b.isExit = true; a.len = TILE_LEN * (c.dist! + 1);
  register(s, a); register(s, b);
  if (s.world.version !== v) refreshExtractors(s);
  return a;
}

export interface PathCell { x: number; y: number; rot: number }
/** Trazado en L entre dos casillas para la herramienta de cintas. */
export function planPath(s: State, x0: number, y0: number, x1: number, y1: number, rot: number, vertFirst: boolean): PathCell[] {
  const pts: [number, number][] = [[x0, y0]];
  let x = x0, y = y0;
  const h = () => { while (x !== x1) { x += Math.sign(x1 - x); pts.push([x, y]); } };
  const v = () => { while (y !== y1) { y += Math.sign(y1 - y); pts.push([x, y]); } };
  if (vertFirst) { v(); h(); } else { h(); v(); }
  const dir = (a: [number, number], b: [number, number]) => (b[0] > a[0] ? 0 : b[0] < a[0] ? 2 : b[1] > a[1] ? 1 : 3);
  const path = pts.map((p, i) => ({ x: p[0], y: p[1], rot: pts.length === 1 ? rot : i < pts.length - 1 ? dir(p, pts[i + 1]) : dir(pts[i - 1], p) }));
  // Se puede arrastrar de máquina a máquina: los extremos dentro de edificios se recortan.
  const big = (c: PathCell) => { const e = entAt(s, c.x, c.y); return !!e && e.def.size > 1; };
  while (path.length > 1 && big(path[0])) path.shift();
  while (path.length > 1 && big(path[path.length - 1])) path.pop();
  // Terminar sobre una cinta existente incorpora la línea sin girarla.
  const last = path[path.length - 1], end = entAt(s, last.x, last.y);
  if (path.length > 1 && end && end.def.size === 1) path.pop();
  return path;
}

/**
 * Valida una línea de cintas completa: o se construye entera o no se construye.
 * Pasar de través sobre otra cinta la cortaría, así que se rechaza (para eso están los túneles).
 */
export function checkLine(s: State, def: BuildingDef, path: PathCell[]): { ok: boolean; why: string; cells: boolean[]; build: number } {
  let why = '', build = 0;
  const cells = path.map((c, i) => {
    const o = entAt(s, c.x, c.y);
    if (o && o.def === def && o.rot === c.rot) return true; // ya está hecho
    const k = checkPlace(s, def, c.x, c.y, c.rot);
    let bad = k.ok ? '' : k.why;
    if (!bad && o && i > 0 && (o.def.kind !== 'belt' || o.rot !== c.rot)) bad = 'Corta otra cinta: usa un túnel';
    if (bad) { why ||= bad; return false; }
    build++; return true;
  });
  if (!why && !build) why = 'Ya está construido';
  if (!why && !canPay(s, def.cost, build)) why = 'Faltan materiales o créditos';
  return { ok: !why, why, cells, build };
}
export function placeLine(s: State, def: BuildingDef, path: PathCell[]): number {
  if (!checkLine(s, def, path).ok) return 0;
  return path.filter(c => place(s, def.id, c.x, c.y, c.rot)).length;
}

export function demolish(s: State, e: Ent) {
  if (e.def.kind === 'nexus' && [...s.ents.values()].filter(o => o.def.kind === 'nexus').length <= 1) return false;
  const all = [e];
  if (e.def.kind === 'tunnel') { const o = s.ents.get(e.pair); if (o) all.push(o); }
  for (const o of all) {
    for (const it of o.items) stow(s, it.k, 1, it.s ? 0 : 1);
    collect(s, o, 'inv'); collect(s, o, 'out');
    unregister(s, o);
  }
  refund(s, e.def.cost, 'construccion');
  for (const u in e.upg) for (let l = 1; l <= e.upg[u as UpgradeId]!; l++) refund(s, upgradeCost(e.def, u as UpgradeId, l), 'mejoras');
  return true;
}

export function rotate(s: State, e: Ent) {
  if (e.def.kind === 'tunnel' || e.def.kind === 'nexus') return;
  e.rot = (e.rot + 1) & 3;
  s.topoDirty = true;
}

export function checkUpgrade(s: State, e: Ent, u: UpgradeId): Check {
  const l = e.upg[u] ?? 0;
  if (!e.def.upgrades?.includes(u)) return no('No disponible en este edificio');
  if (l >= MAX_UPGRADE) return no('Nivel máximo');
  if (l >= (s.unl.upgrades[u] ?? 0)) return no('Requiere investigación');
  if (!canPay(s, upgradeCost(e.def, u, l + 1))) return no('Faltan materiales o créditos');
  return YES;
}
export function upgrade(s: State, e: Ent, u: UpgradeId): boolean {
  if (!checkUpgrade(s, e, u).ok) return false;
  const l = (e.upg[u] ?? 0) + 1;
  pay(s, upgradeCost(e.def, u, l), 'mejoras');
  e.upg[u] = l;
  if (e.def.kind === 'extractor') refreshRichness(s, e);
  return true;
}
export { radiusOf };

const HAND: Record<number, 'madera' | 'piedra' | 'mineral_hierro' | 'mineral_cobre' | 'carbon'> = { [Feat.Tree]: 'madera', [Feat.Rock]: 'piedra', [Feat.Iron]: 'mineral_hierro', [Feat.Copper]: 'mineral_cobre', [Feat.Coal]: 'carbon' };
/** Recolección a mano: evita que una partida pueda quedarse sin salida. */
export function gather(s: State, x: number, y: number) {
  const k = HAND[s.world.feat(x, y)];
  if (!k || entAt(s, x, y)) return null;
  gain(s, k, 1);
  return k;
}
/** Explorar unas ruinas da un hallazgo único, mayor cuanto más lejos. */
export function explore(s: State, x: number, y: number): { cr: number; crystals: number } | null {
  if (s.world.feat(x, y) !== Feat.Ruin) return null;
  const d = Math.hypot(x, y), cr = Math.round(120 + d * 2), crystals = Math.min(12, Math.round(d / 20));
  s.world.setFeat(x, y, Feat.None);
  s.credits += cr;
  if (crystals) gain(s, 'cristal_arcano', crystals);
  return { cr, crystals };
}
