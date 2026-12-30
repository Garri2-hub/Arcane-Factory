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
  const cell = (x: number, y: number): Cell => app.cellAt(x, y);
  // El puntero se sigue también sobre la interfaz: al elegir un edificio, la previsualización nace bajo el cursor.
  addEventListener('pointermove', e => { app.pointer = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }; }, true);
  addEventListener('pointerdown', e => { app.pointer = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' }; }, true);
  /** ¿Es un edificio que en táctil se ajusta primero y se confirma después? */
  const aimed = () => app.tool.kind === 'build' && app.tool.def.kind !== 'belt' && app.tool.def.kind !== 'tunnel';
  let grab: Cell | null = null, moved = false, jump = false, held: { drag: Cell; hover: Cell } | null = null;
  const pick = (c: Cell) => {
    const e = entAt(app.s, c.x, c.y);
    if (!e) {
      const k = gather(app.s, c.x, c.y);
      if (k) { sfx('gather'); ui.float(`+1 ${ITEM[k].name}`, px, py); return; }
    }
  };
  const tap = (c: Cell) => {
    const e = entAt(app.s, c.x, c.y);
    if (e) { app.sel = e; sfx('click'); if (e.def.kind === 'nexus') ui.showNexus('nexos'); ui.refresh(); return; }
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
    ui.closeFloating();
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    [sx, sy, px, py] = [e.clientX, e.clientY, e.clientX, e.clientY];
    if (pts.size === 2) { stopHold(); if (!app.pinned) app.drag = null; if (held) { app.drag = held.drag; app.hover = held.hover; app.pinned = true; held = null; } grab = null; jump = false; mode = 'pinch'; const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); return; }
    const c = cell(e.clientX, e.clientY);
    if (e.button === 1 || (e.button === 2 && app.tool.kind === 'none')) { mode = 'pan'; return; }
    if (e.button === 2) { app.stop(); ui.refresh(); return; }
    if (app.tool.kind !== 'none') {
      // En táctil no hay cursor: arrastrar el edificio lo mueve, arrastrar el mundo mueve la cámara,
      // un toque lo lleva allí y tocarlo a él, o «Colocar», lo confirma.
      moved = false; jump = false; held = null;
      if (e.pointerType === 'touch' && app.tool.kind === 'build') {
        if (aimed() && app.hover) {
          const o = app.origin(app.tool.def, app.hover), n = app.tool.def.size;
          if (c.x >= o.x - 1 && c.y >= o.y - 1 && c.x <= o.x + n && c.y <= o.y + n) grab = c; else { jump = true; mode = 'pan'; return; }
        } else if (!aimed()) {
          if (app.pinned && app.drag && app.hover && (app.path().some(q => q.x === c.x && q.y === c.y) || (c.x === app.drag.x && c.y === app.drag.y))) held = { drag: app.drag, hover: app.hover };
          app.press(c);
        }
      } else app.press(c, e.shiftKey);
      mode = 'tool'; ui.refresh(); return;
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
    if (mode === 'pan') { if (jump && !moved && Math.hypot(px - sx, py - sy) <= 6) return; moved = true; app.cam.pan(dx, dy); if (jump) return; }
    const c = cell(px, py);
    if (mode === 'tool' && grab && app.hover) { if (c.x !== grab.x || c.y !== grab.y) { app.hover = { x: app.hover.x + c.x - grab.x, y: app.hover.y + c.y - grab.y }; grab = c; moved = true; } return; }
    if (mode === 'tool' && held && Math.hypot(px - sx, py - sy) > 8) held = null;
    app.hover = c;
  });
  const up = (e: PointerEvent) => {
    if (!pts.delete(e.pointerId)) return;
    stopHold();
    const c = cell(e.clientX, e.clientY);
    if (mode === 'pinch') { if (!pts.size) mode = 'idle'; return; }
    if (mode === 'press') tap(c);
    if (mode === 'pan' && jump && !moved) app.hover = c;
    if (mode === 'tool' && grab && app.hover && app.tool.kind === 'build') {
      const o = app.origin(app.tool.def, app.hover), n = app.tool.def.size, on = c.x >= o.x && c.y >= o.y && c.x < o.x + n && c.y < o.y + n;
      if (!moved) { if (on) app.press(app.hover); else app.hover = c; }
    } else if (mode === 'tool' && app.drag) {
      if (held) { app.drag = held.drag; app.hover = held.hover; app.pinned = true; app.release(); }
      else { app.hover = c; if (e.pointerType === 'touch' && app.tool.kind === 'build') app.pinned = true; else app.release(e.shiftKey); }
    }
    grab = null; held = null; jump = false; mode = 'idle';
    if (e.pointerType === 'touch' && app.tool.kind === 'none') app.hover = null;
    ui.refresh();
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); stopHold(); if (!app.pinned) app.drag = null; grab = null; held = null; jump = false; mode = 'idle'; });
  cv.addEventListener('pointerleave', () => { if (mode === 'idle' && app.tool.kind === 'none') app.hover = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); if (app.playing) app.cam.zoomStep(e.deltaY < 0 ? 1 : -1, e.clientX, e.clientY); }, { passive: false });

  addEventListener('keydown', e => {
    if (!app.playing || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName) || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase(); keys.add(k);
    if (e.repeat) return;
    const act: Record<string, () => void> = {
      escape: () => { if (ui.modal) ui.open(null); else if (ui.building) ui.toggleBuild(false); else if (app.tool.kind !== 'none') app.stop(); else if (app.sel) app.sel = null; else ui.open('menu'); },
      r: () => { if (app.tool.kind === 'none' && app.sel) rotate(app.s, app.sel); else app.rot = (app.rot + (e.shiftKey ? 3 : 1)) & 3; },
      f: () => { app.vertFirst = !app.vertFirst; }, q: () => app.pipette(), x: () => ui.demolish(), b: () => ui.toggleBuild(),
      n: () => ui.showNexus(), t: () => ui.showNexus('tech'), i: () => ui.showStats('inv'), e: () => ui.showStats('eco'), p: () => ui.showStats('prod'), h: () => ui.toggle('help'), v: () => { app.showIcons = !app.showIcons; },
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
    if (app.playing && !ui.blocking) {
      const dx = Number(on('a', 'arrowleft')) - Number(on('d', 'arrowright')), dy = Number(on('w', 'arrowup')) - Number(on('s', 'arrowdown'));
      if (dx || dy) { app.cam.pan(dx * v, dy * v); if ((px || py) && !app.pointer.touch) app.hover = cell(app.pointer.x, app.pointer.y); }
    }
    requestAnimationFrame(move);
  };
  requestAnimationFrame(move);
}
