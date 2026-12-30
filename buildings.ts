import type { Stock } from './items';
import type { UpgradeId } from './upgrades';

export type Kind = 'extractor' | 'machine' | 'store' | 'nexus' | 'trader' | 'belt' | 'router' | 'tunnel';
export type Category = 'extraccion' | 'procesamiento' | 'manufactura' | 'transporte' | 'almacenamiento' | 'infraestructura';
export const CATEGORIES: { id: Category; name: string; icon: string }[] = [
  { id: 'extraccion', name: 'Extracción', icon: 'extractor_mineral' },
  { id: 'procesamiento', name: 'Procesamiento', icon: 'fundicion' },
  { id: 'manufactura', name: 'Manufactura', icon: 'taller_mecanico' },
  { id: 'transporte', name: 'Transporte', icon: 'cinta2' },
  { id: 'almacenamiento', name: 'Almacenamiento', icon: 'almacen' },
  { id: 'infraestructura', name: 'Infraestructura', icon: 'nexo' },
];

/** Puerto físico: casilla interior (x,y) y dirección `d` hacia fuera. 0=E 1=S 2=O 3=N, con el edificio mirando al este. */
export interface PortDef { x: number; y: number; d: number; io: 'in' | 'out' }

export interface BuildingDef {
  id: string; name: string; desc: string; level: number; kind: Kind; cat: Category; size: number;
  cost: { cr: number; items: Stock };
  ports: PortDef[];
  recipes?: string[];
  cap?: number;
  /** Desplazamiento por tick en unidades de cinta (240 = 1 casilla). */
  speed?: number;
  range?: number;
  router?: 'split' | 'filter' | 'dist';
  upgrades?: UpgradeId[];
  /** Consumo de energía arcana. Reservado para el nivel 6: ahora siempre 0. */
  power?: number;
}

const P = (x: number, y: number, d: number, io: 'in' | 'out'): PortDef => ({ x, y, d, io });
const OUT2 = [P(1, 0, 0, 'out')];
const M2 = [P(0, 0, 2, 'in'), P(0, 1, 2, 'in'), P(1, 0, 0, 'out')];
const M3 = [P(0, 0, 2, 'in'), P(0, 1, 2, 'in'), P(0, 2, 2, 'in'), P(1, 0, 3, 'in'), P(1, 2, 1, 'in'), P(2, 1, 0, 'out')];
const S2 = [P(0, 0, 2, 'in'), P(0, 1, 2, 'in'), P(1, 0, 0, 'out'), P(1, 1, 0, 'out')];
const S3 = [P(0, 0, 2, 'in'), P(0, 1, 2, 'in'), P(0, 2, 2, 'in'), P(2, 0, 0, 'out'), P(2, 1, 0, 'out'), P(2, 2, 0, 'out')];
const NX = [P(2, 1, 0, 'in'), P(1, 2, 1, 'in'), P(0, 1, 2, 'in'), P(1, 0, 3, 'in')];
const T2 = [P(0, 0, 2, 'in'), P(0, 1, 2, 'in'), P(1, 0, 0, 'in'), P(1, 1, 0, 'in')];

const EXT: UpgradeId[] = ['velocidad', 'capacidad', 'radio', 'eficiencia', 'procesamiento'];
const FAB: UpgradeId[] = ['velocidad', 'capacidad', 'eficiencia', 'consumo', 'procesamiento'];

export const BUILDINGS: BuildingDef[] = [
  // ── Transporte ──
  { id: 'cinta1', name: 'Cinta básica', desc: 'Mueve 3 objetos por segundo. Arrastra para trazar líneas largas.', level: 1, kind: 'belt', cat: 'transporte', size: 1, speed: 18, ports: [], cost: { cr: 1, items: { madera: 1 } } },
  { id: 'cinta2', name: 'Cinta mejorada', desc: 'Mueve 6 objetos por segundo. Puedes trazarla sobre una cinta existente para mejorarla.', level: 3, kind: 'belt', cat: 'transporte', size: 1, speed: 36, ports: [], cost: { cr: 4, items: { engranaje: 1, lingote_hierro: 1 } } },
  { id: 'cinta3', name: 'Cinta avanzada', desc: 'Mueve 10 objetos por segundo sobre rodillos rúnicos.', level: 5, kind: 'belt', cat: 'transporte', size: 1, speed: 60, ports: [], cost: { cr: 12, items: { hierro_runico: 1, eje: 1 } } },
  { id: 'divisor', name: 'Divisor', desc: 'Reparte por turnos lo que recibe entre el frente y los dos lados.', level: 1, kind: 'router', router: 'split', cat: 'transporte', size: 1, speed: 60, ports: [], cost: { cr: 10, items: { madera: 6, piedra: 4 } } },
  { id: 'filtro', name: 'Filtro', desc: 'El material elegido sigue recto; todo lo demás sale por los lados.', level: 2, kind: 'router', router: 'filter', cat: 'transporte', size: 1, speed: 60, ports: [], cost: { cr: 25, items: { tablon: 4, lingote_hierro: 2 } } },
  { id: 'distribuidor', name: 'Distribuidor', desc: 'Asigna un material a cada salida. Las salidas en «Resto» reciben lo que no tenga salida propia.', level: 3, kind: 'router', router: 'dist', cat: 'transporte', size: 1, speed: 60, ports: [], cost: { cr: 60, items: { engranaje: 4, placa: 2 } } },
  { id: 'tunel1', name: 'Túnel', desc: 'Pareja de bocas, hasta 6 casillas. Pasa bajo cintas, agua y montaña, nunca bajo edificios.', level: 2, kind: 'tunnel', cat: 'transporte', size: 1, speed: 36, range: 6, ports: [], cost: { cr: 20, items: { tablon: 6, bloque: 6 } } },
  { id: 'tunel2', name: 'Túnel rúnico', desc: 'Pareja de bocas, hasta 14 casillas, a velocidad de cinta avanzada.', level: 4, kind: 'tunnel', cat: 'transporte', size: 1, speed: 60, range: 14, ports: [], cost: { cr: 90, items: { viga: 4, hierro_runico: 4 } } },
  // ── Extracción ──
  { id: 'extractor_madera', name: 'Extractor de madera', desc: 'Tala los árboles de su radio sin agotarlos. Cuantos más árboles, más rápido.', level: 1, kind: 'extractor', cat: 'extraccion', size: 2, ports: OUT2, recipes: ['x_madera'], cap: 20, upgrades: EXT, cost: { cr: 40, items: { madera: 10 } } },
  { id: 'cantera', name: 'Cantera', desc: 'Extrae piedra de rocas y montañas, o arena de las playas.', level: 1, kind: 'extractor', cat: 'extraccion', size: 2, ports: OUT2, recipes: ['x_piedra', 'x_arena'], cap: 20, upgrades: EXT, cost: { cr: 50, items: { madera: 15 } } },
  { id: 'extractor_mineral', name: 'Extractor mineral', desc: 'Configurable: hierro, cobre, carbón o cristal arcano, según el yacimiento.', level: 1, kind: 'extractor', cat: 'extraccion', size: 2, ports: OUT2, recipes: ['x_hierro', 'x_cobre', 'x_carbon', 'x_arcano'], cap: 20, upgrades: EXT, cost: { cr: 80, items: { madera: 20, piedra: 15 } } },
  // ── Producción ──
  { id: 'aserradero', name: 'Aserradero', desc: 'Convierte madera en tablones.', level: 2, kind: 'machine', cat: 'procesamiento', size: 2, ports: M2, recipes: ['tablon'], cap: 20, upgrades: FAB, cost: { cr: 100, items: { madera: 30, piedra: 20 } } },
  { id: 'canteria', name: 'Taller de cantería', desc: 'Talla piedra en bloques regulares.', level: 2, kind: 'machine', cat: 'procesamiento', size: 2, ports: M2, recipes: ['bloque'], cap: 20, upgrades: FAB, cost: { cr: 100, items: { madera: 30, piedra: 25 } } },
  { id: 'fundicion', name: 'Fundición', desc: 'Funde minerales, vidrio y ladrillos.', level: 2, kind: 'machine', cat: 'procesamiento', size: 2, ports: M2, recipes: ['hierro', 'hierro_veg', 'cobre', 'cobre_veg', 'vidrio', 'ladrillo'], cap: 20, upgrades: FAB, cost: { cr: 150, items: { piedra: 50, madera: 20 } } },
  { id: 'carbonera', name: 'Carbonera', desc: 'Cuece madera hasta volverla carbón vegetal.', level: 2, kind: 'machine', cat: 'procesamiento', size: 2, ports: M2, recipes: ['carbon_vegetal'], cap: 20, upgrades: FAB, cost: { cr: 120, items: { bloque: 20, madera: 20 } } },
  { id: 'herreria', name: 'Herrería', desc: 'Forja placas, clavos, herramientas y escudos.', level: 3, kind: 'machine', cat: 'manufactura', size: 2, ports: M2, recipes: ['placa', 'clavo', 'herramienta', 'escudo'], cap: 24, upgrades: FAB, cost: { cr: 250, items: { tablon: 30, bloque: 20, lingote_hierro: 15 } } },
  { id: 'taller_mecanico', name: 'Taller mecánico', desc: 'Engranajes, ejes y núcleos mecánicos.', level: 3, kind: 'machine', cat: 'manufactura', size: 3, ports: M3, recipes: ['engranaje', 'eje', 'nucleo_mecanico'], cap: 24, upgrades: FAB, cost: { cr: 400, items: { tablon: 30, bloque: 20, lingote_hierro: 20, placa: 10 } } },
  { id: 'fabrica_componentes', name: 'Fábrica de componentes', desc: 'Bobina cobre y monta componentes mecánicos.', level: 3, kind: 'machine', cat: 'manufactura', size: 3, ports: M3, recipes: ['bobina', 'componente', 'componente_ens'], cap: 24, upgrades: FAB, cost: { cr: 500, items: { ladrillo: 20, placa: 20, engranaje: 10 } } },
  { id: 'taller_estructural', name: 'Taller estructural', desc: 'Vigas reforzadas para grandes obras.', level: 3, kind: 'machine', cat: 'manufactura', size: 3, ports: M3, recipes: ['viga', 'viga_clavada'], cap: 24, upgrades: FAB, cost: { cr: 400, items: { bloque: 30, ladrillo: 20, clavo: 30 } } },
  // ── Arcano ──
  { id: 'forja_runica', name: 'Forja rúnica', desc: 'Funde cristal en el metal y graba runas en los componentes.', level: 4, kind: 'machine', cat: 'manufactura', size: 3, ports: M3, recipes: ['hierro_runico', 'componente_grabado'], cap: 24, upgrades: FAB, cost: { cr: 1000, items: { viga: 20, ladrillo: 30, placa: 20 } } },
  { id: 'taller_encantado', name: 'Taller de mecanismos encantados', desc: 'Da vida a los componentes grabados.', level: 4, kind: 'machine', cat: 'manufactura', size: 3, ports: M3, recipes: ['mecanismo_encantado'], cap: 24, upgrades: FAB, cost: { cr: 1400, items: { viga: 15, hierro_runico: 20, componente: 10 } } },
  { id: 'refinadora', name: 'Refinadora de cristales', desc: 'Pule cristales arcanos con arena.', level: 5, kind: 'machine', cat: 'procesamiento', size: 3, ports: M3, recipes: ['cristal_refinado'], cap: 24, upgrades: FAB, cost: { cr: 2000, items: { viga: 20, hierro_runico: 30, vidrio: 20 } } },
  { id: 'destileria', name: 'Destilería arcana', desc: 'Destila esencia mágica del cristal.', level: 5, kind: 'machine', cat: 'procesamiento', size: 3, ports: M3, recipes: ['esencia'], cap: 24, upgrades: FAB, cost: { cr: 2200, items: { vidrio: 40, hierro_runico: 20, bobina: 20 } } },
  { id: 'laboratorio', name: 'Laboratorio alquímico', desc: 'Compuestos alquímicos y núcleos arcanos.', level: 5, kind: 'machine', cat: 'manufactura', size: 3, ports: M3, recipes: ['compuesto', 'nucleo_arcano'], cap: 24, upgrades: FAB, cost: { cr: 3200, items: { mecanismo_encantado: 8, vidrio: 40, hierro_runico: 30, cristal_refinado: 10 } } },
  // ── Especial ──
  { id: 'almacen', name: 'Almacén básico', desc: 'Guarda 400 unidades mezcladas y las sirve por dos salidas.', level: 1, kind: 'store', cat: 'almacenamiento', size: 2, ports: S2, cap: 400, upgrades: ['capacidad'], cost: { cr: 60, items: { madera: 20, piedra: 10 } } },
  { id: 'almacen2', name: 'Almacén reforzado', desc: 'Guarda 2.400 unidades y tiene tres salidas.', level: 4, kind: 'store', cat: 'almacenamiento', size: 3, ports: S3, cap: 2400, upgrades: ['capacidad'], cost: { cr: 800, items: { viga: 20, ladrillo: 40 } } },
  { id: 'comercio', name: 'Puesto comercial', desc: 'Compra por cinta producción nueva, lejos de un Nexo. Paga lo mismo, pero se queda el material y no cuenta como contribución.', level: 1, kind: 'trader', cat: 'infraestructura', size: 2, ports: T2, cost: { cr: 60, items: { madera: 20 } } },
  { id: 'nexo', name: 'Nexo', desc: 'Corazón de la progresión: cada contribución paga créditos y suma al historial común.', level: 4, kind: 'nexus', cat: 'infraestructura', size: 3, ports: NX, cost: { cr: 5000, items: { bloque: 200, cristal_arcano: 60, hierro_runico: 40 } } },
];

export const BUILDING: Record<string, BuildingDef> = Object.fromEntries(BUILDINGS.map(b => [b.id, b]));
