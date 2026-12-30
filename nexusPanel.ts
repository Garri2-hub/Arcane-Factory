import { BUILDING } from './buildings';
import { ITEM, ITEMS, type ItemId } from './items';
import { BRANCHES, LEVELS, PREV_LEVEL_TECHS, TECH, TECHS } from './techs';
import { entries, total } from './types';
import { earnedPerMinute } from './stats';
import { demolish } from './construction';
import { rewardOf } from './economy';
import { jobOf } from './machines';
import { deliver, deliverAll } from './nexus';
import { levelOpen, techLevel, techProgress, techsOfLevel, techStatus } from './progression';
import { dec, h, num } from './dom';
import { sfx } from './sound';
import type { UI } from './ui';

/** Todo lo del Nexo vive aquí: investigación, contribuciones y estado de cada Nexo. */
export type NexusTab = 'tech' | 'contrib' | 'nexos';
const TABS: [NexusTab, string][] = [['tech', 'Investigación'], ['contrib', 'Contribuciones'], ['nexos', 'Nexos']];
const nexusList = (ui: UI) => [...ui.app.s.ents.values()].filter(e => e.def.kind === 'nexus');

export function nexusKey(ui: UI): string {
  const s = ui.app.s, t = ui.nexusTab;
  return t + (t === 'tech' ? ui.tech + TECHS.map(q => techStatus(s, q)[0]).join('') + ui.pinned
    : t === 'contrib' ? ITEMS.map(i => (s.history[i.id] ? 1 : 0) + (s.fresh[i.id] ? 2 : 0)).join('') : nexusList(ui).map(e => e.id).join() + s.unl.buildings.has('nexo'));
}
export function nexusWindow(ui: UI) {
  const s = ui.app.s;
  return [
    h('nav.wtabs', { role: 'tablist' }, TABS.map(([id, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': id === ui.nexusTab ? 'true' : 'false', class: id === ui.nexusTab ? 'on' : '', onclick: () => { ui.nexusTab = id; ui.confirm = ''; ui.refresh(); } }, n)),
      h('span.sum', null, h('b', null, `Nivel ${techLevel(s)}`), () => `${s.techs.size} de ${TECHS.length} tecnologías`, ui.bar(() => s.techs.size / TECHS.length))),
    { tech: tree, contrib, nexos }[ui.nexusTab](ui),
  ];
}

function tree(ui: UI) {
  const s = ui.app.s, CW = 168, RH = 128, X0 = 138, Y0 = 46, cols = LEVELS.filter(l => l.ready).length;
  const pos: Record<string, [number, number]> = {};
  for (const b of BRANCHES) for (let l = 1; l <= cols; l++) TECHS.filter(t => t.branch === b.id && t.level === l).forEach((t, i, all) => { pos[t.id] = [X0 + (l - 1) * CW, Y0 + BRANCHES.indexOf(b) * RH + (all.length > 1 ? i * 60 : 30)]; });
  const W = X0 + cols * CW + 190, H = Y0 + 5 * RH + 6;
  const lines = TECHS.flatMap(t => t.pre.map(p => {
    const [ax, ay] = pos[p], [bx, by] = pos[t.id], hot = p === ui.tech || t.id === ui.tech, x1 = ax + 150, y1 = ay + 26, x2 = bx, y2 = by + 26, same = x2 < x1;
    return `<path d="${same ? `M${ax + 75} ${ay + 52}L${bx + 75} ${by}` : `M${x1} ${y1}C${x1 + 24} ${y1} ${x2 - 24} ${y2} ${x2} ${y2}`}" class="${s.techs.has(p) ? 'on' : ''} ${hot ? 'hot' : ''}"/>`;
  })).join('');
  const svg = h('div.lines'); svg.innerHTML = `<svg width="${W}" height="${H}">${lines}</svg>`;
  const t = TECH[ui.tech], st = techStatus(s, t), un = t.unlock;
  return h('div.techwrap', null,
    h('div.tree', { 'data-scroll': 'tree' }, h('div.canvas', { style: `width:${W}px;height:${H}px` },
      BRANCHES.map((b, i) => h('div.lane', { style: `top:${Y0 + i * RH}px;height:${RH}px` }, h('span', null, b.name))),
      LEVELS.filter(l => l.ready).map((l, i) => h('div', { class: 'col' + (levelOpen(s, l.n) ? ' open' : ''), style: `left:${X0 + i * CW}px` }, h('b', null, String(l.n)), l.name)),
      svg,
      TECHS.map(q => {
        const qs = techStatus(s, q), ic = q.unlock?.buildings?.[0] ?? (q.unlock?.recipes ? Object.keys(jobOf(q.unlock.recipes[0]).out)[0] : null);
        return h('button', { type: 'button', class: `node ${qs}${q.id === ui.tech ? ' cur' : ''}`, style: `left:${pos[q.id][0]}px;top:${pos[q.id][1]}px`, onclick: () => { ui.tech = q.id; ui.refresh(); } }, ic ? ui.icon(ic, 32) : h('i.gem'), h('span', null, q.name), qs === 'progress' && ui.bar(() => techProgress(s, q)));
      }),
      h('div.future', { style: `left:${X0 + cols * CW + 8}px;top:${Y0}px` }, h('b', null, 'Niveles 6 a 10'), h('p', null, 'Previstos para futuras versiones. Todavía no se pueden jugar.'), h('ol', { start: 6 }, LEVELS.filter(l => !l.ready).map(l => h('li', null, l.name)))))),
    h('aside', { 'data-scroll': 'techside' },
      h('small', null, `Nivel ${t.level} · ${BRANCHES.find(b => b.id === t.branch)!.name}`), h('h3', null, t.name), h('p', null, t.desc), ui.needs(t),
      t.pre.length > 0 && h('p', null, 'Requiere: ', t.pre.map((p, i) => [i > 0 && ', ', h('button', { type: 'button', class: 'link' + (s.techs.has(p) ? ' ok' : ''), onclick: () => { ui.tech = p; ui.refresh(); } }, TECH[p].name)])),
      !levelOpen(s, t.level) && h('p.warn', null, `Antes necesitas ${PREV_LEVEL_TECHS} tecnologías de nivel ${t.level - 1} (tienes ${techsOfLevel(s, t.level - 1)}).`),
      (un?.buildings || un?.recipes) && h('div.slots', null, un.buildings?.map(b => h('span.slot', { title: BUILDING[b].name }, ui.icon(b, 32))), un.recipes?.map(r => Object.keys(jobOf(r).out)[0]).filter((k, i, l) => l.indexOf(k) === i).map(k => h('span.slot', { title: ITEM[k as ItemId].name }, ui.icon(k, 28)))),
      st === 'done' ? h('p.ok', null, 'Investigada') : [ui.btn('Investigar', () => ui.doResearch(t), { cls: 'primary', disabled: () => techStatus(s, t) !== 'ready' }), st !== 'locked' && ui.pinned !== t.id && ui.btn('Seguir esta investigación', () => { ui.pinned = t.id; }, { cls: 'ghost' })],
      h('p.dim', null, 'Las cantidades salen del historial de contribuciones y no se gastan.')));
}

function contrib(ui: UI) {
  const s = ui.app.s, l = ITEMS.filter(i => s.history[i.id] || s.fresh[i.id]), said = (r: { n: number; cr: number }) => { if (r.n) { sfx('coin'); ui.toast(`${num(r.n)} unidades contribuidas: +${num(r.cr)} créditos`); } };
  return h('div.scroll', { 'data-scroll': 'contrib' },
    h('div.tiles', null,
      h('div.tile', null, h('b', null, () => num(total(s.history))), 'Unidades contribuidas'),
      h('div.tile', null, h('b', null, () => num(s.ledger.earned)), 'Créditos ganados'),
      h('div.tile', null, h('b', null, () => num(earnedPerMinute(s))), 'Último minuto')),
    h('p', null, 'Lo que llega por cinta a un Nexo se contribuye solo: paga una vez por unidad, suma al historial y se queda en tu inventario. Lo que recoges a mano puedes contribuirlo aquí, sin gastarlo.'),
    ui.btn(() => { const n = total(s.fresh); return n ? `Contribuir todo (${num(n)})` : 'Nada pendiente de contribuir'; }, () => said(deliverAll(s)), { cls: 'primary', disabled: () => !total(s.fresh) }),
    l.length > 0 ? h('table.contribs', null, h('thead', null, h('tr', null, ['Historial', 'Contribuido', 'Recompensa', 'Ganado', 'Sin contribuir'].map(t => h('th', null, t)))), h('tbody', null, l.map(i => h('tr', null,
      h('td', null, h('span.pname', null, ui.icon(i.id, 24), i.name)), h('td', null, h('b', null, () => num(s.history[i.id] ?? 0))), h('td', null, () => dec(rewardOf(s, i.id), 2)), h('td', null, () => num(s.ledger.income[i.id] ?? 0)),
      h('td', null, s.fresh[i.id] ? ui.btn(() => `Contribuir ${num(s.fresh[i.id] ?? 0)}`, () => said(deliver(s, i.id))) : '—'))))) : h('p.dim', null, 'Aún no has contribuido nada. Lleva una cinta hasta un lado del Nexo.'));
}

function nexos(ui: UI) {
  const a = ui.app, s = a.s, l = nexusList(ui), sides = ['derecha', 'abajo', 'izquierda', 'arriba'];
  // feeders guarda la dirección de avance de lo que entra; el lado es el contrario.
  const used = (f: number) => [0, 1, 2, 3].filter(d => f & (1 << ((d + 2) & 3)));
  return h('div.scroll', { 'data-scroll': 'nexos' },
    h('p', null, 'Todos los Nexos comparten historial, recompensas e inventario. Cada uno acepta cualquier material por sus cuatro lados.'),
    h('div.nexos', null, l.map((e, i) => h('div', { class: 'nx' + (a.sel === e ? ' cur' : '') }, ui.icon('nexo', 64),
      h('div', null, h('h3', null, i ? `Nexo ${i + 1}` : 'Nexo principal'), h('small', null, `Posición ${e.x}, ${e.y}`),
        h('p', { class: () => (e.feeders ? 'ok' : 'warn') }, () => { const u = used(e.feeders); return u.length ? `Conectado: ${u.map(d => sides[d]).join(', ')}` : 'Sin cintas conectadas'; }),
        h('p', null, () => `Recibidas aquí: ${num(e.made)} unidades`)),
      h('div.stack', null, ui.btn('Ir', () => { ui.open(null); ui.goTo(e); a.sel = null; }), l.length > 1 && ui.btn(ui.confirm === 'n' + e.id ? '¿Seguro?' : 'Derribar', () => { if (ui.confirm !== 'n' + e.id) { ui.confirm = 'n' + e.id; return; } ui.confirm = ''; if (demolish(s, e)) sfx('demolish'); }, { cls: 'danger' }))))),
    s.unl.buildings.has('nexo') ? h('div.row', null, ui.btn('Construir otro Nexo', () => ui.choose(BUILDING.nexo), { cls: 'primary' }), ui.cost(BUILDING.nexo.cost))
      : h('p.dim', null, 'Podrás construir más Nexos con la tecnología ', h('button.link', { type: 'button', onclick: () => ui.showTech(TECHS.find(t => t.unlock?.buildings?.includes('nexo'))!.id) }, TECHS.find(t => t.unlock?.buildings?.includes('nexo'))!.name), '.'),
    entries(s.history).length === 0 && h('p.dim', null, 'Todavía no ha llegado nada a ningún Nexo.'));
}
