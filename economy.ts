import type { ItemId } from './items';
import { REWARD } from './rewards';
import { add, entries, HISTORY_MIN, TPS, type Spend, type State } from './types';
import { withdraw } from './inventory';

export const rewardOf = (s: State, k: ItemId) => REWARD[k] * (1 + s.unl.bonus.venta);

/** Casilla del minuto actual en el historial económico. */
export function minute(s: State): [number, number] {
  const l = s.ledger, m = Math.floor(s.tick / (60 * TPS));
  for (let n = Math.min(HISTORY_MIN, m - l.histEnd); n > 0; n--) l.history.push([0, 0]);
  l.histEnd = m;
  if (l.history.length > HISTORY_MIN) l.history.splice(0, l.history.length - HISTORY_MIN);
  return l.history[l.history.length - 1];
}
/**
 * Único punto del juego que crea dinero por materiales.
 * Doble seguro: quien llama solo pasa unidades nuevas y, además, el libro impide pagar más de lo producido.
 */
export function reward(s: State, k: ItemId, n: number): number {
  const l = s.ledger;
  n = Math.min(n, (l.produced[k] ?? 0) - (l.rewarded[k] ?? 0));
  if (n <= 0) return 0;
  const c = rewardOf(s, k) * n;
  add(l.rewarded, k, n); add(l.income, k, c);
  l.earned += c; s.credits += c; s.stats.earned[s.stats.i] += c; minute(s)[0] += c;
  return c;
}
export function spend(s: State, cr: number, why: Spend) { s.credits -= cr; s.ledger.spent[why] += cr; minute(s)[1] += cr; }

export const available = (s: State, k: ItemId) => s.inventory[k] ?? 0;
export interface Cost { cr: number; items: Partial<Record<ItemId, number>> }
export function canPay(s: State, c: Cost, n = 1): boolean {
  return s.credits >= c.cr * n && entries(c.items).every(([k, q]) => available(s, k) >= q * n);
}
export function pay(s: State, c: Cost, why: Spend) {
  spend(s, c.cr, why);
  for (const [k, q] of entries(c.items)) withdraw(s, k, q);
}
/** Devolución completa. El material vuelve como ya contribuido: construir y derribar no puede dar dinero. */
export function refund(s: State, c: Cost, why: Spend) {
  spend(s, -c.cr, why);
  for (const [k, q] of entries(c.items)) add(s.inventory, k, q);
}
