import { describe, expect, it } from 'vitest';
import { RECIPES } from './recipes';
import { BUILDINGS } from './buildings';
import { entries } from './types';
import { portsOf } from './transport';
import { DX, DY } from './grid';
import { flat, line, put, run } from './helpers';

describe('cada receta funciona físicamente: almacenes → cintas → puertos → cinta → Nexo', () => {
  for (const r of RECIPES) it(r.id, () => {
    const s = flat(), b = BUILDINGS.find(x => x.recipes?.includes(r.id))!, x = -20, y = -Math.floor(b.size / 2) + (b.size === 2 ? 1 : 0);
    const m = put(s, b.id, x, y, 0, r.id), ports = portsOf(b, x, y, 0), ins = ports.filter(p => p.io === 'in');
    const need = entries(r.in);
    ins.forEach((p, i) => {
      const mine = need.filter((_, n) => n % ins.length === i);
      if (!mine.length) return;
      // Con más ingredientes que puertos se comparte cinta entre los de igual proporción.
      const len = 4 + (p.d === 2 ? (b.size - 1 - p.y + y) * 3 : 0), cx = p.x + DX[p.d], cy = p.y + DY[p.d];
      const fx = p.x + DX[p.d] * len, fy = p.y + DY[p.d] * len;
      line(s, fx, fy, cx, cy);
      const st = put(s, 'almacen', p.d === 2 ? fx - 2 : fx, p.d === 2 ? fy : p.d === 3 ? fy - 2 : fy + 1, 0);
      st.rot = (p.d + 2) & 3; s.topoDirty = true;
      for (const [k, q] of mine) st.out[k] = 60 * q;
    });
    const o = ports.find(p => p.io === 'out')!;
    expect(o.y).toBe(0);
    line(s, o.x + 1, 0, -2, 0);
    run(s, 240);
    for (const [k] of entries(r.out)) expect(s.history[k] ?? 0, m.state).toBeGreaterThan(5);
  });
});

