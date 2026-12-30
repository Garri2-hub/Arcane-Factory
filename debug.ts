import type { App } from './app';
import { step } from './game';
import { recomputeUnlocks } from './progression';
import { place, planPath, placeTunnel, upgrade } from './construction';
import { serialize } from './save';
import { made } from './stats';
import { TECHS } from './techs';
import { ITEMS, type ItemId } from './items';
import { Feat, type World } from './world';

/** Solo con #debug en la URL: utilidades para las pruebas automáticas y las capturas. */
export const sim = {
  step, serialize,
  showcase(app: App) {
    const s = app.s; app.slot = 'demo'; TECHS.forEach(t => s.techs.add(t.id)); recomputeUnlocks(s);
    s.credits = 1e6; for (const i of ITEMS) s.inventory[i.id] = 5000;
    const w = s.world as World; const clear = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (w.buildable(x, y) && w.feat(x, y)) w.setFeat(x, y, Feat.None); };
    clear(-8, -22, 28, 20);
    const line = (x0: number, y0: number, x1: number, y1: number, v = false, id = 'cinta1') => planPath(s, x0, y0, x1, y1, 0, v).forEach(c => place(s, id, c.x, c.y, c.rot));
    const st = (x: number, y: number, k: Partial<Record<ItemId, number>>, r = 0) => { const e = place(s, 'almacen', x, y, r); if (e) { e.out = { ...k }; for (const i in k) made(s, i as ItemId, k[i as ItemId]!); } return e; };
    const chain = (y: number, src: [number, Partial<Record<ItemId, number>>][], b: string, r: string, x: number, up = 0) => {
      const size = b === 'fundicion' || b === 'herreria' || b === 'aserradero' ? 2 : 3;
      src.forEach(([dy, k], i) => { st(x - 9 - i * 0, y + dy * 3 - (dy ? 1 : 0), k); line(x - 7, y + dy * 3 - (dy ? 1 : 0), x, y + Math.min(size - 1, i), false, up ? 'cinta2' : 'cinta1'); });
      const e = place(s, b, x, y, 0, r); if (e) for (let i = 0; i < up; i++) for (const u of ['velocidad', 'capacidad', 'eficiencia'] as const) if (i < 3) upgrade(s, e, u);
    };
    chain(-20, [[0, { mineral_hierro: 400 }], [1, { carbon: 400 }]], 'fundicion', 'hierro', 6);
    line(8, -20, 12, -20); place(s, 'herreria', 13, -20, 0, 'placa'); line(15, -20, 19, -20); place(s, 'forja_runica', 20, -20, 0, 'hierro_runico');
    chain(-13, [[0, { eje: 400 }], [1, { engranaje: 400 }], [2, { bobina: 400 }]], 'fabrica_componentes', 'componente_ens', 6, 1);
    line(9, -12, 14, -12, false, 'cinta2'); place(s, 'taller_mecanico', 15, -13, 0, 'nucleo_mecanico'); line(18, -12, 22, -12, false, 'cinta3'); place(s, 'laboratorio', 0, 8, 0, 'nucleo_arcano');
    for (const e of s.ents.values()) if (e.def.id === 'laboratorio') { for (let i = 0; i < 3; i++) for (const u of ['velocidad', 'capacidad'] as const) upgrade(s, e, u); e.inv = { cristal_refinado: 20, compuesto_alquimico: 18, mecanismo_encantado: 9, nucleo_mecanico: 9 }; }
    st(8, -5, { cristal_arcano: 200, madera: 100, vidrio: 100 }); line(10, -5, 13, -5, false, 'cinta2'); place(s, 'divisor', 14, -5, 0); line(15, -5, 19, -5); line(14, -4, 14, 1, true); line(14, 2, 2, 0, true); place(s, 'refinadora', 20, -6, 0, 'cristal_refinado');
    placeTunnel(s, 'tunel1', 10, 6, 15, 6); st(5, 6, { tablon: 300, escudo: 90 }); line(7, 6, 9, 6); line(16, 6, 20, 6); place(s, 'comercio', 21, 6, 0);
    place(s, 'destileria', 6, 9, 0, 'esencia'); place(s, 'taller_encantado', 11, 9, 0, 'mecanismo_encantado'); place(s, 'taller_estructural', 16, 9, 0, 'viga'); place(s, 'almacen2', 21, 10, 0);
    place(s, 'aserradero', 6, 14, 0); place(s, 'canteria', 10, 14, 0); place(s, 'carbonera', 14, 14, 0);
    for (const e of s.ents.values()) { if (e.def.id === 'destileria') e.inv = { cristal_arcano: 20, carbon_vegetal: 20, vidrio: 20 }; if (e.def.id === 'taller_encantado') e.inv = { componente_grabado: 20, bobina: 20, engranaje: 20, cristal_arcano: 20 }; if (e.def.id === 'carbonera') e.inv = { madera: 20 }; }
    for (let i = 0; i < 1200; i++) step(s);
    app.cam.zoomTo(1, app.cam.w / 2, app.cam.h / 2); app.cam.x = 9 * 32; app.cam.y = -3 * 32;
  },
};
