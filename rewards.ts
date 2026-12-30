import { ITEMS, type ItemId, type Stock } from './items';
import { EXTRACTIONS, RECIPES, type RecipeDef } from './recipes';

/**
 * Recompensa en créditos por unidad contribuida. No se escribe a mano: se calcula del coste real,
 *   (valor de los ingredientes + tiempo × tarifa del nivel) × margen de complejidad ÷ unidades producidas
 * así que un material nuevo queda equilibrado solo con definir su receta.
 */
/** Créditos por segundo de trabajo de una máquina, por nivel tecnológico. */
const RATE = [0, 0.4, 0.22, 0.4, 0.8, 1.3, 2, 3, 4.5, 6.5, 9];
/** +4 % fijo por elaborar y +2 % por cada ingrediente distinto. */
const margin = (r: RecipeDef) => 1.04 + 0.02 * Object.keys(r.in).length;
/** Escasez: los yacimientos cuestan más de explotar que un bosque o una playa. */
const SCARCITY: Partial<Record<ItemId, number>> = { mineral_hierro: 1.5, mineral_cobre: 1.5, carbon: 1.5, cristal_arcano: 2.5 };

export const REWARD = {} as Record<ItemId, number>;
export const valueOf = (s: Stock) => Object.entries(s).reduce((a, [k, n]) => a + REWARD[k as ItemId] * n!, 0);
const round = (n: number) => (n >= 20 ? Math.round(n) : Math.round(n * 10) / 10);

function compute(k: ItemId): number {
  if (REWARD[k] !== undefined) return REWARD[k];
  const x = EXTRACTIONS.find(e => e.item === k);
  if (x) return (REWARD[k] = round(x.time * RATE[x.level === 2 ? 1 : x.level] * (SCARCITY[k] ?? 1)));
  // Con varias recetas vale la más barata: ninguna alternativa puede inflar el precio.
  const v = RECIPES.filter(r => k in r.out).map(r => {
    for (const i in r.in) compute(i as ItemId);
    return ((valueOf(r.in) + r.time * RATE[r.level]) * margin(r)) / r.out[k]!;
  });
  return (REWARD[k] = round(Math.min(...v)));
}
ITEMS.forEach(i => compute(i.id));
