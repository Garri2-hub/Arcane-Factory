import { BUILDING } from './buildings';
import { World } from './world';
import { newStats, statsTick } from './stats';
import { newLedger, type State } from './types';
import { machineTick } from './machines';
import { conveyorTick, pushOutputs, rebuildTopology } from './transport';
import { recomputeUnlocks } from './progression';
import { createEnt, register } from './construction';

export function emptyState(seed: number): State {
  const s: State = {
    seed, world: new World(seed), tick: 0, credits: 0, nextId: 1, ents: new Map(), grid: new Map(), inventory: {}, fresh: {}, history: {},
    techs: new Set(), ledger: newLedger(), unl: null!, stats: newStats(), topoDirty: true, topo: 0, conveyors: [], buildings: [], won: false,
  };
  recomputeUnlocks(s);
  return s;
}
export function newGame(seed: number): State {
  const s = emptyState(seed);
  s.credits = 400;
  // Material inicial: sirve para construir, pero no es producción y por tanto no paga.
  s.inventory = { madera: 120, piedra: 40 };
  for (const p of [s.world.nexusA, s.world.nexusB]) register(s, createEnt(s, BUILDING.nexo, p.x, p.y, 0));
  rebuildTopology(s);
  return s;
}
/** Un paso fijo de simulación (1/20 s). No sabe nada de cámara, FPS ni interfaz. */
export function step(s: State) {
  if (s.topoDirty) rebuildTopology(s);
  s.tick++;
  statsTick(s);
  for (const e of s.conveyors) conveyorTick(s, e);
  for (const e of s.buildings) {
    if (e.def.kind === 'machine' || e.def.kind === 'extractor') machineTick(s, e);
    pushOutputs(s, e);
  }
}
