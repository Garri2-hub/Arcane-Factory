import type { ItemId } from './items';
import { add, entries, take, type State } from './types';
import { reward } from './economy';

/** Única vía por la que crece el historial. Recibe solo unidades nuevas y las paga una vez. */
function contribute(s: State, k: ItemId, n: number): number {
  n = Math.min(n, (s.ledger.produced[k] ?? 0) - (s.history[k] ?? 0)); // nunca más de lo producido
  if (n <= 0) return 0;
  s.history[k] = (s.history[k] ?? 0) + n;
  return reward(s, k, n);
}
/** Llegada por cinta: el material entra en el inventario y la parte nueva se contribuye. */
export function arrive(s: State, k: ItemId, n: number, old: number) {
  add(s.inventory, k, n);
  contribute(s, k, n - old);
}
/** Contribuye desde el inventario. El material no se gasta: solo deja de ser nuevo. */
export function deliver(s: State, k: ItemId, n = Infinity): { n: number; cr: number } {
  const m = take(s.fresh, k, Math.floor(n));
  return { n: m, cr: contribute(s, k, m) };
}
export function deliverAll(s: State): { n: number; cr: number } {
  const t = { n: 0, cr: 0 };
  for (const [k] of entries(s.fresh)) { const r = deliver(s, k); t.n += r.n; t.cr += r.cr; }
  return t;
}
