import { newGame, step } from './game';
import { TPS, type Ent, type State } from './types';
import type { ItemId } from './items';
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
  for (const k of ['madera', 'piedra', 'tablon', 'bloque', 'lingote_hierro', 'ladrillo', 'placa', 'engranaje', 'eje', 'clavo', 'viga', 'hierro_runico', 'componente', 'vidrio', 'bobina', 'mecanismo_encantado', 'cristal_refinado', 'cristal_arcano', 'herramienta', 'nucleo_arcano', 'compuesto_alquimico', 'nucleo_mecanico'] as ItemId[]) s.reserve[k] = 1e6;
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
/** Todo lo que existe de un material en el mundo físico (sin historial). */
export function census(s: State, k: ItemId): number {
  let n = (s.backpack[k] ?? 0) + (s.reserve[k] ?? 0);
  for (const e of s.ents.values()) { n += (e.inv[k] ?? 0) + (e.out[k] ?? 0); for (const i of e.items) if (i.k === k) n++; }
  return n;
}
