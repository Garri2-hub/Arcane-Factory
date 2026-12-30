import { ITEM, type ItemId } from './items';
import { add, entries, TPS, type State } from './types';

export const priceOf = (s: State, k: ItemId) => ITEM[k].price * (1 + s.unl.bonus.venta);

export function earn(s: State, k: ItemId, n: number) {
  const c = priceOf(s, k) * n;
  s.credits += c; s.stats.earned[s.stats.i] += c;
  return c;
}
/** Venta manual desde la reserva del Nexo. No toca el historial. */
export function sellReserve(s: State, k: ItemId, n: number): number {
  n = Math.min(Math.floor(n), s.reserve[k] ?? 0);
  if (n <= 0) return 0;
  add(s.reserve, k, -n);
  return earn(s, k, n);
}
export function setSell(s: State, k: ItemId, auto: boolean, min: number) {
  s.sell[k] = { auto, min: Math.max(0, Math.floor(min) || 0) };
}
/** Venta automática una vez por segundo, respetando la reserva mínima. */
export function autoSell(s: State) {
  if (s.tick % TPS) return;
  for (const k in s.sell) {
    const id = k as ItemId, c = s.sell[id]!;
    if (c.auto) sellReserve(s, id, (s.reserve[id] ?? 0) - c.min);
  }
}
export const available = (s: State, k: ItemId) => (s.reserve[k] ?? 0) + (s.backpack[k] ?? 0);

export interface Cost { cr: number; items: Partial<Record<ItemId, number>> }
export function canPay(s: State, c: Cost, n = 1): boolean {
  if (s.credits < c.cr * n) return false;
  return entries(c.items).every(([k, q]) => available(s, k) >= q * n);
}
/** Paga con la reserva y, si falta, con la mochila. */
export function pay(s: State, c: Cost) {
  s.credits -= c.cr;
  for (const [k, q] of entries(c.items)) {
    const r = Math.min(q, s.reserve[k] ?? 0);
    if (r) add(s.reserve, k, -r);
    if (q - r) add(s.backpack, k, r - q);
  }
}
export function refund(s: State, c: Cost) {
  s.credits += c.cr;
  // Vuelve a la reserva: no puede reentregarse, así que no infla el historial.
  for (const [k, q] of entries(c.items)) add(s.reserve, k, q);
}
