import Phaser from 'phaser';
import type { App } from './app';
import { DX, DY } from './grid';
import { hash2 } from './rng';
import type { Ent } from './types';
import { EXTRACTION } from './recipes';
import { BASE_RADIUS, jobOf, radiusOf, tierOf } from './machines';
import { checkLine, checkPlace, checkTunnel, clashes, entAt } from './construction';
import { flowDir, flowLinked, flowsOf, portsOf, ROUTER_DIRS, type Flow } from './transport';
import { CHUNK, Feat, Terrain } from './world';
import { FRAMES, OVER, SMOKE } from './art-buildings';
import { bakeChunk } from './art-terrain';
import { BELT_FRAMES } from './art-transport';
import type { Atlas } from './atlas';
import { TILE } from './camera';

const PX = CHUNK * TILE;
/** Tintes de la previsualización. Phaser lee el tinte de los bobs como BGR. */
const TINT_OK = 0x9cff9c, TINT_BAD = 0x7070ff;
type Frame = Phaser.Textures.Frame;

/** Reutiliza bobs entre fotogramas: miles de sprites en una sola llamada de dibujo. */
class Pool {
  private n = 0; private list: { x: number; y: number; frame: Frame; visible: boolean; tint: number; setVisible(v: boolean): unknown }[] = [];
  constructor(readonly b: Phaser.GameObjects.Blitter) {}
  begin() { this.n = 0; }
  put(x: number, y: number, f: Frame, tint = 0xffffff) {
    const o = this.list[this.n];
    if (o) { o.x = x; o.y = y; o.frame = f; o.tint = tint; if (!o.visible) o.setVisible(true); } else { const b = this.b.create(x, y, f); b.tint = tint; this.list.push(b as never); }
    this.n++;
  }
  end() { for (let i = this.n; i < this.list.length && this.list[i].visible; i++) this.list[i].setVisible(false); }
  get count() { return this.n; }
}
interface View { key: string; img: Phaser.GameObjects.Image; sig: number; glints: number[]; seen: number }

export class GameScene extends Phaser.Scene {
  private f: Record<string, Frame> = {};
  private ground!: Phaser.GameObjects.Container;
  private shadows!: Pool; private belts!: Pool; private items!: Pool; private hoods!: Pool; private builds!: Pool; private icons!: Pool; private ghost!: Pool;
  private under!: Phaser.GameObjects.Graphics; private over!: Phaser.GameObjects.Graphics;
  private views = new Map<string, View>();
  private index = new Map<string, Ent[]>(); private topo = -1; private worldRef: unknown = null; private tick = 0;
  stats = { items: 0, chunks: 0 };

  constructor(private app: App, private atlas: Atlas) { super('game'); }

  create() {
    const t = this.textures.addCanvas('atlas', this.atlas.canvas)!;
    for (const n in this.atlas.frames) { const [x, y, w, h] = this.atlas.frames[n]; this.f[n] = t.add(n, 0, x, y, w, h)!; }
    const pool = (d: number, a = 1) => { const b = this.add.blitter(0, 0, 'atlas'); b.setDepth(d).setAlpha(a); return new Pool(b); };
    this.ground = this.add.container(0, 0).setDepth(0);
    this.under = this.add.graphics().setDepth(1);
    this.shadows = pool(2); this.belts = pool(3); this.items = pool(4); this.hoods = pool(5); this.builds = pool(6); this.icons = pool(7); this.ghost = pool(8, 0.7);
    this.over = this.add.graphics().setDepth(9);
    this.cameras.main.setBackgroundColor('#5b9848');
  }

  update() {
    const a = this.app, c = a.cam, m = this.cameras.main;
    a.frame();
    this.tick++;
    const z = c.z * c.dpr;
    m.setZoom(z);
    m.centerOn(Math.round(c.x * z) / z, Math.round(c.y * z) / z);
    if (this.worldRef !== a.s.world) { this.worldRef = a.s.world; for (const v of this.views.values()) this.drop(v); this.topo = -1; }
    const hw = c.w / 2 / c.z, hh = c.h / 2 / c.z, x0 = c.x - hw, y0 = c.y - hh, x1 = c.x + hw, y1 = c.y + hh;
    this.chunks(x0, y0, x1, y1);
    this.entities(x0, y0, x1, y1);
  }

  // ── Terreno ──
  private drop(v: View) { v.img.destroy(); this.textures.remove(v.key); this.views.delete(v.key); }
  private sig(cx: number, cy: number) { let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) n += this.app.s.world.mods.get(cx + i + ',' + (cy + j))?.size ?? 0; return n; }
  private chunks(x0: number, y0: number, x1: number, y1: number) {
    const w = this.app.s.world, t0 = performance.now(), cxm = (x0 + x1) / 2 / PX, cym = (y0 + y1) / 2 / PX, want: [number, number, number][] = [];
    for (let cy = Math.floor(y0 / PX); cy <= Math.floor(y1 / PX); cy++) for (let cx = Math.floor(x0 / PX); cx <= Math.floor(x1 / PX); cx++) want.push([cx, cy, Math.hypot(cx + 0.5 - cxm, cy + 0.5 - cym)]);
    want.sort((a, b) => a[2] - b[2]);
    for (const [cx, cy] of want) {
      const key = `c${cx},${cy}`, v = this.views.get(key), sig = this.sig(cx, cy);
      if (v) { v.seen = this.tick; if (v.sig === sig) continue; }
      if (performance.now() - t0 > 14) continue;
      if (v) this.drop(v);
      const tex = this.textures.createCanvas(key, PX, PX)!;
      bakeChunk(w, cx, cy, tex.context); tex.refresh();
      const img = this.add.image(cx * PX, cy * PX, key).setOrigin(0); this.ground.add(img);
      const glints: number[] = [], ch = w.chunk(cx, cy);
      for (let i = 0; i < 256; i++) if (ch.feat[i] === Feat.Arcane || (ch.terrain[i] <= Terrain.Water && hash2(4, i, cx * 31 + cy) > 0.86)) glints.push(i);
      this.views.set(key, { key, img, sig, glints, seen: this.tick });
    }
    // Descarga lo que lleva un rato fuera de pantalla.
    if (this.tick % 60 === 0) for (const v of this.views.values()) if (this.tick - v.seen > (this.views.size > 90 ? 1 : 600)) this.drop(v);
    this.stats.chunks = this.views.size;
  }

  // ── Entidades ──
  private reindex() {
    this.topo = this.app.s.topo; this.index.clear();
    for (const e of this.app.s.ents.values()) { const k = (e.x >> 4) + ',' + (e.y >> 4), l = this.index.get(k); if (l) l.push(e); else this.index.set(k, [e]); }
  }
  private entities(x0: number, y0: number, x1: number, y1: number) {
    const { s, time, alpha, cam } = this.app, F = this.f;
    if (this.topo !== s.topo || s.topoDirty) this.reindex();
    const P = [this.shadows, this.belts, this.items, this.hoods, this.builds, this.icons, this.ghost]; P.forEach(p => p.begin());
    const big: Ent[] = [], far = cam.z < 0.6, pre = far ? 'I_' : 'i_', off = far ? 11 : 7;
    const vx0 = x0 - 96, vy0 = y0 - 96, vx1 = x1 + 32, vy1 = y1 + 48;
    for (let cy = Math.floor(vy0 / PX); cy <= Math.floor(vy1 / PX); cy++) for (let cx = Math.floor(vx0 / PX); cx <= Math.floor(vx1 / PX); cx++) {
      const l = this.index.get(cx + ',' + cy); if (!l) continue;
      for (const e of l) {
        const X = e.x * TILE, Y = e.y * TILE;
        if (X < vx0 || X > vx1 || Y < vy0 || Y > vy1 || !s.ents.has(e.id)) continue;
        if (e.def.size > 1) { big.push(e); continue; }
        this.conveyor(e, X, Y, time);
        if (e.def.kind === 'tunnel') this.tunnelItems(e, alpha, pre, off);
        else for (const it of e.items) { const [ix, iy] = this.itemPos(e, it, alpha); this.items.put(ix - off, iy - off, F[pre + it.k]); }
      }
    }
    // Brillos ambientales.
    if (cam.z >= 0.75) for (const v of this.views.values()) if (v.seen === this.tick) for (const i of v.glints) {
      const h = hash2(9, i, v.img.x + v.img.y), ph = (time * 0.5 + h * 7) % 3; if (ph > 0.5) continue;
      const arc = s.world.feat((v.img.x >> 5) + (i & 15), (v.img.y >> 5) + (i >> 4)) === Feat.Arcane;
      this.shadows.put(v.img.x + (i & 15) * 32 + 4 + h * 20, v.img.y + (i >> 4) * 32 + 4 + ((h * 97) % 1) * 20, F[(arc ? 'spark' : 'glint') + Math.min(2, Math.floor(3 - Math.abs(ph - 0.25) * 12))]);
    }
    big.sort((a, b) => a.y + a.def.size - b.y - b.def.size || a.x - b.x);
    for (const e of big) this.building(e, time);
    this.stats.items = this.items.count;
    this.ghosts();
    P.forEach(p => p.end());
  }
  private conveyor(e: Ent, X: number, Y: number, time: number) {
    const F = this.f, bf = Math.floor(((time * e.def.speed! * 20 * 32) / 240 / 2) % BELT_FRAMES);
    if (e.def.kind === 'belt') {
      const back = 1 << e.rot, side = e.feeders & ~back;
      const sh = !(e.feeders & back) && side && !(side & (side - 1)) ? (side === 1 << ((e.rot + 1) & 3) ? 1 : 2) : 0;
      this.belts.put(X, Y, F[`belt${e.def.id === 'cinta1' ? 0 : e.def.id === 'cinta2' ? 1 : 2}_${sh}_${e.rot}_${bf}`]);
    } else if (e.def.kind === 'router') {
      this.belts.put(X, Y, F.rbase); this.hoods.put(X, Y, F[`${e.def.id}_${e.rot}`]);
      if (e.def.router === 'filter' && e.cfg[0] && this.app.cam.z >= 0.75) this.icons.put(X + 9, Y + 9, F['i_' + e.cfg[0]]);
    } else {
      const t = e.def.id === 'tunel1' ? 1 : 2;
      this.belts.put(X, Y, F[`belt${t}_0_${e.rot}_${bf}`]); this.hoods.put(X, Y, F[`${e.def.id}_${e.isExit ? 1 : 0}_${e.rot}`]);
    }
  }
  /** Posición interpolada de un objeto: recta, curva de 90° o salida de divisor. */
  private itemPos(e: Ent, it: Ent['items'][number], alpha: number): [number, number] {
    const t = (it.p - it.m * (1 - alpha)) / 240, cx = e.x * TILE + 16, cy = e.y * TILE + 16, r = e.rot, f = it.f;
    if (e.def.kind === 'router') {
      const d = t < 0.5 || it.o === undefined ? r : (r + ROUTER_DIRS[it.o]) & 3;
      return [cx + DX[d] * (t - 0.5) * 32, cy + DY[d] * (t - 0.5) * 32];
    }
    if (f === r || t < 0) return f === r ? [cx + DX[r] * (t - 0.5) * 32, cy + DY[r] * (t - 0.5) * 32] : [cx + DX[f] * (t * 32 - 16), cy + DY[f] * (t * 32 - 16)];
    const a = (t * Math.PI) / 2, px = cx + (DX[r] - DX[f]) * 16, py = cy + (DY[r] - DY[f]) * 16;
    return [px - DX[r] * 16 * Math.cos(a) + DX[f] * 16 * Math.sin(a), py - DY[r] * 16 * Math.cos(a) + DY[f] * 16 * Math.sin(a)];
  }
  /** Los objetos bajo tierra no se ven: solo se dibujan junto a cada boca. */
  private tunnelItems(m: Ent, alpha: number, pre: string, off: number) {
    const e = m.isExit ? this.app.s.ents.get(m.pair) : m; if (!e) return;
    for (const it of e.items) {
      const p = it.p - it.m * (1 - alpha), q = m.isExit ? p - (e.len - 240) : p;
      if (m.isExit ? q < 80 : q > 160) continue;
      const t = q / 240 - 0.5;
      this.items.put(m.x * TILE + 16 + DX[e.rot] * t * 32 - off, m.y * TILE + 16 + DY[e.rot] * t * 32 - off, this.f[pre + it.k]);
    }
  }
  private building(e: Ent, time: number) {
    const F = this.f, d = e.def, X = e.x * TILE, Y = e.y * TILE, n = d.size * TILE, on = d.recipes ? e.state === 'working' : true, z = this.app.cam.z;
    this.shadows.put(X, Y, F[d.kind === 'nexus' ? 'shadowN' : 'shadow' + d.size]);
    const fr = Math.floor(time * (d.kind === 'nexus' ? 3 : 8) + e.id * 1.7) % FRAMES;
    this.builds.put(X, Y - OVER, F[`${d.id}_${d.kind === 'nexus' || d.kind === 'trader' ? 0 : tierOf(e)}_${on && d.kind !== 'store' ? fr : 'off'}`]);
    if (d.kind !== 'nexus') for (const p of portsOf(d, e.x, e.y, e.rot)) this.builds.put(p.x * TILE, p.y * TILE, F[`port${p.io === 'out' ? 1 : 0}_${p.d}`]);
    if (z < 0.5) return;
    if (on && d.recipes && SMOKE[d.id]) for (const [sx, sy] of SMOKE[d.id]) for (let i = 0; i < 3; i++) { const q = (time * 0.6 + i / 3 + (e.id % 7) * 0.13) % 1; this.icons.put(X + sx - 8 + Math.sin(q * 5 + e.id) * 3 + q * 7, Y + sy - 10 - q * 24, F['smoke' + Math.floor(q * 3)]); }
    if (!d.recipes) return;
    if (e.state !== 'working') this.icons.put(X + n - 19, Y - 7 + Math.round(Math.sin(time * 4 + e.id) * 1.5), F[`st_${e.state}`] ?? F.st_waiting);
    if (e.recipe && this.app.showIcons) { const k = Object.keys(jobOf(e.recipe).out)[0]; this.icons.put(X + n / 2 - 10, Y + n - 21, F.plaque); this.icons.put(X + n / 2 - 7, Y + n - 18, F['i_' + k]); }
  }

  // ── Herramientas ──
  private ghosts() {
    const a = this.app, g = this.under, o = this.over, F = this.f;
    g.clear(); o.clear();
    if (!a.playing) return;
    const lw = 2 / a.cam.z;
    // Verde: se puede construir. Rojo: no. Se tiñen el sprite y sus casillas.
    const fill = (x: number, y: number, ok: boolean, k = 0.28) => o.fillStyle(ok ? 0x5fe07a : 0xf0402e, k).fillRect(x * TILE, y * TILE, TILE, TILE);
    const edge = (x: number, y: number, ok: boolean, n = 1) => o.lineStyle(lw, ok ? 0xc6ffce : 0xff8a70, 0.95).strokeRect(x * TILE, y * TILE, n * TILE, n * TILE);
    const sq = (x: number, y: number, ok: boolean) => { fill(x, y, ok); edge(x, y, ok); };
    const tint = (ok: boolean) => (ok ? TINT_OK : TINT_BAD);
    const t = a.tool, h = a.hover;
    if (t.kind !== 'none' && a.cam.z >= 0.75) {
      const [wx, wy] = a.cam.toWorld(0, 0), nx = a.cam.w / a.cam.z / TILE + 1, ny = a.cam.h / a.cam.z / TILE + 1;
      g.lineStyle(1 / a.cam.z, 0x1c3a22, 0.22);
      for (let i = 0; i <= nx; i++) { const x = (Math.floor(wx / TILE) + i) * TILE; g.lineBetween(x, wy, x, wy + a.cam.h / a.cam.z); }
      for (let i = 0; i <= ny; i++) { const y = (Math.floor(wy / TILE) + i) * TILE; g.lineBetween(wx, y, wx + a.cam.w / a.cam.z, y); }
    }
    if (t.kind === 'demolish' && h) {
      const d = a.drag ?? h, x = Math.min(d.x, h.x), y = Math.min(d.y, h.y);
      o.fillStyle(0xe0533f, 0.25).fillRect(x * TILE, y * TILE, (Math.abs(d.x - h.x) + 1) * TILE, (Math.abs(d.y - h.y) + 1) * TILE).lineStyle(lw, 0xff8a70).strokeRect(x * TILE, y * TILE, (Math.abs(d.x - h.x) + 1) * TILE, (Math.abs(d.y - h.y) + 1) * TILE);
    }
    if (t.kind === 'build' && h) {
      const d = t.def;
      if (d.kind === 'belt') {
        const p = a.path(), tier = d.id === 'cinta1' ? 0 : d.id === 'cinta2' ? 1 : 2, k = checkLine(a.s, d, p);
        p.forEach((c, i) => { const pr = p[i - 1], sh = pr && pr.rot !== c.rot ? (pr.rot === ((c.rot + 1) & 3) ? 1 : 2) : 0; this.ghost.put(c.x * TILE, c.y * TILE, F[`belt${tier}_${sh}_${c.rot}_0`], tint(k.ok)); sq(c.x, c.y, k.cells[i] && (k.ok || k.cells.includes(false))); });
      } else if (d.kind === 'tunnel') {
        const e = a.tunnelEnd(d);
        if (a.drag && e) {
          const k = checkTunnel(a.s, d, a.drag.x, a.drag.y, e.x, e.y), r = k.ok ? k.rot! : e.x > a.drag.x ? 0 : e.x < a.drag.x ? 2 : e.y > a.drag.y ? 1 : 3;
          this.ghost.put(a.drag.x * TILE, a.drag.y * TILE, F[`${d.id}_0_${r}`], tint(k.ok)); this.ghost.put(e.x * TILE, e.y * TILE, F[`${d.id}_1_${r}`], tint(k.ok));
          sq(a.drag.x, a.drag.y, k.ok); sq(e.x, e.y, k.ok); o.lineStyle(lw * 2, k.ok ? 0xf2ca58 : 0xff8a70, 0.8).lineBetween(a.drag.x * TILE + 16, a.drag.y * TILE + 16, e.x * TILE + 16, e.y * TILE + 16);
        } else { const ok = checkPlace(a.s, d, h.x, h.y, a.rot).ok; this.ghost.put(h.x * TILE, h.y * TILE, F[`${d.id}_0_${a.rot}`], tint(ok)); sq(h.x, h.y, ok); }
      } else {
        const p = a.origin(d, h), k = checkPlace(a.s, d, p.x, p.y, a.rot), col = tint(k.ok);
        if (d.kind === 'router') { this.ghost.put(p.x * TILE, p.y * TILE, F.rbase, col); this.ghost.put(p.x * TILE, p.y * TILE, F[`${d.id}_${a.rot}`], col); }
        else {
          this.ghost.put(p.x * TILE, p.y * TILE - OVER, F[`${d.id}_0_off`], col);
          if (d.kind !== 'nexus') for (const q of portsOf(d, p.x, p.y, a.rot)) this.ghost.put(q.x * TILE, q.y * TILE, F[`port${q.io === 'out' ? 1 : 0}_${q.d}`], col);
        }
        // Si el fallo es de sitio, se marcan en rojo intenso solo las casillas que chocan.
        clashes(a.s, d, p.x, p.y).forEach((hit, n) => fill(p.x + (n % d.size), p.y + Math.floor(n / d.size), k.ok, hit ? 0.42 : 0.2));
        edge(p.x, p.y, k.ok, d.size);
        if (d.kind === 'extractor') this.radius(p.x, p.y, d.size, BASE_RADIUS, d.recipes!.filter(r => a.s.unl.recipes.has(r)));
      }
      this.arrows(a.flows());
    }
    if (a.sel) {
      const e = a.sel, x = e.x * TILE, y = e.y * TILE, n = e.def.size * TILE, q = 9;
      if (e.def.kind === 'extractor' && e.recipe) this.radius(e.x, e.y, e.def.size, radiusOf(e), [e.recipe]);
      o.lineStyle(lw * 1.5, 0xfff0a8, 1);
      for (const [cx, cy, sx, sy] of [[x - 2, y - 2, 1, 1], [x + n + 2, y - 2, -1, 1], [x - 2, y + n + 2, 1, -1], [x + n + 2, y + n + 2, -1, -1]]) { o.lineBetween(cx, cy, cx + q * sx, cy); o.lineBetween(cx, cy, cx, cy + q * sy); }
      this.arrows(flowsOf(e.def, e.x, e.y, e.rot, e));
      if (e.def.kind === 'tunnel') { const p = a.s.ents.get(e.pair); if (p) this.arrows(flowsOf(p.def, p.x, p.y, p.rot, p)); if (p) o.lineBetween(x + 16, y + 16, p.x * TILE + 16, p.y * TILE + 16); }
    } else if (t.kind === 'none' && h) {
      const e = entAt(a.s, h.x, h.y);
      if (e) o.lineStyle(lw, 0xffffff, 0.65).strokeRect(e.x * TILE, e.y * TILE, e.def.size * TILE, e.def.size * TILE);
      else { const f = a.s.world.feat(h.x, h.y); if (f && f !== Feat.Flower && f !== Feat.Bush) o.lineStyle(lw, 0xffffff, 0.5).strokeRect(h.x * TILE, h.y * TILE, TILE, TILE); }
    }
  }
  /** Verde: entra. Amarillo: sale. Apuntan hacia donde avanza el material; con cerco blanco si ya encajan con algo. */
  private arrows(fs: Flow[]) {
    const o = this.over, z = this.app.cam.z, k = Math.min(1.5, Math.max(1, 0.9 / z)), beat = Math.sin(this.app.time * 5) * 1.5;
    for (const f of fs) {
      const d = flowDir(f), X = (f.x + DX[f.d]) * TILE + 16 + DX[d] * beat, Y = (f.y + DY[f.d]) * TILE + 16 + DY[d] * beat;
      const tri = (r: number, c: number) => o.fillStyle(c, 1).fillTriangle(X + DX[d] * (8 * k + r * 1.6), Y + DY[d] * (8 * k + r * 1.6), X - DX[d] * (5 * k + r) + DY[d] * (7 * k + r * 1.4), Y - DY[d] * (5 * k + r) + DX[d] * (7 * k + r * 1.4), X - DX[d] * (5 * k + r) - DY[d] * (7 * k + r * 1.4), Y - DY[d] * (5 * k + r) - DX[d] * (7 * k + r * 1.4));
      tri(2.2, flowLinked(this.app.s, f) ? 0xffffff : 0x14201a); tri(0, f.io === 'out' ? 0xffd23c : 0x3fdc62);
    }
  }
  private radius(x: number, y: number, n: number, r: number, recipes: string[]) {
    const o = this.over, w = this.app.s.world, src = recipes.map(k => EXTRACTION[k].source);
    o.lineStyle(2 / this.app.cam.z, 0xf2ca58, 0.8).strokeRect((x - r) * TILE, (y - r) * TILE, (n + 2 * r) * TILE, (n + 2 * r) * TILE);
    o.fillStyle(0xfff0a8, 0.28);
    for (let j = y - r; j < y + n + r; j++) for (let i = x - r; i < x + n + r; i++) if (src.some(k => w.isSource(i, j, k))) o.fillRect(i * TILE + 2, j * TILE + 2, TILE - 4, TILE - 4);
  }
}
