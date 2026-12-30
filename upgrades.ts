import type { Stock } from './items';
import type { BuildingDef } from './buildings';

export type UpgradeId = 'velocidad' | 'capacidad' | 'eficiencia' | 'consumo' | 'radio' | 'procesamiento';
export interface UpgradeDef { id: UpgradeId; name: string; desc: string; mats: Stock[] }

export const MAX_UPGRADE = 3;
/** Efecto por nivel de mejora. */
export const UP = { velocidad: 0.25, capacidad: 0.5, eficiencia: 0.06, consumo: 0.06, radio: 1, procesamiento: 1 } as const;

export const UPGRADES: UpgradeDef[] = [
  { id: 'velocidad', name: 'Velocidad', desc: '+25 % de velocidad', mats: [{ madera: 20, piedra: 10 }, { engranaje: 8, placa: 6 }, { hierro_runico: 8, mecanismo_encantado: 3 }] },
  { id: 'capacidad', name: 'Capacidad', desc: '+50 % de inventario', mats: [{ madera: 30 }, { bloque: 20, clavo: 20 }, { viga: 8, hierro_runico: 6 }] },
  { id: 'eficiencia', name: 'Eficiencia', desc: '+6 % de producto extra', mats: [{ hierro_runico: 5, engranaje: 5 }, { cristal_refinado: 8, mecanismo_encantado: 2 }, { nucleo_arcano: 1, compuesto_alquimico: 8 }] },
  { id: 'consumo', name: 'Ahorro de material', desc: '−6 % de ingredientes', mats: [{ hierro_runico: 5, bobina: 5 }, { cristal_refinado: 8, mecanismo_encantado: 2 }, { nucleo_arcano: 1, compuesto_alquimico: 8 }] },
  { id: 'radio', name: 'Radio de extracción', desc: '+1 casilla de radio', mats: [{ herramienta: 5 }, { herramienta: 10, viga: 8 }, { cristal_refinado: 10, hierro_runico: 10 }] },
  { id: 'procesamiento', name: 'Procesamiento', desc: '+1 lote por ciclo', mats: [{ componente: 6, hierro_runico: 6 }, { mecanismo_encantado: 5, compuesto_alquimico: 6 }, { nucleo_arcano: 3, nucleo_mecanico: 3 }] },
];
export const UPGRADE = Object.fromEntries(UPGRADES.map(u => [u.id, u])) as Record<UpgradeId, UpgradeDef>;

/** Coste de pasar al nivel `lvl` (1..3) de una mejora en un edificio concreto. */
export function upgradeCost(def: BuildingDef, id: UpgradeId, lvl: number): { cr: number; items: Stock } {
  const base = Math.max(60, def.cost.cr * 0.6);
  return { cr: Math.round(base * Math.pow(lvl, 1.6)), items: UPGRADE[id].mats[lvl - 1] };
}
