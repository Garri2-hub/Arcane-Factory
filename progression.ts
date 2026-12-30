import { FINAL_TECH, LEVELS, PREV_LEVEL_TECHS, START_UNLOCKS, TECH, TECHS, type TechDef } from './techs';
import type { UpgradeId } from './upgrades';
import { entries, type State } from './types';
import { spend } from './economy';

export function recomputeUnlocks(s: State) {
  const u: State['unl'] = { buildings: new Set(START_UNLOCKS.buildings), recipes: new Set(START_UNLOCKS.recipes), upgrades: {}, bonus: { extraccion: 0, produccion: 0, venta: 0 } };
  for (const id of s.techs) {
    const t = TECH[id];
    if (!t) continue;
    t.unlock?.buildings?.forEach(b => u.buildings.add(b));
    t.unlock?.recipes?.forEach(r => u.recipes.add(r));
    for (const k in t.unlock?.upgrades) { const i = k as UpgradeId; u.upgrades[i] = Math.max(u.upgrades[i] ?? 0, t.unlock!.upgrades![i]!); }
    u.bonus.extraccion += t.bonus?.extraccion ?? 0;
    u.bonus.produccion += t.bonus?.produccion ?? 0;
    u.bonus.venta += t.bonus?.venta ?? 0;
  }
  s.unl = u;
}
export const techsOfLevel = (s: State, lvl: number) => TECHS.filter(t => t.level === lvl && s.techs.has(t.id)).length;
export const levelOpen = (s: State, lvl: number) => lvl <= 1 || (LEVELS[lvl - 1].ready && techsOfLevel(s, lvl - 1) >= PREV_LEVEL_TECHS);
/** Nivel tecnológico alcanzado: el más alto con alguna tecnología investigada. */
export const techLevel = (s: State) => { let l = 1; for (const id of s.techs) l = Math.max(l, TECH[id]?.level ?? 1); return l; };

export type TechStatus = 'done' | 'ready' | 'progress' | 'locked';
export function techStatus(s: State, t: TechDef): TechStatus {
  if (s.techs.has(t.id)) return 'done';
  if (!levelOpen(s, t.level) || !t.pre.every(p => s.techs.has(p))) return 'locked';
  return s.credits >= t.cr && entries(t.need).every(([k, n]) => (s.history[k] ?? 0) >= n) ? 'ready' : 'progress';
}
export function techProgress(s: State, t: TechDef): number {
  const e = entries(t.need);
  return e.reduce((a, [k, n]) => a + Math.min(1, (s.history[k] ?? 0) / n), 0) / e.length;
}
export function research(s: State, id: string): boolean {
  const t = TECH[id];
  if (!t || techStatus(s, t) !== 'ready') return false;
  spend(s, t.cr, 'investigacion');
  s.techs.add(id);
  recomputeUnlocks(s);
  if (id === FINAL_TECH) s.won = true;
  return true;
}
