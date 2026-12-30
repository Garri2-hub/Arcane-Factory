import { fbm, hash2, noise } from './rng';
import type { Source } from './recipes';

export const CHUNK = 16;
export const Terrain = { Deep: 0, Water: 1, Sand: 2, Grass: 3, Meadow: 4, Forest: 5, Dirt: 6, Mountain: 7 } as const;
export const Feat = { None: 0, Tree: 1, Rock: 2, Iron: 3, Copper: 4, Coal: 5, Arcane: 6, Ruin: 7, Flower: 8, Bush: 9 } as const;

export interface Chunk { cx: number; cy: number; terrain: Uint8Array; feat: Uint8Array; used: number }
interface Patch { x: number; y: number; r: number; k: number }

const MAX_CACHED = 900;

/** Mundo procedural infinito: se genera por chunks bajo demanda y solo se guardan los cambios. */
export class World {
  private chunks = new Map<string, Chunk>();
  /** Casillas modificadas: chunk → (índice → elemento). */
  readonly mods = new Map<string, Map<number, number>>();
  /** Sube con cada modificación; sirve para invalidar cachés. */
  version = 0;
  private clock = 0;
  private forced: Patch[] = [];
  readonly nexusA = { x: -1, y: -1 };
  readonly nexusB: { x: number; y: number };

  constructor(readonly seed: number) {
    const ang = hash2(seed, 11, 7) * Math.PI * 2;
    const at = (cx: number, cy: number, a: number, d: number, r: number, k: number) =>
      this.forced.push({ x: Math.round(cx + Math.cos(a) * d), y: Math.round(cy + Math.sin(a) * d), r, k });
    // Alrededor del primer Nexo siempre hay de todo lo necesario para los niveles 1-3.
    const ring: [number, number, number][] = [[Feat.Tree, 13, 5.5], [Feat.Iron, 15, 4], [Feat.Rock, 13, 4.2], [Feat.Copper, 15, 3.8], [Feat.Coal, 14, 3.8], [100, 17, 4.5]];
    ring.forEach(([k, d, r], i) => at(0, 0, ang + (i * Math.PI) / 3, d, r, k));
    const b = hash2(seed, 3, 5) * Math.PI * 2;
    this.nexusB = { x: Math.round(Math.cos(b) * 54), y: Math.round(Math.sin(b) * 54) };
    const { x, y } = this.nexusB;
    at(x + 1, y + 1, b + 0.4, 15, 4.5, Feat.Arcane);
    at(x + 1, y + 1, b + 1.9, 14, 5, Feat.Tree);
    at(x + 1, y + 1, b + 3.2, 14, 4.5, Feat.Iron);
    at(x + 1, y + 1, b + 4.3, 14, 4.2, Feat.Coal);
    at(x + 1, y + 1, b + 5.3, 15, 4, Feat.Arcane);
  }

  private static key(cx: number, cy: number) { return cx + ',' + cy; }

  chunk(cx: number, cy: number): Chunk {
    const k = World.key(cx, cy);
    let c = this.chunks.get(k);
    if (!c) {
      c = this.generate(cx, cy);
      const m = this.mods.get(k);
      if (m) for (const [i, f] of m) c.feat[i] = f;
      this.chunks.set(k, c);
      if (this.chunks.size > MAX_CACHED) this.evict();
    }
    c.used = ++this.clock;
    return c;
  }
  get loaded() { return this.chunks.size; }
  private evict() {
    const old = [...this.chunks.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, MAX_CACHED >> 2);
    for (const [k] of old) this.chunks.delete(k);
  }

  terrain(x: number, y: number): number {
    return this.chunk(x >> 4, y >> 4).terrain[((y & 15) << 4) | (x & 15)];
  }
  feat(x: number, y: number): number {
    return this.chunk(x >> 4, y >> 4).feat[((y & 15) << 4) | (x & 15)];
  }
  setFeat(x: number, y: number, f: number) {
    const cx = x >> 4, cy = y >> 4, i = ((y & 15) << 4) | (x & 15), k = World.key(cx, cy);
    this.chunk(cx, cy).feat[i] = f;
    let m = this.mods.get(k);
    if (!m) this.mods.set(k, (m = new Map()));
    m.set(i, f);
    this.version++;
  }
  buildable(x: number, y: number): boolean {
    const t = this.terrain(x, y);
    return t !== Terrain.Deep && t !== Terrain.Water && t !== Terrain.Mountain;
  }
  /** ¿La casilla aporta a un extractor de este tipo? */
  isSource(x: number, y: number, s: Source): boolean {
    const f = this.feat(x, y);
    switch (s) {
      case 'tree': return f === Feat.Tree;
      case 'stone': return f === Feat.Rock || this.terrain(x, y) === Terrain.Mountain;
      case 'sand': return this.terrain(x, y) === Terrain.Sand;
      case 'iron': return f === Feat.Iron;
      case 'copper': return f === Feat.Copper;
      case 'coal': return f === Feat.Coal;
      case 'arcane': return f === Feat.Arcane;
    }
  }

  private patchesNear(x0: number, y0: number): Patch[] {
    const S = this.seed, out: Patch[] = [], G = 26;
    const gx = Math.floor(x0 / G), gy = Math.floor(y0 / G);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = gx + i, b = gy + j, h = hash2(S + 77, a, b);
      if (h > 0.62) continue;
      const x = Math.floor((a + 0.2 + hash2(S + 78, a, b) * 0.6) * G), y = Math.floor((b + 0.2 + hash2(S + 79, a, b) * 0.6) * G);
      const dist = Math.hypot(x, y);
      if (dist < 24) continue;
      const t = hash2(S + 80, a, b);
      const k = t < 0.28 ? Feat.Iron : t < 0.5 ? Feat.Copper : t < 0.7 ? Feat.Coal : t < 0.85 && dist > 48 ? Feat.Arcane : Feat.Rock;
      out.push({ x, y, r: 2.6 + hash2(S + 81, a, b) * 2.6 + Math.min(2, dist / 300), k });
    }
    return out;
  }

  private generate(cx: number, cy: number): Chunk {
    const S = this.seed, terrain = new Uint8Array(256), feat = new Uint8Array(256);
    const patches = [...this.patchesNear(cx * CHUNK + 8, cy * CHUNK + 8), ...this.forced];
    const nb = this.nexusB;
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) {
      const x = cx * CHUNK + i, y = cy * CHUNK + j, n = (j << 4) | i;
      const near = Math.min(Math.hypot(x, y), Math.hypot(x - nb.x - 1, y - nb.y - 1));
      const calm = Math.max(0, Math.min(1, (26 - near) / 8)); // zona llana junto a los Nexos iniciales
      let e = fbm(S, x / 46, y / 46, 4);
      e = e + (0.5 - e) * calm;
      const river = Math.abs(fbm(S + 500, x / 80, y / 80, 3) - 0.5) + calm;
      const wet = fbm(S + 900, x / 34, y / 34, 3);
      let t: number;
      if (e < 0.315) t = Terrain.Deep;
      else if (e < 0.355 || river < 0.014) t = Terrain.Water;
      else if (e < 0.385 || river < 0.021) t = Terrain.Sand;
      else if (e > 0.665) t = Terrain.Mountain;
      else if (e > 0.64) t = Terrain.Dirt;
      else if (wet > 0.565) t = Terrain.Forest;
      else if (wet < 0.4) t = Terrain.Meadow;
      else t = Terrain.Grass;
      let f: number = Feat.None;
      const h = hash2(S + 21, x, y);
      const solid = t !== Terrain.Deep && t !== Terrain.Water && t !== Terrain.Mountain;
      if (solid && t !== Terrain.Sand) {
        if (t === Terrain.Forest) f = h < 0.42 ? Feat.Tree : h < 0.47 ? Feat.Bush : 0;
        else if (t === Terrain.Dirt) f = h < 0.16 ? Feat.Rock : 0;
        else f = h < 0.022 ? Feat.Tree : h < 0.03 ? Feat.Rock : h < 0.05 ? Feat.Bush : h < (t === Terrain.Meadow ? 0.17 : 0.075) ? Feat.Flower : 0;
      }
      if (solid) for (const p of patches) {
        const d = Math.hypot(x - p.x, y - p.y) + (noise(S + 60, x / 2.2, y / 2.2) - 0.5) * 2.4;
        if (d >= p.r) continue;
        if (p.k === 100) { t = Terrain.Sand; f = 0; }
        else if (p.k === Feat.Tree) { t = Terrain.Forest; f = h < 0.72 ? Feat.Tree : 0; }
        else if (p.k === Feat.Rock) { if (h < 0.75) f = Feat.Rock; else f = 0; }
        else f = p.k;
      }
      // Ruinas: motivo para explorar.
      if (solid && near > 22 && hash2(S + 33, x, y) < 0.0011) f = Feat.Ruin;
      if (near < 6 && (f === Feat.Tree || f === Feat.Rock)) f = 0;
      terrain[n] = t; feat[n] = f;
    }
    return { cx, cy, terrain, feat, used: 0 };
  }
}
