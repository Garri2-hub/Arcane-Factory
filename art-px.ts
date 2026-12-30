import { hash2 } from './rng';

/** Paleta única del juego: todos los sprites salen de estas rampas (oscuro → claro). */
export const PAL = {
  ink: '#1a1a22',
  wood: ['#3a2418', '#5b3a23', '#7f5531', '#a37542', '#c99a5b'],
  stone: ['#353b3e', '#505a5b', '#707b77', '#949f94', '#bcc4b2'],
  dark: ['#22252d', '#333844', '#4a5160', '#667081', '#8c97a3'],
  metal: ['#2a323b', '#43505b', '#647682', '#91a3a8', '#c6d3cf'],
  brick: ['#472219', '#703526', '#984d35', '#bb6e49', '#d99566'],
  copper: ['#4c2814', '#80461f', '#b56e32', '#dc9c4e', '#f6cd84'],
  arcane: ['#2d1853', '#532d98', '#8449d6', '#b680f5', '#ead3ff'],
  moss: ['#1f3f2c', '#2f5d3a', '#467f4a', '#67a05a', '#94c373'],
  slate: ['#1f3247', '#2f4c66', '#456b85', '#6791a3', '#97bcc0'],
  red: ['#4b1c20', '#7a2c2b', '#a64238', '#cb654b', '#e8926a'],
  fire: ['#7c2712', '#cf4f1b', '#f59331', '#ffd467', '#fff3bd'],
  teal: ['#12464a', '#1e7674', '#3fb09c', '#8ae2c0', '#d3fae0'],
  gold: ['#5c3d12', '#96691c', '#d09c30', '#f2ca58', '#fff0a8'],
  grass: ['#3c6b35', '#4b803d', '#5b9446', '#6fa850', '#8abd5f'],
} as const;
export type Ramp = readonly string[];

export class Px {
  readonly cv: HTMLCanvasElement;
  readonly c: CanvasRenderingContext2D;
  constructor(readonly w: number, readonly h: number) {
    this.cv = document.createElement('canvas');
    this.cv.width = w; this.cv.height = h;
    this.c = this.cv.getContext('2d', { willReadFrequently: true })!;
  }
  r(x: number, y: number, w: number, h: number, col: string) { this.c.fillStyle = col; this.c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); return this; }
  p(x: number, y: number, col: string) { return this.r(x, y, 1, 1, col); }
  /** Bloque con luz arriba-izquierda y sombra abajo-derecha. */
  box(x: number, y: number, w: number, h: number, k: Ramp, m = 2) {
    this.r(x, y, w, h, k[m]).r(x, y, w, 1, k[m + 1]).r(x, y, 1, h, k[m + 1]).r(x, y + h - 1, w, 1, k[m - 1]).r(x + w - 1, y, 1, h, k[m - 1]);
    return this;
  }
  disc(cx: number, cy: number, r: number, f: string | ((dx: number, dy: number, d: number) => string | null)) {
    for (let y = -Math.ceil(r); y <= r; y++) for (let x = -Math.ceil(r); x <= r; x++) {
      const d = Math.hypot(x, y); if (d > r) continue;
      const c = typeof f === 'string' ? f : f(x, y, d); if (c) this.p(cx + x, cy + y, c);
    }
    return this;
  }
  ball(cx: number, cy: number, r: number, k: Ramp) { return this.disc(cx, cy, r, (x, y, d) => { const l = (-x - y) / r + (1 - d / r) * 0.9; return k[l > 1.1 ? 4 : l > 0.5 ? 3 : l > -0.3 ? 2 : l > -0.9 ? 1 : 0]; }); }
  planks(x: number, y: number, w: number, h: number, k: Ramp = PAL.wood, vert = true, s = 5) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const a = vert ? i : j, b = vert ? j : i, n = Math.floor(a / s), e = a % s;
      const g = hash2(n * 7 + 3, a, b >> 2);
      this.p(x + i, y + j, e === s - 1 ? k[0] : e === 0 ? k[3] : g > 0.86 ? k[1] : k[2]);
    }
    return this;
  }
  bricks(x: number, y: number, w: number, h: number, k: Ramp, bw = 8, bh = 5) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const row = Math.floor(j / bh), o = i + (row & 1 ? bw >> 1 : 0), e = o % bw, f = j % bh, t = hash2(91, Math.floor(o / bw), row);
      this.p(x + i, y + j, f === bh - 1 || e === bw - 1 ? k[0] : f === 0 ? k[3] : t > 0.75 ? k[3] : t < 0.25 ? k[1] : k[2]);
    }
    return this;
  }
  /** Tejado a dos aguas visto desde arriba, con hiladas de tejas. */
  roof(x: number, y: number, w: number, h: number, k: Ramp) {
    const mid = Math.floor(h * 0.42);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const row = Math.floor(j / 4), e = (i + (row & 1 ? 3 : 0)) % 6, f = j % 4, up = j < mid;
      let c = up ? k[3] : k[2];
      if (f === 3) c = up ? k[2] : k[1]; else if (e === 5) c = up ? k[2] : k[1];
      else if (hash2(17, Math.floor((i + (row & 1 ? 3 : 0)) / 6), row) > 0.8) c = up ? k[4] : k[3];
      if (j === mid) c = k[4]; if (j === mid + 1) c = k[0];
      this.p(x + i, y + j, c);
    }
    this.r(x, y + h - 1, w, 1, k[0]).r(x, y, 1, h, k[1]).r(x + w - 1, y, 1, h, k[0]);
    return this;
  }
  plate(x: number, y: number, w: number, h: number, k: Ramp = PAL.metal) {
    this.box(x, y, w, h, k);
    for (const [a, b] of [[2, 2], [w - 4, 2], [2, h - 4], [w - 4, h - 4]]) this.r(x + a, y + b, 2, 2, k[0]).p(x + a, y + b, k[4]);
    return this;
  }
  gear(cx: number, cy: number, r: number, ph: number, k: Ramp = PAL.copper, teeth = 8) {
    for (let y = -r - 2; y <= r + 2; y++) for (let x = -r - 2; x <= r + 2; x++) {
      const d = Math.hypot(x, y), a = ((Math.atan2(y, x) / (Math.PI * 2)) * teeth + ph + teeth * 4) % 1;
      const R = a < 0.5 ? r + 1.4 : r - 1.2;
      if (d > R) continue;
      const lit = (-x - y) / r;
      let c = d > r - 2.4 ? (lit > 0.3 ? k[4] : lit < -0.6 ? k[1] : k[3]) : k[2];
      if (r > 5 && d < r - 2.5 && d > r * 0.38) { const sp = ((Math.atan2(y, x) / (Math.PI * 2)) * 4 + (ph * 4) / teeth + 8) % 1; if (sp > 0.4 && sp < 0.9) c = k[0]; }
      if (d < Math.max(1.5, r * 0.22)) c = PAL.ink;
      this.p(cx + x, cy + y, c);
    }
    return this;
  }
  crystal(cx: number, base: number, w: number, h: number, k: Ramp = PAL.arcane, glow = 0) {
    for (let j = 0; j < h; j++) {
      const t = j / h, hw = (t < 0.32 ? (t / 0.32) : t > 0.85 ? 1 - (t - 0.85) * 2.4 : 1) * (w / 2);
      for (let i = -Math.ceil(hw); i <= hw; i++) {
        if (Math.abs(i) > hw) continue;
        const u = i / (w / 2);
        let c = u < -0.35 ? k[3] : u < 0.25 ? k[2] : k[1];
        if (t < 0.32 && u < 0.1) c = k[4];
        if (Math.round(u * w / 2) === Math.round(-0.35 * w / 2)) c = k[4];
        if (glow > 0.5 && c === k[2]) c = k[3];
        this.p(cx + i, base - h + j, c);
      }
    }
    return this;
  }
  glowMouth(x: number, y: number, w: number, h: number, f: number, k: Ramp = PAL.fire) {
    this.r(x - 1, y - 1, w + 2, h + 1, PAL.ink);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (j === 0 && (i === 0 || i === w - 1)) { this.p(x + i, y + j, PAL.ink); continue; }
      const v = j / h + (hash2(f + 5, i >> 1, j >> 1) - 0.5) * 0.5;
      this.p(x + i, y + j, f < 0 ? (v > 0.8 ? k[0] : PAL.ink) : v > 0.8 ? k[4] : v > 0.5 ? k[3] : v > 0.2 ? k[2] : k[1]);
    }
    return this;
  }
  window(x: number, y: number, w: number, h: number, on: boolean, k: Ramp = PAL.fire) {
    return this.r(x - 1, y - 1, w + 2, h + 2, PAL.ink).r(x, y, w, h, on ? k[3] : PAL.slate[1]).r(x, y, w, 1, on ? k[4] : PAL.slate[2]).r(x + (w >> 1), y, 1, h, PAL.ink);
  }
  chimney(x: number, y: number, w: number, h: number, k: Ramp = PAL.brick) {
    this.bricks(x, y, w, h, k, 5, 4).r(x - 1, y, w + 2, 3, k[1]).r(x - 1, y, w + 2, 1, k[3]).r(x + 1, y, w - 2, 1, PAL.ink);
    return this;
  }
  rune(x: number, y: number, n: number, col: string) {
    const G = ['101010111', '010111101', '110011110', '011110011', '111010010', '100111001'][n % 6];
    for (let i = 0; i < 9; i++) if (G[i] === '1') this.p(x + (i % 3), y + Math.floor(i / 3), col);
    return this;
  }
  tank(x: number, y: number, w: number, h: number, k: Ramp, lvl: number, f: number) {
    this.r(x, y, w, h, PAL.ink).r(x + 1, y + 1, w - 2, h - 2, '#29404a');
    const top = Math.round((h - 2) * (1 - lvl));
    this.r(x + 1, y + 1 + top, w - 2, h - 2 - top, k[2]).r(x + 1, y + 1 + top, w - 2, 1, k[4]);
    for (let i = 0; i < 4; i++) { const by = (hash2(3, i, w) * h + f * -3 + h * 4) % (h - 3 - top || 1); this.p(x + 2 + ((i * 3) % (w - 4)), y + 1 + top + by, k[3]); }
    this.r(x + 2, y + 2, 1, h - 5, '#d9f2ee').r(x, y, w, 2, PAL.copper[3]).r(x, y + h - 2, w, 2, PAL.copper[1]);
    return this;
  }
  /** Contorno oscuro de un píxel alrededor de todo lo dibujado. */
  outline(col: string = PAL.ink) {
    const { w, h } = this, im = this.c.getImageData(0, 0, w, h), d = im.data, a = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) a[i] = d[i * 4 + 3] > 40 ? 1 : 0;
    this.c.fillStyle = col;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!a[y * w + x] && ((x && a[y * w + x - 1]) || (x < w - 1 && a[y * w + x + 1]) || (y && a[y * w + x - w]) || (y < h - 1 && a[y * w + x + w]))) this.c.fillRect(x, y, 1, 1);
    return this;
  }
  /** Copia girada `n` cuartos de vuelta horarios, sin remuestreo. */
  rot(n: number): Px {
    const o = new Px(this.w, this.h);
    o.c.imageSmoothingEnabled = false;
    o.c.translate(this.w / 2, this.h / 2); o.c.rotate((n * Math.PI) / 2); o.c.drawImage(this.cv, -this.w / 2, -this.h / 2);
    return o;
  }
  scaled(k: number): Px {
    const o = new Px(Math.round(this.w * k), Math.round(this.h * k));
    o.c.imageSmoothingEnabled = false; o.c.drawImage(this.cv, 0, 0, o.w, o.h);
    return o;
  }
}
