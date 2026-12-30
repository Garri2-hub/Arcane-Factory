import type { ItemId } from './items';
import { add, entries, take, type Ent, type State } from './types';

/**
 * Inventario por cantidades agregadas en dos lotes por material: producción nueva (`fresh`) y el resto.
 * La marca acompaña a la unidad cuando sale a una máquina, un almacén o una cinta, y vuelve con ella.
 */
export function stow(s: State, k: ItemId, n: number, fresh: number) {
  if (n <= 0) return;
  add(s.inventory, k, n);
  if (fresh > 0) add(s.fresh, k, Math.min(fresh, n));
}
/** Saca del inventario gastando antes lo ya contribuido. Devuelve cuántas unidades eran antiguas. */
export function withdraw(s: State, k: ItemId, n: number): { n: number; old: number } {
  const have = s.inventory[k] ?? 0, old = have - (s.fresh[k] ?? 0);
  n = take(s.inventory, k, n);
  const o = Math.min(n, old);
  take(s.fresh, k, n - o);
  return { n, old: o };
}
/** Recoge el contenido de un edificio al inventario conservando qué parte es nueva. */
export function collect(s: State, e: Ent, from: 'inv' | 'out') {
  for (const [k, n] of entries(e[from])) stow(s, k, n, n - take(e.old, k, n));
  e[from] = {};
}
