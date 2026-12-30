import type { ItemId } from './items';
import { add, entries, type State } from './types';

/** Única vía por la que crece el historial. Todos los Nexos comparten estado. */
export function contribute(s: State, k: ItemId, n: number) {
  if (n <= 0) return;
  s.history[k] = (s.history[k] ?? 0) + n;
  add(s.reserve, k, n);
}
/** Entrega manual desde la mochila. */
export function deliver(s: State, k: ItemId, n: number): number {
  n = Math.min(Math.floor(n), s.backpack[k] ?? 0);
  if (n <= 0) return 0;
  add(s.backpack, k, -n);
  contribute(s, k, n);
  return n;
}
export function deliverAll(s: State): number {
  let t = 0;
  for (const [k, n] of entries(s.backpack)) t += deliver(s, k, n);
  return t;
}
