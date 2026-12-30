import { BUILDING, type BuildingDef } from './buildings';
import { newGame, step } from './game';
import { TPS, type Ent, type State } from './types';
import { Camera, TILE } from './camera';
import { checkPlace, checkTunnel, demolish, entAt, place, placeTunnel, planPath, type PathCell } from './construction';
import { canPay } from './economy';
import { simulateOffline, type OfflineReport } from './offline';
import { techLevel } from './progression';
import { serialize, deserialize, type SaveData } from './save';
import { putSave, getSave } from './storage';
import { sfx } from './sound';

export type Tool = { kind: 'none' } | { kind: 'demolish' } | { kind: 'build'; def: BuildingDef; recipe?: string | null };
export interface Cell { x: number; y: number }
const AUTOSAVE_MS = 20000, GAP_S = 8;

/** Une simulación, cámara y herramientas. La escena la dibuja y la interfaz la maneja. */
export class App {
  s: State = newGame(20261230);
  cam = new Camera();
  /** false mientras se muestra el menú principal. */
  playing = false; paused = false;
  slot = ''; slotName = '';
  tool: Tool = { kind: 'none' }; rot = 0; vertFirst = false; showIcons = true;
  hover: Cell | null = null; drag: Cell | null = null; sel: Ent | null = null;
  alpha = 0; time = 0; private acc = 0; private last = 0; private lastSave = 0;
  saveError = '';
  onToast: (t: string, kind?: 'ok' | 'bad' | 'arcane') => void = () => {};
  onOffline: (r: OfflineReport) => void = () => {};

  /** Avanza la simulación con reloj real: independiente de los FPS y de la cámara. */
  frame() {
    const now = Date.now(), dt = this.last ? (now - this.last) / 1000 : 0;
    this.last = now;
    this.time += Math.min(dt, 0.1);
    this.cam.update(Math.min(dt, 0.1));
    if (!this.playing) return;
    if (dt > GAP_S && !this.paused) { this.catchUp(dt); return; } // la pestaña estuvo dormida
    if (!this.paused) {
      this.acc += Math.min(dt, GAP_S) * TPS;
      const t0 = performance.now();
      while (this.acc >= 1) { step(this.s); this.acc--; if (performance.now() - t0 > 60) break; }
      this.alpha = Math.min(1, this.acc);
    }
    if (this.sel && !this.s.ents.has(this.sel.id)) this.sel = null;
    if (now - this.lastSave > AUTOSAVE_MS) void this.save();
  }
  private catchUp(sec: number) {
    const r = simulateOffline(this.s, sec);
    if (sec > 60) this.onOffline(r);
    void this.save();
  }

  // ── Partidas ──
  start(s: State, id: string, name: string) {
    this.s = s; this.slot = id; this.slotName = name; this.sel = null; this.tool = { kind: 'none' };
    this.playing = true; this.paused = false; this.acc = 0; this.last = Date.now(); this.lastSave = Date.now();
    this.cam.x = this.cam.y = TILE / 2; this.cam.z = 1; this.cam.zoomTo(this.cam.w < 700 ? 1 : 1.5, this.cam.w / 2, this.cam.h / 2);
  }
  create(seed: number, name: string) { this.start(newGame(seed), 'p' + Date.now().toString(36), name || 'Fábrica ' + seed); void this.save(); }
  resume(d: SaveData, id: string, name: string) {
    const s = deserialize(d);
    this.start(s, id, name);
    const sec = (Date.now() - d.savedAt) / 1000;
    if (sec > 2) this.catchUp(sec);
  }
  async load(id: string) { const r = await getSave(id); if (r) this.resume(r.data, r.id, r.name); }
  async save(): Promise<boolean> {
    if (!this.playing) return false;
    this.lastSave = Date.now();
    const data = serialize(this.s);
    try { await putSave({ id: this.slot, name: this.slotName, savedAt: data.savedAt, level: techLevel(this.s), seed: this.s.seed, data }); this.saveError = ''; return true; }
    catch (e) { this.saveError = String(e); this.onToast('No se pudo guardar la partida', 'bad'); return false; }
  }

  // ── Herramientas ──
  pick(def: BuildingDef, recipe?: string | null) { this.tool = { kind: 'build', def, recipe }; this.sel = null; this.drag = null; }
  cancel() { if (this.drag) this.drag = null; else if (this.tool.kind !== 'none') this.tool = { kind: 'none' }; else this.sel = null; }
  isLine(def: BuildingDef) { return def.kind === 'belt'; }
  /** Esquina superior izquierda para centrar el edificio en el cursor. */
  origin(def: BuildingDef, c: Cell): Cell { const o = (def.size - 1) >> 1; return { x: c.x - o, y: c.y - o }; }
  path(): PathCell[] {
    if (this.tool.kind !== 'build' || !this.hover) return [];
    const a = this.drag ?? this.hover;
    return planPath(this.s, a.x, a.y, this.hover.x, this.hover.y, this.rot, this.vertFirst);
  }
  /** Extremo del túnel limitado a línea recta y alcance. */
  tunnelEnd(def: BuildingDef): Cell | null {
    if (!this.drag || !this.hover) return null;
    const dx = this.hover.x - this.drag.x, dy = this.hover.y - this.drag.y, h = Math.abs(dx) >= Math.abs(dy);
    const n = Math.min(def.range!, Math.abs(h ? dx : dy)), sg = Math.sign(h ? dx : dy);
    return { x: this.drag.x + (h ? n * sg : 0), y: this.drag.y + (h ? 0 : n * sg) };
  }
  /** Pulsar con herramienta de construcción o derribo. */
  press(c: Cell) {
    this.hover = c;
    const t = this.tool;
    if (t.kind === 'demolish' || (t.kind === 'build' && (this.isLine(t.def) || t.def.kind === 'tunnel'))) this.drag = c;
    else if (t.kind === 'build') this.tryPlace(t.def, c, t.recipe);
  }
  release() {
    const t = this.tool, d = this.drag, h = this.hover;
    if (!d || !h) return;
    if (t.kind === 'demolish') {
      const set = new Set<Ent>();
      for (let y = Math.min(d.y, h.y); y <= Math.max(d.y, h.y); y++) for (let x = Math.min(d.x, h.x); x <= Math.max(d.x, h.x); x++) { const e = entAt(this.s, x, y); if (e) set.add(e); }
      let n = 0, nexo = false;
      for (const e of set) if (this.s.ents.has(e.id)) { if (e.def.kind === 'nexus' && set.size > 1) continue; if (demolish(this.s, e)) n++; else nexo = true; }
      if (n) sfx('demolish');
      if (nexo) this.onToast('Debe quedar al menos un Nexo', 'bad');
    } else if (t.kind === 'build' && t.def.kind === 'tunnel') {
      const e = this.tunnelEnd(t.def)!, k = checkTunnel(this.s, t.def, d.x, d.y, e.x, e.y);
      if (k.ok) { placeTunnel(this.s, t.def.id, d.x, d.y, e.x, e.y); sfx('place'); } else this.fail(k.why);
    } else if (t.kind === 'build') {
      let n = 0, why = '';
      for (const c of this.path()) { const k = checkPlace(this.s, t.def, c.x, c.y, c.rot); if (k.ok) { place(this.s, t.def.id, c.x, c.y, c.rot); n++; this.rot = c.rot; } else if (k.why !== 'Ya está construido') why = k.why; }
      if (n) sfx('place'); if (why) this.fail(why);
    }
    this.drag = null;
  }
  private tryPlace(def: BuildingDef, c: Cell, recipe?: string | null) {
    const o = this.origin(def, c), k = checkPlace(this.s, def, o.x, o.y, this.rot);
    if (!k.ok) { this.fail(k.why); return; }
    place(this.s, def.id, o.x, o.y, this.rot, recipe); sfx('place');
    if (!canPay(this.s, def.cost)) this.tool = { kind: 'none' };
  }
  private fail(why: string) { sfx('bad'); this.onToast(why, 'bad'); }
  pipette() {
    const e = this.hover && entAt(this.s, this.hover.x, this.hover.y);
    if (e && this.s.unl.buildings.has(e.def.id)) { this.rot = e.rot; this.pick(BUILDING[e.def.id], e.recipe); }
  }
}
