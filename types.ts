import type { ItemId, Stock } from './items';
import type { BuildingDef } from './buildings';
import type { UpgradeId } from './upgrades';
import type { World } from './world';

export const TPS = 20;
/** Longitud de una casilla de cinta y separación mínima entre objetos, en unidades enteras. */
export const TILE_LEN = 240;
export const SPACING = 120;

/** Objeto físico sobre una cinta. */
export interface BeltItem {
  k: ItemId;
  /** Posición a lo largo del tramo. */ p: number;
  /** Avance en el último tick (para interpolar). */ m: number;
  /** Dirección de movimiento con la que entró. */ f: number;
  /** Salida elegida en un divisor/filtro/distribuidor. */ o?: number;
  /** true si esta unidad ya se contribuyó al Nexo (no vuelve a pagar). */ s?: boolean;
}

/** 'nopower' queda reservado para el nivel 6: ningún edificio actual consume energía. */
export type MachineState = 'working' | 'waiting' | 'blocked' | 'nopower' | 'stopped' | 'norecipe';

export interface Link { t: Ent; d: number }

export interface Ent {
  id: number; def: BuildingDef; x: number; y: number; rot: number;
  // Transporte
  items: BeltItem[]; len: number; rr: number;
  /** Turnos de incorporación por dirección de entrada, para que las uniones sean justas. */
  wait: number[]; served: number[]; seq: number;
  /** Pareja de túnel: la entrada guarda los objetos; la salida apunta a la entrada. */
  pair: number; isExit: boolean;
  /** Filtro: material recto. Distribuidor: [frente, derecha, izquierda], '*' = resto, null = cerrada. */
  cfg: (ItemId | '*' | null)[];
  // Máquinas
  recipe: string | null; inv: Stock; out: Stock;
  /** Parte de `inv` + `out` que ya se contribuyó. Lo demás es producción nueva. */ old: Stock;
  prog: number; run: number; paused: boolean; state: MachineState;
  upg: Partial<Record<UpgradeId, number>>;
  /** Fracciones acumuladas de eficiencia y ahorro. */
  frac: Record<string, number>;
  made: number; rich: number;
  // Caché de topología (no se guarda)
  links: (Link | null)[]; feeders: number;
}

export interface Stats { made: Stock[]; used: Stock[]; earned: number[]; i: number }

export type Spend = 'construccion' | 'mejoras' | 'investigacion';
/** Libro de cuentas acumulado de la partida. Cada concepto se lleva por separado. */
export interface Ledger {
  /** Unidades creadas en el mundo (extraídas, recolectadas o fabricadas). */ produced: Stock;
  /** Unidades consumidas como ingrediente. */ consumed: Stock;
  /** Unidades que ya han generado recompensa. Nunca supera a `produced`. */ rewarded: Stock;
  /** Créditos ganados por material. */ income: Stock;
  earned: number; spent: Record<Spend, number>;
  /** Ganado y gastado por minuto de juego (los últimos HISTORY_MIN). */ history: [number, number][]; histEnd: number;
}
export const HISTORY_MIN = 60;
export const newLedger = (): Ledger => ({ produced: {}, consumed: {}, rewarded: {}, income: {}, earned: 0, spent: { construccion: 0, mejoras: 0, investigacion: 0 }, history: [[0, 0]], histEnd: 0 });

export interface State {
  seed: number; world: World; tick: number; credits: number; nextId: number;
  ents: Map<number, Ent>; grid: Map<number, Ent>;
  /** Inventario: todo lo que el jugador tiene disponible para construir, mejorar y rellenar máquinas. */ inventory: Stock;
  /** Parte del inventario que aún no se ha contribuido al Nexo. Siempre ≤ inventory. */ fresh: Stock;
  /** Historial permanente de contribuciones. */ history: Stock;
  techs: Set<string>; ledger: Ledger;
  unl: { buildings: Set<string>; recipes: Set<string>; upgrades: Partial<Record<UpgradeId, number>>; bonus: { extraccion: number; produccion: number; venta: number } };
  stats: Stats;
  // Topología derivada
  topoDirty: boolean; topo: number; conveyors: Ent[]; buildings: Ent[];
  won: boolean;
}

export const add = (s: Stock, k: ItemId, n: number) => {
  const v = (s[k] ?? 0) + n;
  if (v <= 0) delete s[k]; else s[k] = v;
};
export const total = (s: Stock) => { let t = 0; for (const k in s) t += s[k as ItemId]!; return t; };
export const entries = (s: Stock) => Object.entries(s) as [ItemId, number][];

/** Resta como mucho lo que hay y devuelve lo restado. */
export const take = (s: Stock, k: ItemId, n: number) => { const t = Math.min(n, s[k] ?? 0); if (t > 0) add(s, k, -t); return Math.max(0, t); };
