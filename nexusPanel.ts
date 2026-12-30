import { BUILDING } from './buildings';
import { ITEMS } from './items';
import { TECHS } from './techs';
import { entries, total } from './types';
import { earnedPerMinute } from './stats';
import { demolish } from './construction';
import { rewardOf } from './economy';
import { deliver, deliverAll } from './nexus';
import { techLevel } from './progression';
import { techTree } from './techTree';
import { dec, h, num } from './dom';
import { sfx } from './sound';
import type { UI } from './ui';

/** Todo lo del Nexo vive aquí: investigación, contribuciones y estado de cada Nexo. */
export type NexusTab = 'tech' | 'contrib' | 'nexos';
const TABS: [NexusTab, string][] = [['tech', 'Investigación'], ['contrib', 'Contribuciones'], ['nexos', 'Nexos']];
const nexusList = (ui: UI) => [...ui.app.s.ents.values()].filter(e => e.def.kind === 'nexus');

export function nexusKey(ui: UI): string {
  const s = ui.app.s, t = ui.nexusTab;
  return t + (t === 'tech' ? ''
    : t === 'contrib' ? ITEMS.map(i => (s.history[i.id] ? 1 : 0) + (s.fresh[i.id] ? 2 : 0)).join('') : nexusList(ui).map(e => e.id).join() + s.unl.buildings.has('nexo'));
}
/** Progreso general, en la cabecera de la ventana. */
export const nexusSum = (ui: UI) => { const s = ui.app.s; return h('span.sum', null, h('b', null, () => `Nivel ${techLevel(s)}`), h('span', null, () => `${s.techs.size} de ${TECHS.length}`), ui.bar(() => s.techs.size / TECHS.length)); };
export function nexusWindow(ui: UI) {
  return [
    h('nav.wtabs', { role: 'tablist' }, TABS.map(([id, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': id === ui.nexusTab ? 'true' : 'false', class: id === ui.nexusTab ? 'on' : '', onclick: () => { ui.nexusTab = id; ui.confirm = ''; ui.refresh(); } }, n))),
    { tech: techTree, contrib, nexos }[ui.nexusTab](ui),
  ];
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
      h('td', null, s.fresh[i.id] ? h('button', { type: 'button', 'aria-label': `Contribuir ${i.name}`, onclick: () => { said(deliver(s, i.id)); ui.refresh(); } }, h('span.lbl', null, 'Contribuir '), () => num(s.fresh[i.id] ?? 0)) : '—'))))) : h('p.dim', null, 'Aún no has contribuido nada. Lleva una cinta hasta un lado del Nexo.'));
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
