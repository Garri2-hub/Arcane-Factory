import { BUILDINGS } from './buildings';
import { ITEMS } from './items';
import { drawBuilding, drawPort, FRAMES, HAS_SPRITE } from './art-buildings';
import { drawHudIcon, GLYPHS, type HudIcon } from './art-icons';
import { drawItem } from './art-items';
import { PAL, Px } from './art-px';
import { BELT_FRAMES, drawBelt, drawRouterBase, drawRouterTop, drawTunnel } from './art-transport';

export interface Atlas { canvas: HTMLCanvasElement; frames: Record<string, [number, number, number, number]>; icons: Record<string, string> }

function fx(put: (n: string, p: Px) => void) {
  [3, 5, 7].forEach((r, i) => { const p = new Px(16, 16); p.c.globalAlpha = 0.55 - i * 0.15; p.disc(8, 8, r, (x, y) => (x + y < -r * 0.4 ? '#f1efe6' : '#cfcfca')); put('smoke' + i, p); });
  [1, 2, 3].forEach((r, i) => { const p = new Px(9, 9); p.r(4 - r, 4, r * 2 + 1, 1, PAL.arcane[4]).r(4, 4 - r, 1, r * 2 + 1, PAL.arcane[4]).p(4, 4, '#ffffff'); put('spark' + i, p); const w = new Px(9, 9); w.r(4 - r, 4, r * 2 + 1, 1, '#d8f4f5'); put('glint' + i, w); });
  const badge = (n: string, col: string, f: (p: Px) => void) => { const p = new Px(18, 18); p.disc(8.5, 8.5, 7.4, col); f(p); put(n, p.outline()); };
  badge('st_blocked', PAL.red[2], p => p.r(4, 7, 9, 3, '#fff3dc'));
  badge('st_waiting', PAL.gold[2], p => { for (let i = 0; i < 4; i++) p.r(5 + i, 4 + i, 7 - i * 2, 1, '#2a2112').r(8 - i, 9 + i, 1 + i * 2, 1, '#2a2112'); });
  badge('st_norecipe', PAL.slate[2], p => p.r(6, 4, 5, 2, '#fff').r(10, 5, 2, 3, '#fff').r(8, 8, 3, 2, '#fff').r(8, 12, 2, 2, '#fff'));
  badge('st_stopped', PAL.dark[2], p => p.r(6, 5, 2, 7, '#fff').r(10, 5, 2, 7, '#fff'));
  const plq = new Px(20, 20); plq.r(1, 1, 18, 18, '#1f2b25').r(1, 1, 18, 1, PAL.gold[3]).r(1, 18, 18, 1, PAL.gold[1]).r(1, 1, 1, 18, PAL.gold[2]).r(18, 1, 1, 18, PAL.gold[1]); put('plaque', plq);
  for (const n of [1, 2, 3]) { const s = new Px(n * 32 + 8, n * 32 + 8); s.c.globalAlpha = 0.3; s.r(3, 6, n * 32 + 3, n * 32, '#0e1f14'); put('shadow' + n, s); }
  const o = new Px(104, 104); o.c.globalAlpha = 0.3; o.disc(52, 54, 48, '#0e1f14'); put('shadowN', o);
}

/** Dibuja todos los sprites en un único atlas (una sola textura = muy pocas llamadas de dibujo). */
export async function buildAtlas(progress: (f: number) => void): Promise<Atlas> {
  const list: [string, Px][] = [], icons: Record<string, string> = {}, put = (n: string, p: Px) => list.push([n, p]);
  for (const i of ITEMS) { const p = drawItem(i.id); put('i_' + i.id, p); put('I_' + i.id, p.scaled(1.6)); icons[i.id] = p.scaled(2).cv.toDataURL(); }
  for (const i of ['construir', 'nexo', 'estadisticas'] as HudIcon[]) icons['hud_' + i] = drawHudIcon(i).scaled(2).cv.toDataURL();
  for (const g in GLYPHS) icons['g_' + g] = GLYPHS[g]().scaled(2).cv.toDataURL();
  const base = drawRouterBase(); put('rbase', base);
  for (let t = 0; t < 3; t++) for (let sh = 0 as 0 | 1 | 2; sh < 3; sh++) for (let f = 0; f < BELT_FRAMES; f++) {
    const p = drawBelt(t, sh, f);
    for (let r = 0; r < 4; r++) put(`belt${t}_${sh}_${r}_${f}`, p.rot(r));
    if (!sh && !f) icons['cinta' + (t + 1)] = p.scaled(2).cv.toDataURL();
  }
  for (const [id, k] of [['divisor', 'split'], ['filtro', 'filter'], ['distribuidor', 'dist']] as const) {
    const p = drawRouterTop(k);
    for (let r = 0; r < 4; r++) put(`${id}_${r}`, p.rot(r));
    const ic = new Px(32, 32); ic.c.drawImage(base.cv, 0, 0); ic.c.drawImage(p.cv, 0, 0); icons[id] = ic.scaled(2).cv.toDataURL();
  }
  for (const t of [0, 1]) for (const ex of [0, 1]) {
    const p = drawTunnel(t, !!ex);
    for (let r = 0; r < 4; r++) put(`tunel${t + 1}_${ex}_${r}`, p.rot(r));
    if (!ex) { const ic = new Px(32, 32); ic.c.drawImage(drawBelt(t + 1, 0, 0).cv, 0, 0); ic.c.drawImage(p.cv, 0, 0); icons['tunel' + (t + 1)] = ic.scaled(2).cv.toDataURL(); }
  }
  for (const o of [0, 1]) { const p = drawPort(!!o); for (let r = 0; r < 4; r++) put(`port${o}_${r}`, p.rot(r)); }
  fx(put);
  const bs = BUILDINGS.filter(b => HAS_SPRITE(b.id));
  for (let n = 0; n < bs.length; n++) {
    const b = bs[n];
    for (let t = 0; t < (b.recipes || b.kind === 'store' ? 3 : 1); t++) {
      put(`${b.id}_${t}_off`, drawBuilding(b.id, b.size, t, 0, false));
      if (b.kind !== 'store') for (let f = 0; f < FRAMES; f++) put(`${b.id}_${t}_${f}`, drawBuilding(b.id, b.size, t, f, true));
    }
    icons[b.id] = drawBuilding(b.id, b.size, 0, 1, true).cv.toDataURL();
    progress((n + 1) / bs.length);
    await new Promise(r => setTimeout(r));
  }
  // Empaquetado por estantes, de más alto a más bajo.
  list.sort((a, b) => b[1].h - a[1].h);
  const W = 2048, frames: Atlas['frames'] = {};
  let x = 0, y = 0, row = 0;
  for (const [n, p] of list) { if (x + p.w + 2 > W) { x = 0; y += row + 2; row = 0; } frames[n] = [x, y, p.w, p.h]; x += p.w + 2; row = Math.max(row, p.h); }
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = y + row + 2;
  const g = canvas.getContext('2d')!;
  for (const [n, p] of list) g.drawImage(p.cv, frames[n][0], frames[n][1]);
  return { canvas, frames, icons };
}
