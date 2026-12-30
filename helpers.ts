import { newGame, step } from './game';
import { entries, TPS, type Ent, type State } from './types';
import { ITEMS, type ItemId, type Stock } from './items';
import { made } from './stats';
import { stow } from './inventory';
import { TECHS } from './techs';
import { recomputeUnlocks } from './progression';
import { place, planPath } from './construction';
import { Terrain, type World } from './world';

/** Mundo plano de laboratorio: hierba infinita, con recursos donde diga el test. */
export function flat(all = true): State {
  const s = newGame(1);
  const f = new Map<string, number>();
  const w = s.world as World & Record<string, unknown>;
  w.terrain = () => Terrain.Grass;
  w.feat = (x: number, y: number) => f.get(x + ',' + y) ?? 0;
  w.setFeat = (x: number, y: number, v: number) => { f.set(x + ',' + y, v); s.world.version++; };
  if (all) { TECHS.forEach(t => s.techs.add(t.id)); recomputeUnlocks(s); s.unl.bonus = { extraccion: 0, produccion: 0, venta: 0 }; }
  s.credits = 1e9;
  for (const k of ['madera', 'piedra', 'tablon', 'bloque', 'lingote_hierro', 'ladrillo', 'placa', 'engranaje', 'eje', 'clavo', 'viga', 'hierro_runico', 'componente', 'vidrio', 'bobina', 'mecanismo_encantado', 'cristal_refinado', 'cristal_arcano', 'herramienta', 'nucleo_arcano', 'compuesto_alquimico', 'nucleo_mecanico'] as ItemId[]) s.inventory[k] = 1e6;
  return s;
}
export const run = (s: State, sec: number) => { for (let i = 0; i < sec * TPS; i++) step(s); };
export function put(s: State, id: string, x: number, y: number, rot = 0, recipe?: string): Ent {
  const e = place(s, id, x, y, rot, recipe);
  if (!e) throw new Error(`No se pudo colocar ${id} en ${x},${y}`);
  return e;
}
export function line(s: State, x0: number, y0: number, x1: number, y1: number, vert = false, id = 'cinta1'): Ent[] {
  return planPath(s, x0, y0, x1, y1, 0, vert).map(c => put(s, id, c.x, c.y, c.rot));
}
export function field(s: State, x: number, y: number, r: number, f: number) {
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) s.world.setFeat(x + i, y + j, f);
}
/** Comprueba lo que nunca puede romperse: ni pagos ni contribuciones por encima de lo producido, ni lotes imposibles. */
export function audit(s: State): string[] {
  const bad: string[] = [], l = s.ledger, eps = 1e-6;
  for (const [k, n] of entries(l.rewarded)) if (n > (l.produced[k] ?? 0) + eps) bad.push(`${k}: pagadas ${n}, producidas ${l.produced[k]}`);
  for (const [k, n] of entries(s.history)) if (n > (l.produced[k] ?? 0) + eps) bad.push(`${k}: contribuidas ${n}, producidas ${l.produced[k]}`);
  for (const [k, n] of entries(s.fresh)) if (n > (s.inventory[k] ?? 0) + eps) bad.push(`${k}: ${n} nuevas de ${s.inventory[k]}`);
  for (const e of s.ents.values()) for (const [k, n] of entries(e.old)) if (n > (e.inv[k] ?? 0) + (e.out[k] ?? 0) + eps) bad.push(`${e.def.id} ${k}: marcas ${n}`);
  const spent = Object.values(l.spent).reduce((a, b) => a + b, 0);
  if (Math.abs(l.earned - Object.values(l.income).reduce((a, b) => a + b!, 0)) > 0.01) bad.push('ingresos por material descuadrados');
  if (!Number.isFinite(spent + s.credits)) bad.push('créditos no finitos');
  return bad;
}
/** Todo lo que existe de un material en el mundo físico (sin historial). */
export function census(s: State, k: ItemId): number {
  let n = s.inventory[k] ?? 0;
  for (const e of s.ents.values()) { n += (e.inv[k] ?? 0) + (e.out[k] ?? 0); for (const i of e.items) if (i.k === k) n++; }
  return n;
}
/** Para pruebas que meten material a mano en cintas y almacenes: lo da por producido. */
export function mint(s: State): State { for (const i of ITEMS) s.ledger.produced[i.id] = 1e9; return s; }
/** Producción nueva en el inventario, como si saliera de una máquina. */
export function give(s: State, k: Stock) { for (const [i, n] of entries(k)) { made(s, i, n); stow(s, i, n, n); } }
