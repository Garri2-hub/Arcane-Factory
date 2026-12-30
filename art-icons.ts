import { PAL, Px } from './art-px';

/** Los tres iconos fijos de la interfaz, en tira horizontal de 4 fotogramas de 28×28. */
export type HudIcon = 'construir' | 'nexo' | 'estadisticas';
export const HUD_FRAMES = 4, HUD_SIZE = 28;

/** Placa octogonal de piedra oscura con cerco de latón: el marco común de los tres. */
function plate(p: Px, ox: number) {
  const n = HUD_SIZE, cut = 6, g = PAL.gold;
  const depth = (x: number, y: number) => Math.min(x, y, n - 1 - x, n - 1 - y, x + y - cut, n - 1 - x + y - cut, x + n - 1 - y - cut, 2 * (n - 1) - x - y - cut);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = depth(x, y), lit = x + y < n;
    if (d < 0) continue;
    p.p(ox + x, y, d < 1 ? PAL.ink : d < 2 ? (lit ? g[3] : g[1]) : d < 3 ? (lit ? g[2] : g[0]) : d < 4 ? '#131d18' : (x * 7 + y * 13) % 11 === 0 ? '#2c4136' : '#24362d');
  }
}
const spark = (p: Px, x: number, y: number, r: number, c: string) => p.r(x - r, y, r * 2 + 1, 1, c).r(x, y - r, 1, r * 2 + 1, c).p(x, y, '#ffffff');

/** Mazo que golpea un sillar. */
function build(p: Px, ox: number, f: number) {
  p.bricks(ox + 7, 17, 14, 6, PAL.brick, 7, 3).r(ox + 7, 17, 14, 1, PAL.brick[4]).r(ox + 6, 23, 16, 1, PAL.ink);
  const y = [0, -2, -1, 2][f];
  for (let i = 0; i < 9; i++) p.r(ox + 13 + i, 12 + y - i, 2, 2, i & 1 ? PAL.wood[3] : PAL.wood[2]); // mango
  for (let i = 0; i < 7; i++) p.r(ox + 7 + i, 9 + y + i - 2, 5, 3, PAL.metal[i < 2 ? 4 : i < 5 ? 3 : 2]);
  for (let i = 0; i < 7; i++) p.p(ox + 7 + i, 12 + y + i - 2, PAL.metal[1]);
  if (f === 3) { p.p(ox + 6, 15, PAL.fire[3]).p(ox + 5, 13, PAL.fire[4]).p(ox + 18, 15, PAL.fire[3]).p(ox + 20, 14, PAL.fire[4]); }
}
/** Cristal arcano sobre su pedestal rúnico. */
function nexus(p: Px, ox: number, f: number) {
  const k = PAL.arcane;
  p.r(ox + 7, 20, 14, 3, PAL.stone[2]).r(ox + 7, 20, 14, 1, PAL.stone[4]).r(ox + 6, 23, 16, 1, PAL.ink);
  for (const i of [0, 1, 2]) p.r(ox + 9 + i * 4, 21, 2, 1, f === i + 1 ? k[4] : k[2]);
  p.crystal(ox + 8, 20, 4, 7, k, 0).crystal(ox + 20, 20, 4, 8, k, 0).crystal(ox + 14, 21 - [0, 1, 1, 0][f], 8, 17, k, f === 2 ? 1 : 0);
  if (f) spark(p, ox + [0, 19, 9, 17][f], [0, 8, 7, 5][f], 1, k[4]);
}
/** Libro de cuentas con barras de latón y un engranaje que gira. */
function stats(p: Px, ox: number, f: number) {
  const paper = '#e6d6ad', shade = '#c4ae7e';
  p.r(ox + 5, 9, 18, 14, PAL.wood[1]).r(ox + 5, 22, 18, 1, PAL.wood[0]).r(ox + 6, 8, 8, 13, paper).r(ox + 14, 8, 8, 13, paper).r(ox + 13, 8, 2, 13, shade).r(ox + 6, 20, 16, 1, shade);
  [[4, 6, 9], [5, 7, 8], [6, 9, 10], [4, 8, 11]][f].forEach((h, i) => { const x = ox + 7 + i * 2 + (i > 1 ? 0 : 0); p.r(x, 20 - h, 1, h, PAL.copper[1 + (i & 1)]); });
  for (const y of [15, 17, 19]) p.r(ox + 16, y, 5, 1, PAL.wood[3]);
  p.gear(ox + 18, 10, 4, f / 4, PAL.copper, 6);
}
export function drawHudIcon(id: HudIcon): Px {
  const p = new Px(HUD_SIZE * HUD_FRAMES, HUD_SIZE), art = { construir: build, nexo: nexus, estadisticas: stats }[id];
  for (let f = 0; f < HUD_FRAMES; f++) { plate(p, f * HUD_SIZE); art(p, f * HUD_SIZE, f); }
  return p;
}

const from = (rows: string[], pal: Record<string, string>) => { const p = new Px(rows[0].length + 2, rows.length + 2); rows.forEach((r, y) => [...r].forEach((c, x) => pal[c] && p.p(x + 1, y + 1, pal[c]))); return p.outline(); };
const G = { a: PAL.gold[4], b: PAL.gold[3], c: PAL.gold[2], d: PAL.gold[1], m: PAL.metal[4], n: PAL.metal[3], o: PAL.metal[2], w: PAL.wood[3], v: PAL.wood[2], r: PAL.red[3], s: PAL.red[2], g: PAL.moss[4], i: PAL.ink };
/** Símbolos pequeños de botones, con la misma paleta que los sprites. */
export const GLYPHS: Record<string, () => Px> = {
  moneda: () => from(['..bbbb..', '.baaaac.', 'baacaacc', 'baaccacc', 'baaccacc', 'baacaacc', '.bccccd.', '..dddd..'], G),
  candado: () => from(['..nnnn..', '.n....n.', '.n....n.', 'bbbbbbbb', 'baaccccd', 'bacddccd', 'bacddccd', 'cdddddd.'], G),
  ajustes: () => from(['...nn...', '.n.nn.n.', '..mmmm..', 'nnm..mnn', 'nnm..mnn', '..mmmm..', '.n.nn.n.', '...nn...'], G),
  derribar: () => from(['.mmmmn..', 'mn...wn.', 'n...wv.n', '...wv..n', '..wv...o', '.wv.....', 'wv......', 'v.......'], G),
  girar: () => from(['..bbbb.b', '.b....bb', 'b....bbb', 'b.......', 'b......c', 'b......c', '.c....c.', '..cccc..'], G),
  esquina: () => from(['bbbbbb..', 'bbbbbb..', 'bb......', 'bb......', 'bb......', 'bb...c..', '..cccccc', '.....c..'], G),
  cancelar: () => from(['rr....rr', 'rrr..rrr', '.rrrrrr.', '..rrrr..', '..ssss..', '.ssssss.', 'sss..sss', 'ss....ss'], G),
  mejora: () => from(['...bb...', '..baab..', '.baaaab.', 'baaaaaab', '...cc...', '...cc...', '...cc...', '...dd...'], G),
  estrella: () => from(['...bb...', '...ab...', 'bbbaabbb', '.baaaac.', '..baac..', '.baaaac.', '.bac.bc.', 'bc....cc'], G),
  repetir: () => from(['bbbb....', 'b..b....', 'b.cccc..', 'bbc..c..', '..c.dddd', '..ccd..d', '....d..d', '....dddd'], G),
  colocar: () => from(['.......g', '......gg', '.....gg.', 'g...gg..', 'gg.gg...', '.ggg....', '..g.....', '........'], G),
};
