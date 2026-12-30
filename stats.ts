import type { ItemId } from './items';
import { add, TPS, type State, type Stats } from './types';

export const BUCKETS = 12, BUCKET_S = 5;
export const newStats = (): Stats => ({
  made: Array.from({ length: BUCKETS }, () => ({})), used: Array.from({ length: BUCKETS }, () => ({})), earned: new Array(BUCKETS).fill(0), i: 0,
});
export function statsTick(s: State) {
  if (s.tick % (BUCKET_S * TPS)) return;
  const st = s.stats;
  st.i = (st.i + 1) % BUCKETS;
  st.made[st.i] = {}; st.used[st.i] = {}; st.earned[st.i] = 0;
}
export const made = (s: State, k: ItemId, n: number) => { add(s.ledger.produced, k, n); const b = s.stats.made[s.stats.i]; b[k] = (b[k] ?? 0) + n; };
export const used = (s: State, k: ItemId, n: number) => { add(s.ledger.consumed, k, n); const b = s.stats.used[s.stats.i]; b[k] = (b[k] ?? 0) + n; };
/** Unidades por minuto en la última ventana de 60 s. */
export function perMinute(s: State, which: 'made' | 'used', k: ItemId): number {
  let t = 0; for (const b of s.stats[which]) t += b[k] ?? 0;
  return t * 60 / (BUCKETS * BUCKET_S);
}
export const earnedPerMinute = (s: State) => s.stats.earned.reduce((a, b) => a + b, 0) * 60 / (BUCKETS * BUCKET_S);
