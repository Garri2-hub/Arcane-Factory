import { PAL, Px, type Ramp } from './art-px';

export const BELT_FRAMES = 8;
const TIERS: { edge: Ramp; bed: string[]; mark: string }[] = [
  { edge: PAL.wood, bed: ['#3b3530', '#4a433c'], mark: '#7d7264' },
  { edge: PAL.metal, bed: ['#2f363d', '#3d464e'], mark: '#e0a048' },
  { edge: PAL.arcane, bed: ['#2b2740', '#38335a'], mark: '#c9a0ff' },
];
/** Color de la cinta en coordenadas (u = avance, v = través), 0..32. */
function belt(u: number, v: number, f: number, t: number): string {
  const k = TIERS[t], e = k.edge;
  if (v < 3 || v >= 29) { const inner = v === 2 || v === 29; return inner ? PAL.ink : v < 3 ? (v === 0 ? e[3] : e[2]) : v === 31 ? e[0] : e[1]; }
  if ((u % 16 === 0) && (v < 5 || v >= 27)) return e[4];
  const s = (((u - f * 2) % 16) + 16) % 16, c = Math.abs(v - 15.5), a = s + c * 0.7;
  if (c < 8 && a >= 9 && a < 11.2) return k.mark;
  return s < 1 ? '#25211f' : k.bed[(v >> 2) & 1];
}
export function drawBelt(t: number, shape: 0 | 1 | 2, f: number): Px {
  const p = new Px(32, 32);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    if (shape === 0) { p.p(x, y, belt(x, y, f, t)); continue; }
    // Curva: entra por arriba (1) o por abajo (2) y sale hacia el este.
    const yy = shape === 1 ? y : 31 - y, dx = 32 - x - 0.5, dy = yy + 0.5, r = Math.hypot(dx, dy);
    if (r > 32) continue;
    const u = (Math.atan2(dy, dx) / (Math.PI / 2)) * 32;
    p.p(x, y, belt(Math.min(31, Math.floor(u)), Math.max(0, 31 - Math.floor(r)), f, t));
  }
  return p;
}
export function drawRouterBase(): Px {
  const p = new Px(32, 32);
  p.r(0, 0, 32, 32, PAL.metal[1]).r(0, 0, 32, 1, PAL.metal[3]).r(0, 31, 32, 1, PAL.ink).r(3, 0, 26, 32, '#2f363d').r(0, 3, 32, 26, '#2f363d');
  for (let i = 0; i < 4; i++) p.r(i * 8 + 3, 3, 1, 26, '#3d464e').r(3, i * 8 + 3, 26, 1, '#3d464e');
  return p;
}
/** Tapa central; deja ver los objetos al entrar y al salir. */
export function drawRouterTop(kind: 'split' | 'filter' | 'dist'): Px {
  const p = new Px(32, 32), k = kind === 'split' ? PAL.wood : kind === 'filter' ? PAL.slate : PAL.arcane;
  p.box(7, 7, 18, 18, k).r(8, 8, 16, 1, k[4]).r(9, 9, 2, 2, PAL.copper[3]).r(21, 9, 2, 2, PAL.copper[3]).r(9, 21, 2, 2, PAL.copper[3]).r(21, 21, 2, 2, PAL.copper[3]);
  const c = PAL.gold[4];
  const arr = (x: number, y: number, d: number) => { for (let i = 0; i < 3; i++) d === 0 ? p.r(x + i, y - 2 + i, 1, 5 - 2 * i, c) : d === 1 ? p.r(x - 2 + i, y + i, 5 - 2 * i, 1, c) : p.r(x - 2 + i, y - i, 5 - 2 * i, 1, c); };
  if (kind === 'split') { p.r(11, 15, 8, 2, c).r(15, 12, 2, 8, c); arr(19, 16, 0); arr(16, 19, 1); arr(16, 12, 3); }
  else if (kind === 'filter') { p.r(11, 15, 9, 2, c); arr(20, 16, 0); }
  else { p.gear(16, 16, 5, 0, PAL.gold, 6); arr(21, 16, 0); arr(16, 21, 1); arr(16, 10, 3); }
  return p.outline();
}
/** Boca de túnel mirando al este: la entrada tapa la mitad de salida y viceversa. */
export function drawTunnel(t: number, exit: boolean): Px {
  const p = new Px(32, 32), k = t ? PAL.dark : PAL.stone, x = exit ? 0 : 13;
  p.bricks(x, 0, 19, 32, k, 8, 5).r(x, 0, 19, 2, k[4]).r(x, 30, 19, 2, k[0]);
  const m = exit ? 14 : 13;
  p.r(m, 4, 5, 24, PAL.ink).r(exit ? 12 : 18, 3, 2, 26, k[3]);
  p.r(x, 0, 19, 1, PAL.ink).r(x, 31, 19, 1, PAL.ink).r(exit ? 0 : 31, 0, 1, 32, PAL.ink);
  const c = t ? PAL.arcane[4] : PAL.gold[3], a = exit ? 4 : 23;
  for (let i = 0; i < 4; i++) p.r(a + i, 12 + i, 1, 8 - i * 2, c);
  return p;
}
