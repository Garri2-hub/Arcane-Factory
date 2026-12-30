import type { ItemId } from './items';
import { PAL, Px, type Ramp } from './art-px';

const N = 14;
const lump = (k: Ramp, spots?: Ramp) => (p: Px) => {
  p.disc(6.5, 7.5, 5, (x, y) => k[y < -2 ? 4 : x + y < -1 ? 3 : x + y < 4 ? 2 : 1]);
  p.r(3, 5, 2, 1, k[4]);
  if (spots) for (const [x, y] of [[4, 6], [8, 4], [9, 8], [5, 10], [7, 7]]) p.r(x, y, 2, 2, spots[3]).p(x, y, spots[4]).p(x + 1, y + 1, spots[1]);
};
const ingot = (k: Ramp) => (p: Px) => {
  p.r(3, 4, 8, 3, k[4]).r(2, 7, 10, 4, k[2]).r(2, 7, 10, 1, k[3]).r(2, 10, 10, 1, k[1]).r(4, 5, 5, 1, k[3]);
};
const gem = (k: Ramp, w = 6, h = 12) => (p: Px) => { p.crystal(6, 13, w, h, k); };

const DRAW: Record<ItemId, (p: Px) => void> = {
  madera: p => { p.r(1, 5, 9, 5, PAL.wood[2]).r(1, 5, 9, 1, PAL.wood[3]).r(1, 9, 9, 1, PAL.wood[0]).r(3, 7, 4, 1, PAL.wood[1]).disc(10, 7, 2.4, PAL.wood[4]).disc(10, 7, 1, PAL.wood[2]); },
  piedra: lump(PAL.stone),
  mineral_hierro: lump(['#4a3a38', '#6b5450', '#8a6f68', '#a98b80', '#c9ad9e'], PAL.metal),
  mineral_cobre: lump(['#3c4a44', '#536459', '#6e8072', '#8d9f8b', '#b0bfa6'], PAL.copper),
  carbon: p => { lump(['#121318', '#1f2129', '#30333e', '#484d5a', '#6d7482'])(p); p.r(5, 5, 2, 1, '#9aa3b0').p(9, 8, '#7d8593'); },
  arena: p => { for (let j = 0; j < 8; j++) p.r(6 - j * 0.65, 4 + j, 2 + j * 1.3, 1, j < 3 ? '#f3dfa0' : j < 6 ? '#dfc27c' : '#bd9a58'); p.p(5, 8, '#fff3c4').p(8, 9, '#a88546').p(4, 10, '#a88546'); },
  cristal_arcano: p => { p.crystal(4, 12, 4, 8).crystal(9, 13, 6, 11); },
  tablon: p => { for (let i = 0; i < 3; i++) p.r(1 + i, 3 + i * 3, 10, 3, PAL.wood[3]).r(1 + i, 3 + i * 3, 10, 1, PAL.wood[4]).r(1 + i, 5 + i * 3, 10, 1, PAL.wood[1]).p(3 + i, 4 + i * 3, PAL.wood[1]); },
  bloque: p => { p.r(2, 3, 10, 4, PAL.stone[4]).r(2, 7, 10, 5, PAL.stone[2]).r(2, 7, 10, 1, PAL.stone[3]).r(11, 7, 1, 5, PAL.stone[1]).r(4, 9, 3, 1, PAL.stone[1]).r(4, 4, 4, 1, PAL.stone[3]); },
  carbon_vegetal: p => { p.r(2, 3, 4, 9, '#26232a').r(6, 5, 4, 8, '#35313a').r(9, 2, 3, 8, '#26232a').r(2, 3, 1, 9, '#524c58').r(6, 5, 1, 8, '#645d6a').p(8, 8, PAL.fire[2]).p(3, 9, PAL.fire[1]).p(10, 6, PAL.fire[2]); },
  lingote_hierro: ingot(PAL.metal),
  lingote_cobre: ingot(PAL.copper),
  vidrio: p => { p.r(2, 2, 10, 10, '#a9dfe0').r(3, 3, 8, 8, '#cdf3ee').r(4, 4, 1, 5, '#ffffff').r(5, 4, 3, 1, '#ffffff').r(9, 7, 1, 3, '#7fc3cb').r(2, 11, 10, 1, '#6fb0bd'); },
  ladrillo: p => { p.r(1, 7, 8, 5, PAL.brick[2]).r(1, 7, 8, 1, PAL.brick[4]).r(5, 3, 8, 4, PAL.brick[3]).r(5, 3, 8, 1, PAL.brick[4]).r(9, 7, 4, 1, PAL.brick[0]).r(1, 11, 8, 1, PAL.brick[1]); },
  engranaje: p => { p.gear(6, 6, 4.6, 0.1, PAL.metal, 8); },
  placa: p => { p.r(2, 2, 10, 10, PAL.metal[3]).r(2, 2, 10, 1, PAL.metal[4]).r(2, 2, 1, 10, PAL.metal[4]).r(2, 11, 10, 1, PAL.metal[1]).r(11, 3, 1, 9, PAL.metal[2]).p(4, 4, PAL.metal[0]).p(9, 4, PAL.metal[0]).p(4, 9, PAL.metal[0]).p(9, 9, PAL.metal[0]); },
  eje: p => { for (let i = 0; i < 9; i++) p.r(2 + i, 9 - i, 3, 3, PAL.metal[2]).p(2 + i, 9 - i, PAL.metal[4]); p.r(1, 9, 4, 4, PAL.copper[3]).p(2, 10, PAL.ink).r(9, 1, 4, 4, PAL.copper[3]).p(11, 2, PAL.ink); },
  bobina: p => { p.r(3, 2, 8, 2, PAL.wood[3]).r(3, 11, 8, 2, PAL.wood[2]); for (let i = 0; i < 7; i++) p.r(4, 4 + i, 6, 1, i % 2 ? PAL.copper[2] : PAL.copper[4]); },
  clavo: p => { for (const [x, y] of [[3, 2], [7, 4], [10, 1]]) p.r(x - 1, y, 3, 1, PAL.metal[4]).r(x, y + 1, 1, 7, PAL.metal[3]).p(x, y + 8, PAL.metal[1]); },
  herramienta: p => { for (let i = 0; i < 8; i++) p.r(2 + i, 11 - i, 2, 2, PAL.wood[3]); p.r(6, 1, 6, 3, PAL.metal[3]).r(10, 3, 3, 4, PAL.metal[3]).r(6, 1, 6, 1, PAL.metal[4]).p(12, 6, PAL.metal[1]); },
  componente: p => { p.box(2, 4, 10, 8, PAL.metal).gear(7, 7, 3, 0, PAL.copper, 6).r(3, 2, 2, 2, PAL.copper[3]).r(9, 2, 2, 2, PAL.copper[3]); },
  viga: p => { for (let i = 0; i < 10; i++) p.r(1 + i, 9 - i * 0.7, 2, 4, i % 4 === 1 ? PAL.metal[3] : PAL.wood[2]).p(1 + i, 9 - i * 0.7, PAL.wood[4]).p(2 + i, 12 - i * 0.7, PAL.wood[0]); },
  escudo: p => { for (let j = 0; j < 11; j++) { const w = j < 6 ? 10 : 10 - (j - 5) * 1.8; p.r(6.5 - w / 2, 2 + j, w, 1, PAL.red[2]); } p.r(2, 2, 9, 1, PAL.metal[4]).r(6, 2, 2, 10, PAL.metal[3]).r(2, 5, 9, 2, PAL.metal[3]).p(3, 3, PAL.red[4]); },
  nucleo_mecanico: p => { p.disc(6, 6, 5.4, PAL.metal[1]).gear(6, 6, 4, 0, PAL.metal, 8).disc(6, 6, 2, PAL.fire[2]).p(6, 6, PAL.fire[4]).p(5, 5, PAL.fire[4]); },
  hierro_runico: p => { ingot(['#282a4a', '#3f4372', '#5f64a0', '#8a90c8', '#bcc2ec'])(p); p.r(4, 8, 1, 2, PAL.arcane[4]).r(6, 8, 2, 1, PAL.arcane[4]).p(7, 9, PAL.arcane[4]).r(9, 8, 1, 2, PAL.arcane[4]); },
  componente_grabado: p => { p.box(2, 3, 10, 9, PAL.dark).rune(5, 6, 0, PAL.arcane[4]).p(3, 4, PAL.copper[3]).p(10, 4, PAL.copper[3]).p(3, 10, PAL.copper[3]).p(10, 10, PAL.copper[3]); },
  mecanismo_encantado: p => { p.gear(6, 6, 5, 0, PAL.copper, 8).disc(6, 6, 2.5, PAL.arcane[1]).crystal(6, 9, 4, 6); },
  esencia: p => { p.r(5, 1, 4, 2, PAL.wood[3]).r(5, 3, 4, 2, '#cdeef0').disc(6.5, 8.5, 4.4, (_x, y) => (y < -1.5 ? '#cdeef0' : PAL.arcane[y > 1.5 ? 2 : 3])).r(4, 7, 5, 1, PAL.arcane[4]).p(4, 6, '#ffffff'); },
  cristal_refinado: gem(['#4a2a96', '#7a4fe0', '#a985ff', '#d4bfff', '#ffffff'], 8, 12),
  compuesto_alquimico: p => { p.r(5, 1, 4, 2, PAL.metal[3]).r(5, 3, 3, 2, '#cdeef0'); for (let j = 0; j < 7; j++) p.r(5 - j * 0.6, 5 + j, 4 + j * 1.2, 1, j < 2 ? '#cdeef0' : PAL.teal[j < 5 ? 3 : 2]); p.p(6, 9, PAL.teal[4]).p(8, 8, PAL.teal[4]).p(5, 10, PAL.teal[4]); },
  nucleo_arcano: p => { p.disc(6, 6, 5.6, PAL.gold[2]).disc(6, 6, 4.4, PAL.arcane[0]).disc(6, 6, 3.4, PAL.arcane[2]).disc(5.6, 5.6, 2, PAL.arcane[4]).p(5, 5, '#ffffff').p(6, 0, PAL.gold[4]).p(0, 6, PAL.gold[4]).p(12, 6, PAL.gold[1]).p(6, 12, PAL.gold[1]); },
};
export function drawItem(id: ItemId): Px { const p = new Px(N, N); DRAW[id](p); return p.outline(); }
