import { PAL, Px, type Ramp } from './art-px';

export const FRAMES = 4, OVER = 16;
/** Salidas de humo en píxeles relativos a la esquina del edificio. */
export const SMOKE: Record<string, [number, number][]> = {
  fundicion: [[14, -8], [48, -4]], carbonera: [[32, -4]], herreria: [[49, -8]], forja_runica: [[17, -6]], destileria: [[80, -4]], taller_mecanico: [[82, -6]],
};
const { wood: W, stone: S, metal: M, dark: D, copper: C, arcane: A, fire: F, teal: T, gold: G } = PAL;

/** Nave base: muro frontal + cubierta. `split` = altura de la cubierta. */
function hall(p: Px, n: number, wall: Ramp, roof: Ramp | null, split: number, style: 'bricks' | 'planks' = 'bricks') {
  if (style === 'bricks') p.bricks(3, split - 2, n - 6, n - split, wall); else p.planks(3, split - 2, n - 6, n - split, wall);
  p.r(3, split - 2, n - 6, 4, wall[0]).r(3, n - 4, n - 6, 2, wall[0]);
  if (roof) p.roof(1, 2, n - 2, split, roof); else p.plate(1, 2, n - 2, split, M);
}
type Draw = (p: Px, f: number, on: boolean, n: number) => void;

const DRAW: Record<string, Draw> = {
  extractor_madera(p, f, on, n) {
    hall(p, n, W, PAL.moss, 32, 'planks');
    p.r(22, 34, 22, 26, W[0]).r(23, 35, 20, 24, '#2b1c14');
    p.gear(33, 47, 9, f / 4, M, 12);
    p.r(20, 56, 26, 5, W[3]).r(20, 56, 26, 1, W[4]);
    for (const [x, y] of [[6, 52], [12, 52], [9, 47]]) p.disc(x + 2, y + 3, 3, W[4]).disc(x + 2, y + 3, 1.2, W[2]);
    p.r(48, 38, 10, 14, W[1]).window(50, 41, 6, 6, on);
  },
  cantera(p, f, on, n) {
    p.bricks(2, 4, n - 4, n - 6, S, 10, 6).r(9, 12, 46, 38, '#4a3c2e').r(12, 15, 40, 32, '#37302a');
    for (let i = 0; i < 9; i++) p.ball(17 + ((i * 13) % 32), 21 + ((i * 7) % 22), 3 + (i % 3), S);
    p.r(4, 44, 56, 6, W[2]).r(4, 44, 56, 1, W[4]).r(4, 49, 56, 1, W[0]);
    const a = on ? [0, 3, 6, 3][f] : 0;
    p.r(28, 0, 6, 34, W[2]).r(28, 0, 1, 34, W[4]).r(20, 4, 26, 4, W[3]).r(20, 7, 26, 1, W[0]).r(43, 8, 1, 14 + a, '#d8caa0').box(38, 20 + a, 11, 9, M).r(40, 29 + a, 7, 2, M[0]);
    p.gear(13, 54, 6, f / 4, C);
  },
  extractor_mineral(p, f, on, n) {
    p.plate(2, 6, n - 4, n - 8, D).r(12, 14, 40, 38, '#2a2320').disc(32, 34, 17, '#3c322b').disc(32, 34, 13, '#1b1718');
    for (let i = 0; i < 6; i++) { const y = 16 + i * 6 + (on ? f * 1.5 : 0), w = 14 - i * 2; if (w > 1 && y < 50) p.r(32 - w / 2, y, w, 3, M[3]).r(32 - w / 2, y, w, 1, M[4]).r(32 - w / 2, y + 3, w - 1, 2, M[1]); }
    p.r(6, -8 + OVER - 16, 0, 0, W[0]);
    for (const s of [0, 1]) for (let i = 0; i < 44; i++) p.r(s ? 54 - i * 0.42 : 6 + i * 0.42, 54 - i, 4, 1, i % 9 === 0 ? C[3] : W[2]).p(s ? 54 - i * 0.42 : 6 + i * 0.42, 54 - i, W[4]);
    p.box(21, 2, 22, 11, C).gear(32, 7, 5, f / 4, M);
  },
  aserradero(p, f, on, n) {
    hall(p, n, W, PAL.red, 36, 'planks');
    p.r(6, 12, 52, 8, '#241812').r(6, 12, 52, 1, W[0]);
    p.gear(32, 15, 10, f / 4, M, 14);
    p.r(8, 17, 48, 4, W[4]).r(8, 20, 48, 1, W[1]);
    for (let i = 0; i < 3; i++) p.r(8, 46 + i * 4, 20, 3, W[4]).r(8, 48 + i * 4, 20, 1, W[1]);
    p.window(37, 43, 7, 7, on).window(49, 43, 7, 7, on);
  },
  canteria(p, f, on, n) {
    hall(p, n, S, PAL.slate, 34);
    for (const [x, y] of [[7, 50], [16, 50], [11, 44]]) p.box(x, y, 9, 7, S, 3);
    p.r(34, 40, 22, 20, '#241f1f').box(38, 52, 14, 8, S, 3);
    const h = on ? [0, 4, 7, 2][f] : 0;
    p.r(44, 38, 2, 7 + h, W[3]).box(40, 43 + h, 10, 5, M);
  },
  fundicion(p, f, on, n) {
    hall(p, n, PAL.brick, null, 30);
    p.r(8, 9, 48, 16, M[1]).r(8, 9, 48, 1, M[0]); for (let i = 0; i < 6; i++) p.r(11 + i * 8, 12, 4, 10, on ? F[1 + ((i + f) % 2)] : M[0]);
    p.glowMouth(20, 38, 24, 20, on ? f : -1).r(17, 35, 30, 3, S[3]).r(17, 37, 30, 1, S[1]).r(17, 58, 30, 3, S[2]);
    p.r(5, 40, 9, 3, C[3]).r(5, 46, 9, 3, C[2]).r(50, 40, 9, 3, C[3]).r(50, 46, 9, 3, C[2]);
    p.chimney(9, -10, 11, 24).chimney(43, -6, 11, 20);
  },
  carbonera(p, f, on, n) {
    p.bricks(3, 44, n - 6, 18, S, 9, 5);
    const k = ['#4a3326', '#6b4a34', '#8d6648', '#ab8260', '#c9a27c'];
    p.disc(32, 31, 28, (x, y, d) => { if (y > 25) return null; const l = (-x - y * 1.2) / 28 + (1 - d / 28); return (Math.floor((y + 30) / 6) + 0) % 1 === 0 && (y + 30) % 7 === 0 ? k[0] : k[l > 1.1 ? 4 : l > 0.5 ? 3 : l > -0.4 ? 2 : 1]; });
    p.disc(32, 6, 6, k[1]).disc(32, 5, 4, PAL.ink);
    p.glowMouth(23, 42, 18, 17, on ? f : -1).r(20, 39, 24, 3, S[3]);
    for (const x of [9, 50]) p.r(x, 48, 5, 5, on ? F[1 + (f % 2)] : PAL.ink);
  },
  herreria(p, f, on, n) {
    hall(p, n, D, PAL.red, 34);
    p.chimney(44, -10, 12, 28, S);
    p.r(6, 40, 34, 21, '#231a1c').glowMouth(9, 42, 13, 13, on ? f : -1);
    p.r(26, 52, 12, 3, M[3]).r(26, 52, 12, 1, M[4]).r(29, 55, 6, 5, M[1]);
    const h = on ? [0, 3, 6, 2][f] : 0; p.r(31, 39 + h, 2, 6, W[3]).r(28, 43 + h, 8, 4, M[2]);
    if (on && f === 2) p.p(25, 50, F[4]).p(39, 49, F[4]).p(37, 46, F[3]);
    p.box(45, 42, 12, 14, W).r(47, 46, 8, 6, PAL.red[2]).r(50, 45, 2, 8, M[4]);
  },
  taller_mecanico(p, f, on, n) {
    hall(p, n, D, null, 62);
    p.r(8, 9, 80, 48, '#23262f').r(8, 9, 80, 1, PAL.ink);
    p.gear(32, 32, 18, f / 4, C, 12).gear(63, 22, 10, 0.4 - f / 4, M, 8).gear(64, 45, 9, 0.2 + f / 4, G, 8);
    p.chimney(77, -8, 10, 22, D);
    for (let i = 0; i < 3; i++) p.window(12 + i * 13, 72, 8, 9, on);
    p.r(56, 68, 26, 25, W[1]).planks(58, 70, 22, 23, W);
  },
  fabrica_componentes(p, f, on, n) {
    hall(p, n, PAL.brick, PAL.slate, 58);
    for (let i = 0; i < 3; i++) { const x = 12 + i * 27; p.r(x - 2, 14, 20, 30, M[1]).r(x - 2, 14, 20, 1, M[3]); for (let j = 0; j < 11; j++) p.r(x, 16 + j * 2.4, 16, 2, (j + (on ? f : 0)) % 4 === 0 ? C[4] : C[2]).r(x, 17 + j * 2.4, 16, 1, C[1]); p.ball(x + 7, 13, 4, C); }
    p.r(10, 68, 76, 18, '#1f2228').r(10, 80, 76, 5, M[1]);
    for (let i = 0; i < 5; i++) p.box(8 + ((i * 18 + (on ? f * 4.5 : 0)) % 72), 74, 7, 7, i % 2 ? M : C);
    for (const x of [24, 60]) p.r(x, 66, 6, 5 + (on ? [0, 3, 5, 2][f] : 0), M[3]);
  },
  taller_estructural(p, f, on, n) {
    p.bricks(2, 6, n - 4, n - 8, S, 12, 6).r(9, 14, 78, 56, '#3a322c');
    for (let i = 0; i < 4; i++) { p.r(14, 22 + i * 11, 60, 7, W[2]).r(14, 22 + i * 11, 60, 2, W[4]).r(14, 28 + i * 11, 60, 1, W[0]); for (const x of [18, 42, 66]) p.r(x, 21 + i * 11, 5, 9, M[3]).r(x, 21 + i * 11, 5, 1, M[4]); }
    const x = on ? 22 + [0, 12, 24, 12][f] : 30;
    p.r(4, 6, 6, 74, C[2]).r(4, 6, 1, 74, C[4]).r(86, 6, 6, 74, C[2]).r(86, 6, 1, 74, C[4]).r(4, 10, 88, 6, C[3]).r(4, 15, 88, 1, C[0]).box(x, 8, 14, 11, M).r(x + 6, 19, 2, 16, '#d8caa0').r(x + 3, 35, 8, 4, M[1]);
    p.r(9, 72, 78, 20, S[1]).bricks(9, 73, 78, 19, S); for (let i = 0; i < 4; i++) p.window(16 + i * 18, 78, 9, 8, on);
  },
  forja_runica(p, f, on, n) {
    hall(p, n, D, null, 60);
    p.r(6, 7, 84, 50, D[1]).r(6, 7, 84, 1, D[3]);
    p.disc(48, 32, 24, D[0]).disc(48, 32, 21, D[2]).disc(48, 32, 15, D[0]).disc(48, 32, 12, (x, y) => (on ? (Math.sin(x * 0.7 + f * 1.6) + Math.cos(y * 0.8 - f * 1.6) > 0.4 ? A[4] : A[3]) : A[1]));
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; p.rune(47 + Math.cos(a) * 18, 31 + Math.sin(a) * 18, i, on && (i + f * 2) % 8 < 4 ? A[4] : A[2]); }
    p.chimney(11, -8, 12, 28, D).crystal(80, 26, 10, 26, A, on ? f % 2 : 0);
    p.glowMouth(34, 69, 28, 22, on ? f : -1, A).r(30, 66, 36, 3, C[3]).r(30, 68, 36, 1, C[0]);
    for (const x of [12, 76]) p.rune(x, 74, x, on ? A[4] : A[2]).rune(x + 5, 74, x + 1, on ? A[3] : A[2]).rune(x + 2, 80, x + 3, on ? A[4] : A[2]);
  },
  taller_encantado(p, f, on, n) {
    hall(p, n, S, PAL.slate, 60);
    p.disc(48, 32, 25, C[0]).disc(48, 32, 24, C[3]).disc(48, 32, 21, C[1]).disc(48, 32, 20, '#241c3a');
    p.gear(48, 32, 14, f / 8, C, 10).disc(48, 32, 8, A[0]);
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + (on ? (f * Math.PI) / 12 : 0); p.rune(47 + Math.cos(a) * 17, 31 + Math.sin(a) * 17, i, on ? A[4] : A[2]); }
    p.crystal(48, 42 + (on ? [0, -1, -2, -1][f] : 0), 11, 28, A, on ? f % 2 : 0);
    p.window(13, 72, 11, 13, on, A).window(72, 72, 11, 13, on, A).r(36, 68, 24, 25, C[1]).planks(38, 70, 20, 23, W).rune(46, 78, 1, on ? A[4] : A[2]);
  },
  refinadora(p, f, on, n) {
    hall(p, n, S, null, 62);
    p.r(7, 8, 82, 50, '#2a2e38');
    p.crystal(24, 56, 18, 46, A, on ? f % 2 : 0).crystal(72, 56, 18, 46, ['#4a2a96', '#7a4fe0', '#a985ff', '#d4bfff', '#ffffff'], on ? (f + 1) % 2 : 0);
    p.r(12, 42, 24, 5, C[3]).r(12, 46, 24, 1, C[0]).r(60, 42, 24, 5, C[3]).r(60, 46, 24, 1, C[0]);
    p.gear(48, 34, 13, f / 4, S, 16).disc(48, 34, 5, C[3]).disc(48, 34, 2, PAL.ink);
    if (on) for (let i = 0; i < 5; i++) p.p(36 + ((i * 11 + f * 7) % 26), 18 + ((i * 5 + f * 3) % 10), A[4]);
    p.r(12, 70, 72, 20, '#23262f'); for (let i = 0; i < 6; i++) p.crystal(20 + i * 11, 88, 6, 10 + (i % 3) * 2, A, on && (i + f) % 3 === 0 ? 1 : 0);
    p.r(12, 87, 72, 3, C[2]);
  },
  destileria(p, f, on, n) {
    hall(p, n, PAL.brick, null, 60);
    p.r(6, 7, 84, 50, '#39404a');
    p.ball(27, 34, 18, C).r(23, 8, 8, 12, C[2]).r(23, 8, 2, 12, C[4]).r(23, 6, 36, 5, C[3]).r(23, 10, 36, 1, C[0]).r(55, 6, 5, 16, C[2]);
    p.disc(27, 34, 7, PAL.ink).disc(27, 34, 6, on ? A[3] : A[1]).p(25, 32, A[4]);
    p.tank(50, 20, 16, 36, A, on ? 0.7 : 0.35, on ? f : 0).tank(70, 14, 16, 42, T, on ? 0.6 : 0.3, on ? f + 1 : 0);
    p.r(66, 40, 4, 3, C[3]).r(44, 46, 6, 3, C[3]);
    p.glowMouth(14, 70, 20, 18, on ? f : -1).tank(44, 68, 11, 22, A, 0.6, on ? f : 0).tank(59, 68, 11, 22, T, 0.8, on ? f : 0).tank(74, 68, 11, 22, A, 0.4, on ? f : 0);
  },
  laboratorio(p, f, on, n) {
    hall(p, n, S, PAL.moss, 62);
    p.disc(48, 31, 28, C[1]).disc(48, 31, 27, C[3]).disc(48, 31, 25, (x, y) => ((x + 40) % 13 === 0 || (y + 39) % 13 === 0 ? C[2] : x + y < -14 ? '#bfeadd' : on ? '#4f9f8c' : '#3a6f68'));
    p.ball(48, 34, 9, on ? A : ['#2d1853', '#3d2468', '#532d98', '#6c42b0', '#8a62c8']).r(46, 22, 4, 5, '#d9f2ee');
    p.tank(28, 26, 9, 20, T, 0.7, on ? f : 0).tank(60, 26, 9, 20, F, 0.6, on ? f : 0);
    if (on) for (let i = 0; i < 4; i++) p.p(43 + ((i * 5 + f * 3) % 12), 20 - ((i * 3 + f * 2) % 9), A[4]);
    p.window(11, 73, 12, 12, on, T).window(73, 73, 12, 12, on, A).r(35, 68, 26, 25, C[1]).planks(37, 70, 22, 23, W).ball(48, 80, 4, T);
  },
  almacen(p, _f, _on, n) {
    hall(p, n, W, PAL.copper, 34, 'planks');
    p.r(17, 38, 30, 23, W[0]).planks(19, 40, 26, 21, W, false, 5).r(31, 40, 2, 21, W[0]);
    p.box(5, 48, 11, 12, W, 3).r(5, 53, 11, 2, W[1]).box(49, 50, 10, 10, W, 3).r(49, 54, 10, 2, W[1]);
  },
  almacen2(p, _f, _on, n) {
    hall(p, n, S, PAL.slate, 56);
    p.r(4, 24, n - 8, 5, C[3]).r(4, 28, n - 8, 1, C[0]);
    for (const x of [10, 53]) p.r(x, 62, 33, 31, M[0]).plate(x + 2, 64, 29, 28, M).r(x + 2, 76, 29, 3, C[2]);
    p.box(44, 78, 8, 14, W, 3);
  },
  comercio(p, f, _on, n) {
    p.planks(3, 34, n - 6, n - 36, W).r(6, 42, 52, 12, '#2b1c14');
    for (let i = 0; i < 4; i++) p.box(9 + i * 12, 46, 9, 8, [PAL.red, C, S, A][i], 2);
    p.r(4, 54, 56, 7, W[3]).r(4, 54, 56, 1, W[4]).r(4, 60, 56, 1, W[0]);
    for (let i = 0; i < 8; i++) p.r(i * 8, 4, 8, 32, i % 2 ? '#e9dfc0' : PAL.red[2]).r(i * 8, 4, 8, 2, i % 2 ? '#fff7dc' : PAL.red[3]).r(i * 8 + 1, 36, 6, 4, i % 2 ? '#cbbd96' : PAL.red[1]);
    p.r(0, 34, 64, 2, '#00000040').disc(32, 14, 9, G[0]).disc(32, 14, 8, G[3]).disc(32, 14, 6, G[2]).r(31, 10, 2, 8, G[4]).p(26 + f * 3, 8 + f, '#fffbe0');
  },
  nexo(p, f, _on, n) {
    p.disc(48, 50, 46, S[0]).disc(48, 48, 45, (x, y, d) => { const a = Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * 24), r = Math.floor(d / 9); return (Math.atan2(y, x) + 4) * d % 14 < 1 || d % 9 < 1 ? S[1] : (a * 7 + r * 5) % 5 === 0 ? S[4] : (a + r) % 3 === 0 ? S[2] : S[3]; });
    // Conductos hacia las cuatro entradas.
    const g = [A[2], A[3], A[4], A[3]];
    for (let i = 0; i < 4; i++) { const h = i % 2 === 0; for (let j = 0; j < 30; j++) { const t = 18 + j, x = 48 + [t, 0, -t, 0][i], y = 48 + [0, t, 0, -t][i]; h ? p.r(x, y - 5, 1, 10, C[1]).r(x, y - 4, 1, 1, C[4]).r(x, y - 2, 1, 4, g[((j >> 3) + 4 - f + 4) % 4]) : p.r(x - 5, y, 10, 1, C[1]).r(x - 4, y, 1, 1, C[4]).r(x - 2, y, 4, 1, g[((j >> 3) + 4 - f + 4) % 4]); } }
    p.disc(48, 48, 23, S[0]).disc(48, 47, 22, S[3]).disc(48, 47, 19, S[1]).disc(48, 47, 17, D[1]);
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6 + 0.26; p.rune(47 + Math.cos(a) * 33, 47 + Math.sin(a) * 33, i, (i + f * 3) % 12 < 6 ? A[4] : A[2]); }
    for (const [x, y] of [[20, 20], [76, 20], [20, 76], [76, 76]]) p.box(x - 5, y - 9, 10, 14, S, 3).r(x - 6, y - 10, 12, 3, C[3]).crystal(x, y - 9, 5, 9, A, f % 2);
    p.crystal(37, 58, 10, 26, A).crystal(60, 59, 10, 24, A).crystal(48, 63, 22, 62, A, f === 1 || f === 2 ? 1 : 0);
    p.r(34, 59, 29, 5, S[2]).r(34, 59, 29, 1, S[4]).r(34, 63, 29, 1, S[0]);
    void n;
  },
};

/** Adornos por nivel: cobre en el 2, runas y cristales en el 3. */
function trims(p: Px, n: number, tier: number, f: number, on: boolean) {
  if (tier >= 1) {
    for (const [x, y] of [[1, 2], [n - 8, 2], [1, n - 9], [n - 8, n - 9]]) p.r(x, y, 7, 7, C[1]).r(x + 1, y + 1, 5, 5, C[3]).r(x + 1, y + 1, 5, 1, C[4]).r(x + 3, y + 3, 1, 1, PAL.ink);
    p.r(8, n - 5, n - 16, 2, C[3]).r(8, n - 3, n - 16, 1, C[0]);
  }
  if (tier >= 2) {
    for (let i = 0; i < Math.floor((n - 20) / 8); i++) p.rune(11 + i * 8, n - 9, i, on && (i + f) % 4 < 2 ? A[4] : A[3]);
    for (const x of [5, n - 6]) p.crystal(x, 5, 6, 14, A, on ? f % 2 : 0);
  }
}
export const HAS_SPRITE = (id: string) => id in DRAW;
export function drawBuilding(id: string, size: number, tier: number, frame: number, on: boolean): Px {
  const n = size * 32, p = new Px(n, n + OVER);
  p.c.translate(0, OVER);
  DRAW[id](p, frame, on, n);
  if (id !== 'nexo' && id !== 'comercio') trims(p, n, tier, frame, on);
  p.c.setTransform(1, 0, 0, 1, 0, 0);
  return p.outline();
}
/** Boca de puerto mirando al este; se gira para las demás. */
export function drawPort(out: boolean): Px {
  const p = new Px(32, 32), k = out ? C : PAL.slate;
  p.r(23, 6, 9, 20, PAL.ink).r(24, 7, 8, 18, k[2]).r(24, 7, 8, 2, k[4]).r(24, 23, 8, 2, k[1]).r(26, 10, 6, 12, '#15151b');
  const c = out ? PAL.gold[3] : PAL.teal[3];
  for (let i = 0; i < 4; i++) p.r(out ? 27 + i : 30 - i, 12 + i, 1, 8 - i * 2, c);
  return p;
}
