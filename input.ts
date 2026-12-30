import type { App, Cell } from './app';
import { ITEM } from './items';
import { entAt, explore, gather, rotate } from './construction';
import { Feat } from './world';
import { TILE } from './camera';
import { sfx } from './sound';
import type { UI } from './ui';

/** Ratón, táctil y teclado. Traduce gestos a acciones de App; no contiene reglas del juego. */
export function bindInput(app: App, ui: UI, cv: HTMLCanvasElement) {
  const pts = new Map<number, { x: number; y: number }>(), keys = new Set<string>();
  let mode: 'idle' | 'pan' | 'tool' | 'press' | 'pinch' = 'idle', sx = 0, sy = 0, px = 0, py = 0, pinch = 0, hold = 0;
  const cell = (x: number, y: number): Cell => { const [a, b] = app.cam.toWorld(x, y); return { x: Math.floor(a / TILE), y: Math.floor(b / TILE) }; };
  const pick = (c: Cell) => {
    const e = entAt(app.s, c.x, c.y);
    if (!e) {
      const k = gather(app.s, c.x, c.y);
      if (k) { sfx('gather'); ui.float(`+1 ${ITEM[k].name}`, px, py); return; }
    }
  };
  const tap = (c: Cell) => {
    const e = entAt(app.s, c.x, c.y);
    if (e) { app.sel = e; sfx('click'); ui.refresh(); return; }
    if (app.s.world.feat(c.x, c.y) === Feat.Ruin) {
      const r = explore(app.s, c.x, c.y)!; sfx('research');
      ui.toast(`Ruinas exploradas: ${r.cr} créditos${r.crystals ? ` y ${r.crystals} cristales arcanos` : ''}`, 'arcane'); return;
    }
    app.sel = null; pick(c);
  };
  const stopHold = () => { clearInterval(hold); hold = 0; };

  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (!app.playing) return;
    (document.activeElement as HTMLElement | null)?.blur();
    cv.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    [sx, sy, px, py] = [e.clientX, e.clientY, e.clientX, e.clientY];
    if (pts.size === 2) { stopHold(); app.drag = null; mode = 'pinch'; const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); return; }
    const c = cell(e.clientX, e.clientY);
    if (e.button === 1 || (e.button === 2 && app.tool.kind === 'none')) { mode = 'pan'; return; }
    if (e.button === 2) { app.cancel(); return; }
    if (app.tool.kind !== 'none') {
      // En táctil los edificios se colocan al soltar, para poder ajustar la posición.
      if (e.pointerType === 'touch' && app.tool.kind === 'build' && app.tool.def.kind !== 'belt' && app.tool.def.kind !== 'tunnel') app.hover = c; else app.press(c);
      mode = 'tool'; return;
    }
    mode = 'press'; app.hover = c;
    hold = window.setInterval(() => { if (mode === 'press') pick(cell(px, py)); }, 260);
  });
  cv.addEventListener('pointermove', e => {
    if (!app.playing) return;
    const o = pts.get(e.pointerId), dx = e.clientX - px, dy = e.clientY - py;
    if (o) { o.x = e.clientX; o.y = e.clientY; }
    if (mode === 'pinch' && pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      app.cam.zoomTo(app.cam.z * (d / (pinch || d)), mx, my); pinch = d; app.cam.pan(dx / 2, dy / 2); px = e.clientX; py = e.clientY; return;
    }
    px = e.clientX; py = e.clientY;
    if (mode === 'press' && Math.hypot(px - sx, py - sy) > 6) { mode = 'pan'; stopHold(); }
    if (mode === 'pan') app.cam.pan(dx, dy);
    app.hover = cell(px, py);
  });
  const up = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return;
    stopHold();
    const c = cell(e.clientX, e.clientY);
    if (mode === 'pinch') { if (!pts.size) mode = 'idle'; return; }
    if (mode === 'press') tap(c);
    if (mode === 'tool') { app.hover = c; if (e.pointerType === 'touch' && !app.drag && app.tool.kind === 'build') app.press(c); if (app.drag) app.release(); }
    mode = 'idle';
    if (e.pointerType === 'touch') app.hover = null;
    ui.refresh();
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); stopHold(); app.drag = null; mode = 'idle'; });
  cv.addEventListener('pointerleave', () => { if (mode === 'idle') app.hover = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); if (app.playing) app.cam.zoomStep(e.deltaY < 0 ? 1 : -1, e.clientX, e.clientY); }, { passive: false });

  addEventListener('keydown', e => {
    if (!app.playing || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase(); keys.add(k);
    if (e.repeat) return;
    const act: Record<string, () => void> = {
      escape: () => (ui.modal ? ui.open(null) : app.tool.kind === 'none' && !app.sel ? ui.open('menu') : app.cancel()),
      r: () => { if (app.tool.kind === 'none' && app.sel) rotate(app.s, app.sel); else app.rot = (app.rot + (e.shiftKey ? 3 : 1)) & 3; },
      f: () => { app.vertFirst = !app.vertFirst; }, q: () => app.pipette(), x: () => { app.tool = app.tool.kind === 'demolish' ? { kind: 'none' } : { kind: 'demolish' }; app.sel = null; },
      t: () => ui.toggle('tech'), i: () => ui.toggle('inv'), e: () => ui.toggle('eco'), p: () => ui.toggle('prod'), h: () => ui.toggle('help'), v: () => { app.showIcons = !app.showIcons; },
      ' ': () => { app.paused = !app.paused; }, '+': () => app.cam.zoomStep(1), '-': () => app.cam.zoomStep(-1),
      c: () => { app.cam.x = app.cam.y = TILE / 2; },
    };
    if (act[k]) { e.preventDefault(); act[k](); ui.refresh(); }
    else if (/^[1-9]$/.test(k)) ui.hotkey(+k - 1);
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  let lt = performance.now();
  const move = (t: number) => {
    const dt = Math.min(0.05, (t - lt) / 1000); lt = t;
    const v = 700 * dt, on = (...k: string[]) => k.some(x => keys.has(x));
    if (app.playing && !ui.modal) {
      const dx = Number(on('a', 'arrowleft')) - Number(on('d', 'arrowright')), dy = Number(on('w', 'arrowup')) - Number(on('s', 'arrowdown'));
      if (dx || dy) { app.cam.pan(dx * v, dy * v); if (px || py) app.hover = cell(px, py); }
    }
    requestAnimationFrame(move);
  };
  requestAnimationFrame(move);
}
