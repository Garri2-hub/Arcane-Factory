import { describe, expect, it } from 'vitest';
import { step } from './game';
import { cellKey, DX, DY, opp } from './grid';
import { BUILDINGS } from './buildings';
import { createEnt, placeTunnel, register } from './construction';
import { canEnter, flowDir, flowLinked, flowsOf, rebuildTopology } from './transport';
import { BUILDING } from './buildings';
import type { Ent, State } from './types';
import { flat, put } from './helpers';

const key = (x: number, y: number, d: number) => `${x},${y},${d}`;
/** Bordes de una huella: casilla propia y lado hacia fuera. */
const edges = (e: Ent) => { const n = e.def.size, r: [number, number, number][] = []; for (let i = 0; i < n; i++) r.push([e.x + n - 1, e.y + i, 0], [e.x + i, e.y + n - 1, 1], [e.x, e.y + i, 2], [e.x + i, e.y, 3]); return r; };
function put0(s: State, id: string, rot: number): Ent { const e = createEnt(s, BUILDING[id], 40, 40, rot); register(s, e); return e; }

describe('flechas de entrada y salida', () => {
  for (const b of BUILDINGS.filter(b => b.kind !== 'tunnel')) it(`${b.id}: coinciden con las conexiones reales en las cuatro orientaciones`, () => {
    for (let rot = 0; rot < 4; rot++) {
      const s = flat(), e = put0(s, b.id, rot), fs = flowsOf(b, e.x, e.y, rot), ins = new Set(fs.filter(f => f.io === 'in').map(f => key(f.x, f.y, f.d))), outs = new Set(fs.filter(f => f.io === 'out').map(f => key(f.x, f.y, f.d)));
      for (const [x, y, d] of edges(e)) {
        // Entrada: una cinta que empuja desde fuera por ese lado.
        expect(canEnter(e, x, y, opp(d)), `${b.id} giro ${rot} entrada ${key(x, y, d)}`).toBe(ins.has(key(x, y, d)));
        // Salida: con una cinta que se aleja, la topología real crea el enlace.
        const c = createEnt(s, BUILDING.cinta1, x + DX[d], y + DY[d], d); register(s, c); rebuildTopology(s);
        expect(e.links.some(l => l?.t === c), `${b.id} giro ${rot} salida ${key(x, y, d)}`).toBe(outs.has(key(x, y, d)));
        for (const f of fs) if (key(f.x, f.y, f.d) === key(x, y, d)) expect(flowLinked(s, f)).toBe(f.io === 'out');
        s.ents.delete(c.id); s.grid.delete(cellKey(c.x, c.y));
      }
    }
  });
  it('túnel: entra por la primera boca y sale por la segunda, en los cuatro sentidos', () => {
    for (let r = 0; r < 4; r++) {
      const s = flat(), a = placeTunnel(s, 'tunel1', 40, 40, 40 + DX[r] * 4, 40 + DY[r] * 4)!, z = s.ents.get(a.pair)!;
      const [i] = flowsOf(a.def, a.x, a.y, a.rot, a), [o] = flowsOf(z.def, z.x, z.y, z.rot, z);
      expect([i.io, o.io, flowDir(i), flowDir(o)]).toEqual(['in', 'out', r, r]);
      put(s, 'cinta1', i.x + DX[i.d], i.y + DY[i.d], r); const c = put(s, 'cinta1', o.x + DX[o.d], o.y + DY[o.d], r); step(s);
      expect(flowLinked(s, i) && flowLinked(s, o)).toBe(true); expect(a.links[0]?.t).toBe(c);
    }
  });
  it('una salida cerrada del distribuidor no lleva flecha', () => {
    const d = BUILDING.distribuidor; expect(flowsOf(d, 0, 0, 0, { cfg: ['*', null, '*'] }).filter(f => f.io === 'out').map(f => f.d)).toEqual([0, 3]);
  });
});
