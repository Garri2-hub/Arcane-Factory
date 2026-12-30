import type { ItemId } from './items';
import { add, entries, SPACING, take, total, TPS, type Ent, type Link, type State } from './types';
import { batchOf, capOf, complete, everAccepts, inCap, inRuns, jobOf, outCap, speedOf, store } from './machines';
import { allowedOuts, isConveyor, rebuildTopology } from './transport';

/**
 * Producción offline por intervalos.
 *
 * En vez de repetir la simulación tick a tick, la fábrica se trata como una red de flujo:
 * cada intervalo calcula cuántos ciclos completos pudo hacer cada máquina con el tiempo,
 * los ingredientes, el hueco de salida, lo que admiten sus destinos y el caudal de cada cinta.
 * El coste depende del número de edificios, no de las horas transcurridas.
 */
export const MAX_OFFLINE_S = 24 * 3600;
const MIN_STEP = 60, MAX_STEPS = 96;

/** Caudal máximo de una cinta en objetos/segundo. */
export const beltRate = (e: Ent) => (e.def.speed! * TPS) / SPACING;

interface Net { jam: Set<Ent>; order: Ent[] }

/** Marca los tramos que acabarían atascados con un material que su destino no admite nunca. */
function findJams(s: State): Set<Ent> {
  const jam = new Set<Ent>(), memo = new Map<string, boolean>();
  const ok = (l: Link | null, k: ItemId): boolean => {
    if (!l) return false;
    const e = l.t;
    if (!isConveyor(e)) return everAccepts(e, k);
    const id = e.id + k, m = memo.get(id);
    if (m !== undefined) return m;
    memo.set(id, true); // un bucle de cintas no bloquea por sí mismo
    const r = e.def.kind === 'router' ? allowedOuts(e, k).map(i => ok(e.links[i], k)).some(Boolean) : ok(e.links[0], k);
    memo.set(id, r);
    if (!r) jam.add(e);
    return r;
  };
  for (const e of s.conveyors) for (const it of e.items) if (!ok({ t: e, d: 0 }, it.k)) jam.add(e);
  for (const e of s.buildings) {
    const ks = new Set(Object.keys(e.out) as ItemId[]);
    if (e.recipe && !e.paused) for (const k in jobOf(e.recipe).out) ks.add(k as ItemId);
    for (const k of ks) for (const l of e.links) if (l && !(e.def.kind === 'store' && e.cfg[0] && e.cfg[0] !== k)) ok(l, k);
  }
  return jam;
}

/** Edificios de origen a destino siguiendo las cintas. */
function flowOrder(s: State): Ent[] {
  const seen = new Set<Ent>(), post: Ent[] = [];
  for (const r of s.buildings) {
    if (seen.has(r)) continue;
    seen.add(r);
    const st: [Ent, number][] = [[r, 0]];
    while (st.length) {
      const top = st[st.length - 1];
      if (top[1] >= top[0].links.length) { if (!isConveyor(top[0])) post.push(top[0]); st.pop(); continue; }
      const l = top[0].links[top[1]++];
      if (l && !seen.has(l.t)) { seen.add(l.t); st.push([l.t, 0]); }
    }
  }
  return post.reverse();
}

function interval(s: State, net: Net, dt: number) {
  const carry = new Map<Ent, number>(), limit = new Map<Ent, number>();
  const snap = net.order.filter(e => e.def.kind !== 'nexus' && e.def.kind !== 'trader').map(e => [e, { ...e.inv }, { ...e.out }, { ...e.old }] as const);
  /** Tope de paso por un almacén, aprendido en pases anteriores. */
  const through = new Map<string, number>();
  let cap = new Map<Ent, number>(), want = new Map<Ent, number>(), passing = new Map<string, number>(), runs = new Map<Ent, number>();
  const sinks = new Map<string, [Ent, ItemId, number, number]>();

  for (const e of net.order) if (e.recipe && !e.paused) {
    const v = speedOf(s, e), c = v > 0 ? (dt * v) / jobOf(e.recipe).time + (e.frac.off ?? 0) : 0;
    carry.set(e, c); limit.set(e, Math.floor(c) * batchOf(e));
  }
  const capLeft = (e: Ent) => cap.get(e) ?? Math.floor(beltRate(e) * dt);

  /** Hueco de un edificio durante el intervalo, contando lo que consumirá o dejará salir. */
  const accept = (e: Ent, k: ItemId, depth: number): number => {
    if (e.def.kind === 'machine') {
      const q = e.recipe ? jobOf(e.recipe).in[k] : 0;
      return q ? Math.max(0, inCap(e, q) - (e.inv[k] ?? 0) + (want.get(e) ?? 0) * q) : 0;
    }
    if (e.def.kind === 'store') {
      const id = e.id + k;
      let p = passing.get(id);
      if (p === undefined) {
        passing.set(id, 0); // corta posibles bucles almacén → almacén
        p = Math.min(through.get(id) ?? Infinity, emit(e, k, 1e6, true, depth + 1));
        passing.set(id, p);
      }
      return Math.max(0, capOf(e) - total(e.out) + p);
    }
    return everAccepts(e, k) ? 1e9 : 0;
  };
  /** Reparte `n` a partes iguales entre salidas; lo que una rechaza pasa a las demás. */
  const spread = (ls: (Link | null)[], k: ItemId, n: number, dry: boolean, depth: number, old = false): number => {
    let left = n, open = ls.filter(l => !!l);
    while (left > 0 && open.length) {
      const share = Math.max(1, Math.floor(left / open.length)), next: typeof open = [];
      for (const l of open) { const q = Math.min(share, left), a = send(l, k, q, dry, depth, old); left -= a; if (q > 0 && a >= q) next.push(l); }
      open = next;
    }
    return n - left;
  };
  /** Envía hasta `n` unidades por un enlace y devuelve lo aceptado. Con `dry` solo consulta. */
  const send = (l: Link | null, k: ItemId, n: number, dry: boolean, depth: number, old = false): number => {
    if (!l || n < 1 || depth > 60) return 0;
    let e = l.t, hops = 0;
    const path: Ent[] = [];
    while (isConveyor(e)) {
      if (net.jam.has(e) || ++hops > 20000) return 0;
      n = Math.min(n, capLeft(e));
      if (n < 1) return 0;
      path.push(e);
      if (e.def.kind === 'router') { const r = e; n = spread(allowedOuts(r, k).map(i => r.links[i]), k, n, dry, depth + 1, old); break; }
      if (!e.links[0]) return 0;
      e = e.links[0].t;
    }
    if (!isConveyor(e)) {
      n = Math.min(n, accept(e, k, depth));
      if (!dry && n > 0) {
        if (e.def.kind === 'nexus' || e.def.kind === 'trader') { const id = e.id + k, o = sinks.get(id); if (o) { o[2] += n; if (old) o[3] += n; } else sinks.set(id, [e, k, n, old ? n : 0]); }
        else store(s, e, k, n, old ? n : 0);
      }
    }
    if (!dry && n > 0) for (const p of path) cap.set(p, capLeft(p) - n);
    return Math.max(0, n);
  };
  const emit = (e: Ent, k: ItemId, n: number, dry: boolean, depth = 0, old = false) =>
    e.def.kind === 'store' && e.cfg[0] && e.cfg[0] !== k ? 0 : spread(e.links, k, n, dry, depth, old);

  // Se repite recortando ciclos hasta que nadie recibe más de lo que de verdad procesa.
  for (let pass = 0; pass < 6; pass++) {
    if (pass) for (const [e, i, o, l] of snap) { e.inv = { ...i }; e.out = { ...o }; e.old = { ...l }; }
    cap = new Map(); want = new Map(); passing = new Map(); runs = new Map(); sinks.clear();
    // 1) Demanda, de destino a origen.
    for (let i = net.order.length - 1; i >= 0; i--) {
      const e = net.order[i];
      if (!limit.has(e)) continue;
      const j = jobOf(e.recipe!);
      let n = limit.get(e)!;
      for (const [k, q] of entries(j.out)) {
        const have = e.out[k] ?? 0;
        n = Math.min(n, Math.floor((outCap(e, q) - have + emit(e, k, n * q + have, true)) / q));
      }
      want.set(e, Math.max(0, n));
    }
    // 2) Producción y envío, de origen a destino.
    let shrunk = false;
    for (const e of net.order) {
      if (e.def.kind === 'store') {
        for (const [k, have] of entries(e.out)) {
          // Lo ya contribuido viaja marcado para que el Nexo no lo pague otra vez.
          const was = Math.min(have, e.old[k] ?? 0), b = was ? emit(e, k, was, false, 0, true) : 0;
          const a = b + emit(e, k, have - was, false);
          take(e.old, k, b); add(e.out, k, -a);
          if (total(e.out) > capOf(e) && a < (passing.get(e.id + k) ?? 0)) { through.set(e.id + k, a); shrunk = true; }
        }
        passing.clear();
        continue;
      }
      if (!limit.has(e)) continue;
      const j = jobOf(e.recipe!);
      let n = Math.min(want.get(e)!, inRuns(e, j));
      for (const [k, q] of entries(j.out)) {
        const have = e.out[k] ?? 0, sent = emit(e, k, have + n * q, false);
        n = Math.max(0, Math.min(n, Math.floor((outCap(e, q) + sent - have) / q)));
        e.out[k] = have - sent; // puede ser negativo un instante: los ciclos de abajo lo compensan
      }
      runs.set(e, n); want.set(e, 0);
      if (n < limit.get(e)!) { shrunk = true; limit.set(e, n); }
    }
    if (!shrunk) break;
  }
  // 3) Se confirma el último pase.
  for (const [e, n] of runs) {
    complete(s, e, jobOf(e.recipe!), n);
    for (const [k, v] of entries(e.out)) if (v <= 0) delete e.out[k];
    const c = carry.get(e)!;
    e.frac.off = c - Math.floor(c);
  }
  for (const [e, k, n, o] of sinks.values()) store(s, e, k, n, o);
}

export interface OfflineReport { seconds: number; credits: number; contributed: [ItemId, number][] }

export function simulateOffline(s: State, seconds: number): OfflineReport {
  seconds = Math.min(MAX_OFFLINE_S, Math.floor(seconds));
  const cr0 = s.credits, h0 = { ...s.history };
  if (seconds > 0) {
    if (s.topoDirty) rebuildTopology(s);
    const net: Net = { jam: findJams(s), order: flowOrder(s) };
    const dt = Math.max(MIN_STEP, seconds / MAX_STEPS);
    for (let t = seconds; t > 0; t -= dt) {
      interval(s, net, Math.min(dt, t));
    }
    s.tick += seconds * TPS;
    s.ledger.histEnd = Math.floor(s.tick / (60 * TPS)); // el gráfico es de juego activo; el total sí incluye lo ganado aquí
  }
  const contributed = (Object.keys(s.history) as ItemId[]).map(k => [k, s.history[k]! - (h0[k] ?? 0)] as [ItemId, number]).filter(x => x[1] > 0);
  return { seconds, credits: s.credits - cr0, contributed };
}
