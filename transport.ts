import type { ItemId } from './items';
import { cellKey, DX, DY, opp, rotCell } from './grid';
import { SPACING, take, type BeltItem, type Ent, type Link, type State } from './types';
import { receive } from './machines';

export const isConveyor = (e: Ent) => e.def.kind === 'belt' || e.def.kind === 'router' || e.def.kind === 'tunnel';
/** Salidas de un divisor en orden: frente, derecha, izquierda. */
export const ROUTER_DIRS = [0, 1, 3];

export function portsOf(def: Ent['def'], x: number, y: number, rot: number) {
  return def.ports.map(p => { const [a, b] = rotCell(p.x, p.y, def.size, rot); return { x: x + a, y: y + b, d: (p.d + rot) & 3, io: p.io }; });
}
/** ¿Puede entrar un objeto en la casilla (x,y) de `t` moviéndose en dirección `d`? Regla geométrica pura. */
export function canEnter(t: Ent, x: number, y: number, d: number): boolean {
  switch (t.def.kind) {
    case 'belt': return d !== opp(t.rot);
    case 'router': return d === t.rot;
    case 'tunnel': return !t.isExit && d === t.rot;
    default: return portsOf(t.def, t.x, t.y, t.rot).some(p => p.io === 'in' && p.x === x && p.y === y && p.d === opp(d));
  }
}
/** Conexión en el borde de una estructura: casilla propia (x,y), lado `d` hacia fuera y si entra o sale. */
export interface Flow { x: number; y: number; d: number; io: 'in' | 'out' }
/**
 * Todas las entradas y salidas de una estructura colocada o por colocar, con las mismas reglas que mueven los objetos
 * (`canEnter` y `rebuildTopology`; lo comprueba flow.test.ts). De aquí salen las flechas de la previsualización.
 */
export function flowsOf(def: Ent['def'], x: number, y: number, rot: number, o: { isExit?: boolean; cfg?: Ent['cfg'] } = {}): Flow[] {
  const f = (d: number, io: Flow['io']): Flow => ({ x, y, d: (rot + d) & 3, io });
  switch (def.kind) {
    case 'belt': return [f(2, 'in'), f(1, 'in'), f(3, 'in'), f(0, 'out')];
    case 'router': return [f(2, 'in'), ...ROUTER_DIRS.filter((_, i) => def.router !== 'dist' || !o.cfg || o.cfg[i] !== null).map(d => f(d, 'out'))];
    case 'tunnel': return [o.isExit ? f(0, 'out') : f(2, 'in')];
    default: return portsOf(def, x, y, rot);
  }
}
/** Sentido en el que avanza el material por esa conexión. */
export const flowDir = (f: Flow) => (f.io === 'out' ? f.d : opp(f.d));
/** ¿Encaja ya con lo que hay construido al otro lado? */
export function flowLinked(s: State, f: Flow): boolean {
  const x = f.x + DX[f.d], y = f.y + DY[f.d], t = s.grid.get(cellKey(x, y));
  if (!t) return false;
  return f.io === 'out' ? canEnter(t, x, y, f.d) : flowsOf(t.def, t.x, t.y, t.rot, t).some(o => o.io === 'out' && o.x === x && o.y === y && o.d === opp(f.d));
}
function link(s: State, x: number, y: number, d: number): Link | null {
  const nx = x + DX[d], ny = y + DY[d], t = s.grid.get(cellKey(nx, ny));
  return t && canEnter(t, nx, ny, d) ? { t, d } : null;
}

/** Recalcula conexiones y el orden de simulación (aguas abajo primero). Solo al construir o derribar. */
export function rebuildTopology(s: State) {
  s.topoDirty = false; s.topo++;
  s.conveyors = []; s.buildings = [];
  for (const e of s.ents.values()) { e.feeders = 0; if (!isConveyor(e)) s.buildings.push(e); }
  for (const e of s.ents.values()) {
    if (e.def.kind === 'belt') e.links = [link(s, e.x, e.y, e.rot)];
    else if (e.def.kind === 'router') e.links = ROUTER_DIRS.map(r => link(s, e.x, e.y, (e.rot + r) & 3));
    else if (e.def.kind === 'tunnel') { const o = s.ents.get(e.pair); e.links = !e.isExit && o ? [link(s, o.x, o.y, o.rot)] : []; }
    else e.links = portsOf(e.def, e.x, e.y, e.rot).filter(p => p.io === 'out').map(p => link(s, p.x, p.y, p.d));
    for (const l of e.links) if (l) l.t.feeders |= 1 << l.d;
  }
  const seen = new Set<Ent>();
  for (const root of s.ents.values()) {
    if (!isConveyor(root) || root.isExit || seen.has(root)) continue;
    const stack: [Ent, number][] = [[root, 0]];
    seen.add(root);
    while (stack.length) {
      const top = stack[stack.length - 1], l = top[0].links[top[1]++];
      if (l) { if (isConveyor(l.t) && !seen.has(l.t)) { seen.add(l.t); stack.push([l.t, 0]); } }
      else if (top[1] > top[0].links.length) { s.conveyors.push(top[0]); stack.pop(); }
    }
  }
}

/** Mete un objeto en una cinta conservando orden y separación. Alterna entre entradas en las uniones. */
export function insertItem(s: State, t: Ent, k: ItemId, d: number, over: number, moved: number, old = false): boolean {
  const tail = t.items[t.items.length - 1], max = tail ? tail.p - SPACING : t.len;
  if (max < 0) { t.wait[d] = s.tick; return false; }
  for (let e = 0; e < 4; e++) if (e !== d && t.wait[e] >= s.tick - 1 && t.served[e] < t.served[d]) { t.wait[d] = s.tick; return false; }
  t.wait[d] = -9; t.served[d] = ++t.seq;
  t.items.push({ k, p: Math.min(over, max), m: moved, f: d, ...(old && { s: true }) });
  return true;
}
/** Entrega un objeto al destino de un enlace, sea cinta o edificio. */
export function push(s: State, l: Link, k: ItemId, over = 0, moved = 0, old = false): boolean {
  return isConveyor(l.t) ? insertItem(s, l.t, k, l.d, over, moved, old) : receive(s, l.t, k, old);
}

/** Salidas permitidas para un material en un divisor/filtro/distribuidor (índices de ROUTER_DIRS). */
export function allowedOuts(e: Ent, k: ItemId): number[] {
  const on = (i: number) => !!e.links[i];
  if (e.def.router === 'filter') return !e.cfg[0] || e.cfg[0] === k ? [0].filter(on) : [1, 2].filter(on);
  if (e.def.router === 'dist') {
    const own = [0, 1, 2].filter(i => e.cfg[i] === k);
    return (own.length ? own : [0, 1, 2].filter(i => e.cfg[i] === '*')).filter(on);
  }
  return [0, 1, 2].filter(on);
}
function pickOut(e: Ent, it: BeltItem): number | undefined {
  const a = allowedOuts(e, it.k);
  if (!a.length) return undefined;
  for (let i = 0; i < 3; i++) { const c = (e.rr + i) % 3; if (a.includes(c)) { e.rr = (c + 1) % 3; return c; } }
  return undefined;
}
function exit(s: State, e: Ent, it: BeltItem, over: number, v: number): boolean {
  if (e.def.kind !== 'router') { const l = e.links[0]; return !!l && push(s, l, it.k, over, v, it.s); }
  const a = allowedOuts(e, it.k);
  if (it.o !== undefined && a.includes(it.o) && push(s, e.links[it.o]!, it.k, over, v, it.s)) return true;
  for (const i of a) if (i !== it.o && push(s, e.links[i]!, it.k, over, v, it.s)) return true;
  return false;
}

/** Hasta dónde puede avanzar el primero de la fila sin pisar al último del tramo siguiente. */
function headLimit(e: Ent, it: BeltItem): number {
  const gap = (l: Link | null) => (!l || !isConveyor(l.t) || !l.t.items.length ? e.len : Math.min(e.len, e.len + l.t.items[l.t.items.length - 1].p - SPACING));
  // En un divisor basta con que una salida permitida tenga hueco: una rama atascada no frena a las demás.
  return e.def.kind === 'router' ? Math.max(0, ...allowedOuts(e, it.k).map(i => gap(e.links[i]))) : gap(e.links[0]);
}

export function conveyorTick(s: State, e: Ent) {
  const a = e.items, v = e.def.speed!, router = e.def.kind === 'router';
  let limit = 0;
  for (let i = 0; i < a.length; i++) {
    const it = a[i], want = it.p + v;
    if (i === 0 && want >= e.len && exit(s, e, it, want - e.len, v)) { a.shift(); i--; continue; }
    if (i === 0) limit = headLimit(e, it);
    const np = Math.max(it.p, Math.min(want, limit));
    it.m = np - it.p; it.p = np;
    limit = np - SPACING;
    if (router && it.o === undefined && np >= e.len / 2) it.o = pickOut(e, it);
  }
}

/** Expulsa productos por los puertos de salida, rotando entre materiales. */
export function pushOutputs(s: State, e: Ent) {
  if (!e.links.length) return;
  for (const l of e.links) {
    if (!l) continue;
    const ks = Object.keys(e.out) as ItemId[];
    if (!ks.length) return;
    for (let i = 0; i < ks.length; i++) {
      const k = ks[(e.rr + i) % ks.length];
      if (e.def.kind === 'store' && e.cfg[0] && e.cfg[0] !== k) continue;
      const v = l.t.def.speed ?? 0;
      const old = e.def.kind === 'store' && (e.old[k] ?? 0) > 0;
      if (push(s, l, k, v, v, old)) { if (old) take(e.old, k, 1); if (e.out[k]! <= 1) delete e.out[k]; else e.out[k]!--; e.rr = (e.rr + i + 1) % 1024; break; }
    }
  }
}
