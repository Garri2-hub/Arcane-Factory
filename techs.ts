import type { Stock } from './items';
import type { UpgradeId } from './upgrades';

export type Branch = 'ext' | 'mec' | 'ene' | 'con' | 'aut';
export const BRANCHES: { id: Branch; name: string; short: string }[] = [
  { id: 'ext', name: 'Extracción y materiales', short: 'Extracción' },
  { id: 'mec', name: 'Ingeniería mecánica', short: 'Mecánica' },
  { id: 'ene', name: 'Energía y electrónica', short: 'Energía' },
  { id: 'con', name: 'Construcción e infraestructura', short: 'Construcción' },
  { id: 'aut', name: 'Automatización y tecnología avanzada', short: 'Automatismos' },
];

/** Los niveles 6-10 existen como datos para ampliar el juego; `ready: false` los marca como no jugables. */
export const LEVELS: { n: number; name: string; ready: boolean }[] = [
  { n: 1, name: 'Recursos primordiales', ready: true },
  { n: 2, name: 'Artesanía industrial', ready: true },
  { n: 3, name: 'Forja y manufactura', ready: true },
  { n: 4, name: 'Ingeniería rúnica', ready: true },
  { n: 5, name: 'Alquimia y esencia', ready: true },
  { n: 6, name: 'Energía arcana', ready: false },
  { n: 7, name: 'Autómatas', ready: false },
  { n: 8, name: 'Ingeniería mística', ready: false },
  { n: 9, name: 'Maestría arcana', ready: false },
  { n: 10, name: 'Ascensión del Nexo', ready: false },
];

/** Tecnologías del nivel anterior necesarias para poder investigar un nivel. */
export const PREV_LEVEL_TECHS = 3;

export interface TechDef {
  id: string; name: string; desc: string; level: number; branch: Branch;
  pre: string[];
  /** Cantidades del historial permanente del Nexo (no se gastan). */
  need: Stock;
  cr: number;
  unlock?: { buildings?: string[]; recipes?: string[]; upgrades?: Partial<Record<UpgradeId, number>> };
  /** Bonificaciones globales de velocidad / recompensa. */
  bonus?: { extraccion?: number; produccion?: number; venta?: number };
}

export const START_UNLOCKS = { buildings: ['cinta1', 'extractor_madera', 'cantera', 'comercio'], recipes: ['x_madera', 'x_piedra'] };

const T = (id: string, level: number, branch: Branch, name: string, desc: string, pre: string[], cr: number, need: Stock, rest: Pick<TechDef, 'unlock' | 'bonus'>): TechDef =>
  ({ id, level, branch, name, desc, pre, cr, need, ...rest });

export const TECHS: TechDef[] = [
  // Nivel 1
  T('ext1', 1, 'ext', 'Prospección mineral', 'Extrae hierro, cobre y carbón.', [], 0, { madera: 40, piedra: 30 }, { unlock: { buildings: ['extractor_mineral'], recipes: ['x_hierro', 'x_cobre', 'x_carbon'] } }),
  T('mec1', 1, 'mec', 'Poleas y rodillos', 'Primera mejora de velocidad para cualquier máquina.', [], 50, { madera: 100 }, { unlock: { upgrades: { velocidad: 1 } } }),
  T('ene1', 1, 'ene', 'Dominio del fuego', 'Herramientas templadas: +10 % de extracción en toda la fábrica.', ['ext1'], 60, { carbon: 50 }, { bonus: { extraccion: 0.1 } }),
  T('con1', 1, 'con', 'Almacenaje', 'Almacenes y primera mejora de capacidad.', [], 40, { madera: 60, piedra: 60 }, { unlock: { buildings: ['almacen'], upgrades: { capacidad: 1 } } }),
  T('aut1', 1, 'aut', 'Bifurcaciones', 'Divisores para repartir una cinta.', [], 50, { madera: 80, piedra: 80 }, { unlock: { buildings: ['divisor'] } }),
  // Nivel 2
  T('ext2', 2, 'ext', 'Cantería', 'Talla bloques y extrae arena.', ['ext1'], 100, { piedra: 200 }, { unlock: { buildings: ['canteria'], recipes: ['bloque', 'x_arena'] } }),
  T('mec2', 2, 'mec', 'Carpintería', 'Aserraderos y tablones.', ['mec1'], 100, { madera: 250 }, { unlock: { buildings: ['aserradero'], recipes: ['tablon'] } }),
  T('ene2', 2, 'ene', 'Fundición', 'Lingotes de hierro y de cobre.', ['ene1', 'ext1'], 150, { mineral_hierro: 100, mineral_cobre: 60, carbon: 100 }, { unlock: { buildings: ['fundicion'], recipes: ['hierro', 'cobre'] } }),
  T('ene2b', 2, 'ene', 'Hornos de carbón y vidrio', 'Carbonera, vidrio, ladrillos y fundición con carbón vegetal.', ['ene2', 'ext2'], 200, { bloque: 60, arena: 80, lingote_hierro: 40 }, { unlock: { buildings: ['carbonera'], recipes: ['carbon_vegetal', 'vidrio', 'ladrillo', 'hierro_veg', 'cobre_veg'] } }),
  T('con2', 2, 'con', 'Galerías subterráneas', 'Túneles de hasta 6 casillas.', ['con1', 'ext2', 'mec2'], 150, { bloque: 80, tablon: 80 }, { unlock: { buildings: ['tunel1'] } }),
  T('aut2', 2, 'aut', 'Clasificación', 'Filtros para separar cintas mezcladas.', ['aut1', 'mec2', 'ene2'], 200, { tablon: 100, lingote_hierro: 60 }, { unlock: { buildings: ['filtro'] } }),
  // Nivel 3
  T('mec3', 3, 'mec', 'Herrería', 'Placas, clavos, herramientas y escudos.', ['mec2', 'ene2', 'ext2'], 350, { lingote_hierro: 300, tablon: 300, bloque: 90 }, { unlock: { buildings: ['herreria'], recipes: ['placa', 'clavo', 'herramienta', 'escudo'] } }),
  T('mec3b', 3, 'mec', 'Taller mecánico', 'Engranajes y ejes.', ['mec3'], 400, { placa: 90, herramienta: 30 }, { unlock: { buildings: ['taller_mecanico'], recipes: ['engranaje', 'eje'] } }),
  T('ene3', 3, 'ene', 'Bobinado y ensamblaje', 'Bobinas, componentes y núcleos mecánicos.', ['mec3b', 'ene2b'], 600, { lingote_cobre: 225, engranaje: 90, eje: 45 }, { unlock: { buildings: ['fabrica_componentes'], recipes: ['bobina', 'componente', 'componente_ens', 'nucleo_mecanico'] } }),
  T('con3', 3, 'con', 'Estructuras reforzadas', 'Vigas y segunda mejora de capacidad.', ['con2', 'mec3', 'ene2b'], 500, { ladrillo: 150, clavo: 225, tablon: 450 }, { unlock: { buildings: ['taller_estructural'], recipes: ['viga', 'viga_clavada'], upgrades: { capacidad: 2 } } }),
  T('ext3', 3, 'ext', 'Extracción reforzada', 'Mejoras de radio y segunda mejora de velocidad.', ['ext2', 'mec3b'], 600, { herramienta: 75, engranaje: 45 }, { unlock: { upgrades: { radio: 1, velocidad: 2 } } }),
  T('aut3', 3, 'aut', 'Logística mecánica', 'Cintas mejoradas y distribuidores.', ['aut2', 'mec3b'], 700, { engranaje: 120, eje: 90 }, { unlock: { buildings: ['cinta2', 'distribuidor'] } }),
  // Nivel 4
  T('ext4', 4, 'ext', 'Prospección arcana', 'Extrae cristales arcanos y amplía el radio.', ['ext3', 'con3'], 1200, { herramienta: 135, viga: 75 }, { unlock: { recipes: ['x_arcano'], upgrades: { radio: 2 } } }),
  T('mec4', 4, 'mec', 'Forja rúnica', 'Hierro rúnico y componentes grabados.', ['ext4', 'ene3'], 1500, { cristal_arcano: 120, placa: 300, componente: 60 }, { unlock: { buildings: ['forja_runica'], recipes: ['hierro_runico', 'componente_grabado'] } }),
  T('ene4', 4, 'ene', 'Mecanismos encantados', 'Taller de encantamiento y mejoras de eficiencia.', ['mec4'], 2000, { componente_grabado: 60, bobina: 180, hierro_runico: 60 }, { unlock: { buildings: ['taller_encantado'], recipes: ['mecanismo_encantado'], upgrades: { eficiencia: 1 } } }),
  T('con4', 4, 'con', 'Infraestructura rúnica', 'Nuevos Nexos, túneles rúnicos y almacenes reforzados.', ['con3', 'mec4'], 2500, { viga: 180, hierro_runico: 120, vidrio: 150 }, { unlock: { buildings: ['nexo', 'tunel2', 'almacen2'], upgrades: { capacidad: 3 } } }),
  T('aut4', 4, 'aut', 'Calibrado rúnico', 'Mejoras de procesamiento, ahorro y velocidad III.', ['aut3', 'ene4'], 3000, { mecanismo_encantado: 40, nucleo_mecanico: 15 }, { unlock: { upgrades: { procesamiento: 1, consumo: 1, velocidad: 3 } } }),
  // Nivel 5
  T('ext5', 5, 'ext', 'Refinado de cristales', 'Refinadora y radio de extracción máximo.', ['ext4', 'mec4', 'ene2b'], 4000, { cristal_arcano: 400, hierro_runico: 150 }, { unlock: { buildings: ['refinadora'], recipes: ['cristal_refinado'], upgrades: { radio: 3, eficiencia: 2 } } }),
  T('ene5', 5, 'ene', 'Destilación arcana', 'Destilería y esencia mágica.', ['ene4'], 4500, { mecanismo_encantado: 50, vidrio: 250, carbon_vegetal: 200 }, { unlock: { buildings: ['destileria'], recipes: ['esencia'], upgrades: { consumo: 2 } } }),
  T('mec5', 5, 'mec', 'Alquimia aplicada', 'Laboratorio, compuestos y núcleos arcanos.', ['ene5', 'ext5'], 6000, { esencia: 100, cristal_refinado: 80, nucleo_mecanico: 25 }, { unlock: { buildings: ['laboratorio'], recipes: ['compuesto', 'nucleo_arcano'], upgrades: { procesamiento: 2 } } }),
  T('aut5', 5, 'aut', 'Rodillos rúnicos', 'Cintas avanzadas y procesamiento máximo.', ['aut4', 'mec5'], 8000, { compuesto_alquimico: 80, nucleo_mecanico: 40, eje: 300 }, { unlock: { buildings: ['cinta3'], upgrades: { procesamiento: 3 } }, bonus: { produccion: 0.1 } }),
  T('con5', 5, 'con', 'Despertar del Nexo', 'Culmina el nivel 5: mejoras máximas y +15 % en recompensas.', ['con4', 'mec5'], 15000, { nucleo_arcano: 30, compuesto_alquimico: 150, viga: 250 }, { unlock: { upgrades: { eficiencia: 3, consumo: 3 } }, bonus: { venta: 0.15 } }),
];
export const TECH: Record<string, TechDef> = Object.fromEntries(TECHS.map(t => [t.id, t]));
/** Tecnología que cierra el contenido de esta versión. */
export const FINAL_TECH = 'con5';
