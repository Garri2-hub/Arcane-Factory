import type { ItemId, Stock } from './items';

export interface RecipeDef { id: string; name: string; in: Stock; out: Stock; time: number /* segundos base */; level: number }

const R = (id: string, name: string, level: number, time: number, i: Stock, o: Stock): RecipeDef => ({ id, name, level, time, in: i, out: o });

/**
 * Recetas de fábrica. El grafo es acíclico (lo comprueba data.test.ts)
 * y cada receta vale más que sus ingredientes, así que no hay dinero infinito ni recetas absurdas.
 */
export const RECIPES: RecipeDef[] = [
  // Nivel 2 — Artesanía industrial
  R('tablon', 'Tablones', 2, 4, { madera: 2 }, { tablon: 3 }),
  R('bloque', 'Bloques de piedra', 2, 4, { piedra: 3 }, { bloque: 2 }),
  R('carbon_vegetal', 'Carbón vegetal', 2, 5, { madera: 3 }, { carbon_vegetal: 2 }),
  R('hierro', 'Lingotes de hierro', 2, 4, { mineral_hierro: 2, carbon: 1 }, { lingote_hierro: 2 }),
  R('hierro_veg', 'Hierro con carbón vegetal', 2, 4, { mineral_hierro: 2, carbon_vegetal: 1 }, { lingote_hierro: 2 }),
  R('cobre', 'Lingotes de cobre', 2, 4, { mineral_cobre: 2, carbon: 1 }, { lingote_cobre: 2 }),
  R('cobre_veg', 'Cobre con carbón vegetal', 2, 4, { mineral_cobre: 2, carbon_vegetal: 1 }, { lingote_cobre: 2 }),
  R('vidrio', 'Vidrio', 2, 5, { arena: 2, carbon: 1 }, { vidrio: 2 }),
  R('ladrillo', 'Ladrillos', 2, 5, { piedra: 2, arena: 1, carbon_vegetal: 1 }, { ladrillo: 3 }),
  // Nivel 3 — Forja y manufactura
  R('placa', 'Placas metálicas', 3, 5, { lingote_hierro: 3 }, { placa: 2 }),
  R('clavo', 'Clavos', 3, 3, { lingote_hierro: 1 }, { clavo: 5 }),
  R('herramienta', 'Herramientas', 3, 6, { tablon: 1, lingote_hierro: 2 }, { herramienta: 1 }),
  R('escudo', 'Escudos', 3, 7, { tablon: 2, lingote_hierro: 2 }, { escudo: 1 }),
  R('engranaje', 'Engranajes', 3, 5, { tablon: 2, lingote_hierro: 2 }, { engranaje: 2 }),
  R('eje', 'Ejes', 3, 5, { placa: 1, lingote_hierro: 1 }, { eje: 2 }),
  R('nucleo_mecanico', 'Núcleos mecánicos', 3, 12, { componente: 3, engranaje: 2 }, { nucleo_mecanico: 1 }),
  R('bobina', 'Bobinas de cobre', 3, 5, { lingote_cobre: 3 }, { bobina: 2 }),
  R('componente', 'Componente mecánico', 3, 7, { lingote_hierro: 3, lingote_cobre: 1 }, { componente: 1 }),
  R('componente_ens', 'Componentes por ensamblaje', 3, 7, { eje: 2, engranaje: 2, bobina: 1 }, { componente: 2 }),
  R('viga', 'Viga reforzada', 3, 6, { tablon: 2, lingote_hierro: 2 }, { viga: 1 }),
  R('viga_clavada', 'Vigas claveteadas', 3, 6, { tablon: 2, placa: 1, clavo: 4, ladrillo: 1 }, { viga: 2 }),
  // Nivel 4 — Ingeniería rúnica
  R('hierro_runico', 'Hierro rúnico', 4, 7, { placa: 2, cristal_arcano: 1 }, { hierro_runico: 2 }),
  R('componente_grabado', 'Componente grabado', 4, 8, { componente: 1, hierro_runico: 1 }, { componente_grabado: 1 }),
  R('mecanismo_encantado', 'Mecanismo encantado', 4, 10, { componente_grabado: 1, bobina: 2, engranaje: 1, cristal_arcano: 1 }, { mecanismo_encantado: 1 }),
  // Nivel 5 — Alquimia y esencia
  R('esencia', 'Esencia mágica', 5, 7, { cristal_arcano: 2, carbon_vegetal: 1, vidrio: 1 }, { esencia: 2 }),
  R('cristal_refinado', 'Cristales refinados', 5, 7, { cristal_arcano: 3, arena: 1 }, { cristal_refinado: 2 }),
  R('compuesto', 'Compuesto alquímico', 5, 8, { esencia: 2, carbon_vegetal: 1, vidrio: 1 }, { compuesto_alquimico: 2 }),
  R('nucleo_arcano', 'Núcleo arcano básico', 5, 18, { cristal_refinado: 2, compuesto_alquimico: 2, mecanismo_encantado: 1, nucleo_mecanico: 1 }, { nucleo_arcano: 1 }),
];

export const RECIPE: Record<string, RecipeDef> = Object.fromEntries(RECIPES.map(r => [r.id, r]));

/** Qué extrae cada extractor. `source` es el tipo de casilla que cuenta en su radio. */
export type Source = 'tree' | 'stone' | 'sand' | 'iron' | 'copper' | 'coal' | 'arcane';
export interface ExtractDef { id: string; item: ItemId; source: Source; time: number; level: number }
export const EXTRACTIONS: ExtractDef[] = [
  { id: 'x_madera', item: 'madera', source: 'tree', time: 2, level: 1 },
  { id: 'x_piedra', item: 'piedra', source: 'stone', time: 2, level: 1 },
  { id: 'x_arena', item: 'arena', source: 'sand', time: 2, level: 2 },
  { id: 'x_hierro', item: 'mineral_hierro', source: 'iron', time: 2, level: 1 },
  { id: 'x_cobre', item: 'mineral_cobre', source: 'copper', time: 2, level: 1 },
  { id: 'x_carbon', item: 'carbon', source: 'coal', time: 2, level: 1 },
  { id: 'x_arcano', item: 'cristal_arcano', source: 'arcane', time: 3, level: 4 },
];
export const EXTRACTION: Record<string, ExtractDef> = Object.fromEntries(EXTRACTIONS.map(r => [r.id, r]));
