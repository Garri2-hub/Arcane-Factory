import { hash2 } from './rng';
import { CHUNK, Feat, Terrain, type World } from './world';
import { PAL, Px } from './art-px';

const T = 32, N = CHUNK * T, PAD = 14, SZ = N + PAD * 2;
const RAMPS: string[][] = [];
RAMPS[Terrain.Deep] = ['#28587a', '#2c6085', '#30688d', '#357196'];
RAMPS[Terrain.Water] = ['#3a7f9f', '#4189a8', '#4893b0', '#53a0b9'];
RAMPS[Terrain.Sand] = ['#cdb06f', '#d7bc7b', '#dfc687', '#e8d297'];
RAMPS[Terrain.Grass] = ['#548f43', '#5b9848', '#62a14c', '#6bab52'];
RAMPS[Terrain.Meadow] = ['#6a9f48', '#73a94e', '#7db355', '#88bd5e'];
RAMPS[Terrain.Forest] = ['#437a3d', '#498342', '#508c47', '#58964c'];
RAMPS[Terrain.Dirt] = ['#8b7349', '#947c50', '#9e8658', '#a99163'];
RAMPS[Terrain.Mountain] = ['#7b8474', '#868f7e', '#929b88', '#a0a895'];
const rgb = (h: string) => (255 << 24) | (parseInt(h.slice(5, 7), 16) << 16) | (parseInt(h.slice(3, 5), 16) << 8) | parseInt(h.slice(1, 3), 16);
const COL = RAMPS.map(r => r.map(rgb));
const BANK = rgb('#4d6b37'), BANK2 = rgb('#7a6540'), FOAM = rgb('#a9dbe0'), CLIFF = ['#4f564e', '#5c645a', '#697165'].map(rgb), CLIFFTOP = rgb('#c2c9b4'), BLADE = ['#3f7436', '#8fc665'].map(rgb), WAVE = rgb('#6db4c8');

// Ruido periódico precalculado: bordes orgánicos y textura sin coste por chunk.
const P = 128, JX = new Int8Array(P * P), JY = new Int8Array(P * P), TEX = new Uint8Array(P * P);
function periodic(seed: number, x: number, y: number, cell: number) {
  const n = P / cell, a = Math.floor(x / cell), b = Math.floor(y / cell), s = (t: number) => t * t * (3 - 2 * t), u = s((x % cell) / cell), v = s((y % cell) / cell);
  const h = (i: number, j: number) => hash2(seed, i % n, j % n);
  return (h(a, b) * (1 - u) + h(a + 1, b) * u) * (1 - v) + (h(a, b + 1) * (1 - u) + h(a + 1, b + 1) * u) * v;
}
for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
  const i = y * P + x;
  JX[i] = Math.round((periodic(1, x, y, 16) - 0.5) * 24 + (periodic(3, x, y, 4) - 0.5) * 7);
  JY[i] = Math.round((periodic(2, x, y, 16) - 0.5) * 24 + (periodic(4, x, y, 4) - 0.5) * 7);
  const q = periodic(5, x, y, 32) * 0.45 + periodic(6, x, y, 8) * 0.35 + hash2(7, x >> 1, y >> 1) * 0.2;
  TEX[i] = q < 0.38 ? 0 : q < 0.52 ? 1 : q < 0.64 ? 2 : 3;
}

const sprites: Record<string, Px[]> = {};
function tree(v: number): Px {
  const p = new Px(44, 52), k = v === 2 ? ['#234a36', '#2f6142', '#3d7a4c', '#55955a', '#7bb56d'] : v === 1 ? ['#33602f', '#447a38', '#5a9443', '#78ae52', '#a0c96a'] : ['#2a5532', '#386d3b', '#4b8745', '#669f50', '#8fbf66'];
  p.r(19, 36, 6, 13, PAL.wood[1]).r(19, 36, 2, 13, PAL.wood[3]).r(17, 47, 10, 2, PAL.wood[0]);
  if (v === 2) for (let i = 0; i < 4; i++) for (let j = 0; j < 13; j++) { const w = 6 + i * 4 + j * 1.05; p.r(22 - w / 2, 2 + i * 8 + j, w, 1, j > 10 ? k[0] : k[2]).r(22 - w / 2, 2 + i * 8 + j, w * 0.35, 1, j > 10 ? k[1] : k[3]); if (j % 3 === 0) p.p(22 - w / 2 + 3, 2 + i * 8 + j, k[4]); }
  else {
    const L: [number, number, number][] = v ? [[14, 26, 11], [30, 26, 11], [22, 15, 12], [22, 28, 11]] : [[13, 22, 11], [30, 21, 12], [21, 12, 11], [22, 28, 12]];
    for (const [x, y, r] of L) p.disc(x, y, r, k[0]);
    for (const [x, y, r] of L) p.disc(x, y - 1, r - 1, (a, b, d) => { const l = (-a * 0.8 - b) / r + (hash2(v + 9, (x + a) >> 1, (y + b) >> 1) - 0.5) * 0.8; return d > r - 2 && l < 0 ? null : k[l > 0.85 ? 4 : l > 0.3 ? 3 : l > -0.35 ? 2 : 1]; });
  }
  return p.outline('#1c3322');
}
function rock(v: number): Px {
  const p = new Px(32, 28);
  p.ball(12 + v * 2, 15, 9 + v, PAL.stone).ball(23, 19, 6, PAL.stone).r(9, 9, 5, 2, PAL.moss[3]).r(20, 14, 4, 1, PAL.moss[3]);
  return p.outline('#2a2f2c');
}
function ore(k: readonly string[], v: number, base: readonly string[] = PAL.stone): Px {
  const p = new Px(32, 32);
  p.disc(16, 17, 14, (x, y, d) => (d > 11 && hash2(v, x, y) > 0.45 ? null : hash2(v + 1, x >> 1, y >> 1) > 0.5 ? '#6f6148' : '#7b6c50'));
  const s = [[9, 11, 5], [21, 9, 5], [15, 20, 6], [25, 21, 4], [6, 23, 4]];
  for (const [x, y, r] of s) { const a = x + Math.round((hash2(v, x, 1) - 0.5) * 5), b = y + Math.round((hash2(v, y, 2) - 0.5) * 4); p.disc(a, b, r + 1, '#33302b').ball(a, b, r, base); p.r(a - 2, b - 2, 3, 3, k[3]).p(a - 2, b - 2, k[4]).r(a + 1, b + 1, 2, 2, k[2]).p(a + 2, b - 2, k[4]); }
  return p;
}
function arcane(v: number): Px {
  const p = new Px(32, 36);
  p.disc(16, 24, 11, (x, y, d) => (d > 8 && hash2(v, x, y) > 0.5 ? null : '#5a4a78'));
  p.crystal(9 + v, 28, 7, 17).crystal(23, 30, 7, 14 + v * 2).crystal(16, 32, 9, 26 - v * 3);
  return p.outline('#241640');
}
function ruin(): Px {
  const p = new Px(40, 48), S = PAL.stone;
  p.r(3, 38, 34, 7, S[2]).r(3, 38, 34, 1, S[4]).r(3, 44, 34, 1, S[0]).r(6, 33, 28, 5, S[3]);
  p.box(8, 12, 7, 22, S, 3).r(6, 9, 11, 4, S[4]).box(25, 20, 7, 14, S, 3).p(27, 19, S[3]).r(18, 29, 5, 5, S[1]);
  p.r(9, 15, 2, 4, PAL.moss[3]).r(26, 28, 5, 2, PAL.moss[3]).r(12, 40, 9, 2, PAL.moss[2]).crystal(20, 33, 6, 13).rune(10, 22, 2, PAL.arcane[4]).rune(27, 24, 4, PAL.arcane[4]);
  return p.outline();
}
function small(v: number, bush: boolean): Px {
  const p = new Px(20, 18);
  if (bush) { p.disc(7, 10, 6, PAL.moss[1]).disc(13, 11, 5, PAL.moss[1]).disc(7, 9, 5, PAL.moss[2]).disc(12, 10, 4, PAL.moss[3]).p(6, 7, PAL.moss[4]).p(12, 9, PAL.moss[4]); if (v) p.r(5, 10, 2, 2, PAL.red[3]).r(11, 12, 2, 2, PAL.red[3]).r(9, 7, 2, 2, PAL.red[3]); return p.outline('#1c3322'); }
  const c = [['#f4e27a', '#ffffff'], ['#e98fa8', '#fff0c0'], ['#b9a2f0', '#ffe9a0']][v];
  for (const [x, y] of [[4, 5], [12, 3], [8, 11], [15, 12]]) p.r(x, y + 2, 1, 4, '#3f7436').r(x - 1, y, 3, 1, c[0]).r(x, y - 1, 1, 3, c[0]).p(x, y, c[1]);
  return p;
}
export function initTerrainArt() {
  sprites.tree = [0, 1, 2].map(tree); sprites.rock = [0, 1, 2].map(rock);
  sprites.iron = [1, 2, 3].map(v => ore(['', '', '#8e3f2c', '#c4603f', '#f0a07c'], v, ['#453b3c', '#5e5152', '#7a6a69', '#988683', '#b9a7a0'])); sprites.copper = [4, 5, 6].map(v => ore(['', '', '#f0a13e', '#2fa78a', '#7fe0c0'], v, ['#5c3a1c', '#87562a', '#b3763a', '#d0975a', '#ecc089']));
  sprites.coal = [7, 8, 9].map(v => ore(['', '', '#15161b', '#22242c', '#6d7482'], v, ['#1b1d24', '#2a2d37', '#3a3e4a', '#525866', '#737b8a']));
  sprites.arcane = [0, 1, 2].map(arcane); sprites.ruin = [ruin()];
  sprites.flower = [0, 1, 2].map(v => small(v, false)); sprites.bush = [0, 1].map(v => small(v, true));
}
const NAMES: Record<number, string> = { [Feat.Tree]: 'tree', [Feat.Rock]: 'rock', [Feat.Iron]: 'iron', [Feat.Copper]: 'copper', [Feat.Coal]: 'coal', [Feat.Arcane]: 'arcane', [Feat.Ruin]: 'ruin', [Feat.Flower]: 'flower', [Feat.Bush]: 'bush' };

const types = new Uint8Array(SZ * SZ);
/** Pinta un chunk completo (512×512). Los bordes entre terrenos se deforman con ruido para que no se vea la cuadrícula. */
export function bakeChunk(w: World, cx: number, cy: number, ctx: CanvasRenderingContext2D) {
  const ox = cx * CHUNK, oy = cy * CHUNK, g = CHUNK + 4, tiles = new Uint8Array(g * g);
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) tiles[j * g + i] = w.terrain(ox + i - 2, oy + j - 2);
  const bx = ((ox * T) % P + P) % P, by = ((oy * T) % P + P) % P;
  for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
    const n = (((y - PAD + by + P) % P) * P) + ((x - PAD + bx + P) % P);
    types[y * SZ + x] = tiles[((y - PAD + JY[n] + 64) >> 5) * g + ((x - PAD + JX[n] + 64) >> 5)];
  }
  const im = ctx.createImageData(N, N), out = new Uint32Array(im.data.buffer);
  const wet = (t: number) => t <= Terrain.Water;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const q = (y + PAD) * SZ + x + PAD, t = types[q], n = ((y + by) % P) * P + ((x + bx) % P);
    let c = COL[t][TEX[n]];
    const h = hash2(31, ox * T + x, oy * T + y);
    if (t === Terrain.Mountain) {
      if (types[q + SZ * 13] !== t) c = CLIFF[(hash2(5, ox * T + x, 0) * 3) | 0];
      else if (types[q - SZ * 2] !== t || types[q - 2] !== t) c = CLIFFTOP;
      else if (h > 0.985) c = CLIFF[2];
    } else if (wet(t)) {
      if (!wet(types[q - SZ * 5])) c = types[q - SZ * 5] === Terrain.Sand ? BANK2 : BANK;
      else if (!wet(types[q - SZ * 8]) || !wet(types[q + SZ * 3]) || !wet(types[q + 3]) || !wet(types[q - 3])) c = FOAM;
      else if (t === Terrain.Water && types[q + SZ * 2] === Terrain.Deep) c = COL[Terrain.Water][0];
      else if (((y + ((x >> 3) & 1) * 2) % 16 === 0) && hash2(8, (ox * T + x) >> 3, oy * T + y) > 0.72) c = WAVE;
    } else if (t !== Terrain.Sand && t !== Terrain.Dirt) {
      if (h > 0.992 || (y > 0 && hash2(31, ox * T + x, oy * T + y - 1) > 0.992) || (y > 1 && hash2(31, ox * T + x, oy * T + y - 2) > 0.995)) c = BLADE[hash2(9, x >> 2, y >> 2) > 0.5 ? 1 : 0];
    } else if (h > 0.985) c = COL[t][h > 0.993 ? 3 : 0];
    out[y * N + x] = c;
  }
  ctx.putImageData(im, 0, 0);
  for (let j = -1; j < CHUNK + 2; j++) for (let i = -1; i <= CHUNK; i++) {
    const x = ox + i, y = oy + j, f = w.feat(x, y); if (!f) continue;
    const l = sprites[NAMES[f]], h = hash2(77, x, y), s = f === Feat.Tree && w.terrain(x, y) !== Terrain.Forest ? l[h > 0.5 ? 1 : 0] : l[(h * l.length) | 0];
    const big = f === Feat.Tree || f === Feat.Flower || f === Feat.Bush, jx = Math.round((hash2(78, x, y) - 0.5) * (big ? 10 : 7)), jy = big ? -Math.round(hash2(79, x, y) * 7) : Math.round((hash2(79, x, y) - 0.5) * 7);
    const dx = Math.round(i * T + 16 - s.w / 2 + jx), dy = Math.round(j * T + 32 - s.h + jy);
    if (f === Feat.Tree || f === Feat.Rock || f === Feat.Ruin) { ctx.fillStyle = '#16301e40'; ctx.beginPath(); ctx.ellipse(i * T + 18 + jx, j * T + 28 + jy, s.w * 0.38, 6, 0, 0, 7); ctx.fill(); }
    ctx.drawImage(s.cv, dx, dy);
  }
}
