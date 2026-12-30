import { BUILDINGS } from './buildings';
import { ITEMS, type Stock } from './items';
import { TECHS } from './techs';
import { entries, HISTORY_MIN, total, TPS, type MachineState, type Spend } from './types';
import { earnedPerMinute, perMinute } from './stats';
import { minute } from './economy';
import { techLevel } from './progression';
import { dec, dur, h, num } from './dom';
import type { UI } from './ui';

/** Todos los datos de la partida en un solo sitio. */
export type StatsTab = 'prod' | 'inv' | 'fab' | 'eco' | 'gen';
const TABS: [StatsTab, string][] = [['prod', 'Producción'], ['inv', 'Inventario'], ['fab', 'Fábricas'], ['eco', 'Economía'], ['gen', 'General']];
export const STATE: Record<MachineState, string> = { working: 'Produciendo', waiting: 'Esperando materiales', blocked: 'Salida bloqueada', nopower: 'Sin energía', stopped: 'Detenida', norecipe: 'Sin receta' };
const SPENT: Record<Spend, string> = { construccion: 'Construcción', mejoras: 'Mejoras', investigacion: 'Investigación' };

const machines = (ui: UI) => [...ui.app.s.ents.values()].filter(e => e.def.recipes);
/** Material repartido por el mundo, fuera del inventario. */
function placed(ui: UI): { store: Stock; work: Stock } {
  const r = { store: {} as Stock, work: {} as Stock }, put = (t: Stock, s: Stock) => { for (const [k, n] of entries(s)) t[k] = (t[k] ?? 0) + n; };
  for (const e of ui.app.s.ents.values()) {
    if (e.def.kind === 'store') put(r.store, e.out); else { put(r.work, e.inv); put(r.work, e.out); }
    for (const i of e.items) r.work[i.k] = (r.work[i.k] ?? 0) + 1;
  }
  return r;
}
const seen = (ui: UI, t: StatsTab) => { const s = ui.app.s, l = s.ledger; return ITEMS.filter(i => (t === 'eco' ? l.income[i.id] : t === 'inv' ? s.inventory[i.id] || l.produced[i.id] : l.produced[i.id] || l.consumed[i.id])); };

export function statsKey(ui: UI): string {
  const s = ui.app.s, t = ui.statsTab;
  if (t === 'eco') minute(s);
  return t + (t === 'fab' ? [...new Set(machines(ui).map(e => e.def.id))].join() : t === 'gen' ? '' : seen(ui, t).map(i => i.id).join()) + (t === 'eco' ? s.ledger.histEnd : '');
}
export function statsWindow(ui: UI) {
  return [
    h('nav.wtabs', { role: 'tablist' }, TABS.map(([id, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': id === ui.statsTab ? 'true' : 'false', class: id === ui.statsTab ? 'on' : '', onclick: () => { ui.statsTab = id; ui.hideTip(); ui.refresh(); } }, n))),
    h('div.scroll', { 'data-scroll': 'st-' + ui.statsTab }, { prod, inv, fab, eco, gen }[ui.statsTab](ui)),
  ];
}
const tile = (v: () => string, t: string, cls = '') => h('div', { class: 'tile ' + cls }, h('b', null, v), t);
const table = (cls: string, head: string[], rows: HTMLElement[]) => h('table.' + cls, null, h('thead', null, h('tr', null, head.map(t => h('th', null, t)))), h('tbody', null, rows));
const name = (ui: UI, id: string, n: string) => h('td', null, h('span.pname', null, ui.icon(id, 24), n));

function prod(ui: UI) {
  const s = ui.app.s, l = seen(ui, 'prod'), sum = (w: 'made' | 'used') => l.reduce((a, i) => a + perMinute(s, w, i.id), 0);
  const mx = () => Math.max(1, ...l.map(i => Math.max(perMinute(s, 'made', i.id), perMinute(s, 'used', i.id))));
  return [
    h('div.tiles', null, tile(() => num(total(s.ledger.produced)), 'Producción total'), tile(() => num(sum('made')), 'Producido por minuto'), tile(() => num(total(s.ledger.consumed)), 'Consumo total'), tile(() => num(sum('used')), 'Consumido por minuto')),
    l.length ? table('rates', ['Material', 'Producido/min', 'Consumido/min', 'Balance', 'Total producido', 'Total consumido'], l.map(({ id: k, name: n }) => h('tr', null, name(ui, k, n),
      h('td', null, () => dec(perMinute(s, 'made', k), 0), ui.bar(() => perMinute(s, 'made', k) / mx())), h('td', null, () => dec(perMinute(s, 'used', k), 0), ui.bar(() => perMinute(s, 'used', k) / mx(), 'used')),
      h('td', null, () => { const b = perMinute(s, 'made', k) - perMinute(s, 'used', k); return (b > 0 ? '+' : '') + dec(b, 0); }), h('td', null, () => num(s.ledger.produced[k] ?? 0)), h('td', null, () => num(s.ledger.consumed[k] ?? 0))))) : h('p.dim', null, 'Todavía no se ha producido nada.'),
  ];
}
function inv(ui: UI) {
  const s = ui.app.s, l = seen(ui, 'inv');
  let at = 0, r = placed(ui); const P = () => { if (performance.now() - at > 900) { at = performance.now(); r = placed(ui); } return r; };
  return [
    h('div.tiles', null, tile(() => num(total(s.inventory)), 'En el inventario'), tile(() => num(total(P().store)), 'En almacenes'), tile(() => num(total(P().work)), 'En máquinas y cintas'), tile(() => num(total(s.fresh)), 'Sin contribuir')),
    h('p', null, 'El inventario paga construcciones y mejoras y rellena máquinas. Contribuir al Nexo no lo gasta.'),
    l.length ? table('invs', ['Material', 'Inventario', 'Sin contribuir', 'Almacenes', 'Máquinas y cintas'], l.map(i => h('tr', null, name(ui, i.id, i.name), h('td', null, h('b', null, () => num(s.inventory[i.id] ?? 0))), h('td', null, () => num(s.fresh[i.id] ?? 0)), h('td', null, () => num(P().store[i.id] ?? 0)), h('td', null, () => num(P().work[i.id] ?? 0))))) : h('p.dim', null, 'Vacío.'),
  ];
}
function fab(ui: UI) {
  const go = (f: (e: ReturnType<typeof machines>[number]) => boolean) => { const m = machines(ui).filter(f); if (m.length) { ui.goTo(m[(m.indexOf(ui.app.sel!) + 1) % m.length]); ui.open(null); ui.refresh(); } };
  const n = (f: (e: ReturnType<typeof machines>[number]) => boolean) => machines(ui).filter(f).length, on = (e: { state: MachineState }) => e.state === 'working';
  const defs = BUILDINGS.filter(b => b.recipes && machines(ui).some(e => e.def === b));
  return [
    h('div.tiles', null, tile(() => num(n(on)), 'Activas', 'working'), tile(() => num(n(e => !on(e))), 'Paradas', 'blocked'), tile(() => { const t = machines(ui).length; return t ? Math.round((n(on) / t) * 100) + ' %' : '0 %'; }, 'En marcha')),
    h('h4', null, 'Por estado'), h('div.tiles', null, (['working', 'waiting', 'blocked', 'stopped', 'norecipe'] as MachineState[]).map(st => h('button', { type: 'button', class: 'tile ' + st, title: 'Ir a la siguiente', disabled: () => !n(e => e.state === st), onclick: () => go(e => e.state === st) }, h('b', null, () => num(n(e => e.state === st))), STATE[st]))),
    defs.length ? table('fabs', ['Edificio', 'Activas', 'Paradas', 'Unidades hechas', ''], defs.map(b => h('tr', null, name(ui, b.id, b.name), h('td', null, () => num(n(e => e.def === b && on(e)))), h('td', null, () => num(n(e => e.def === b && !on(e)))), h('td', null, () => num(machines(ui).reduce((a, e) => a + (e.def === b ? e.made : 0), 0))),
      h('td', null, ui.btn('Ver paradas', () => go(e => e.def === b && !on(e)), { disabled: () => !n(e => e.def === b && !on(e)) }))))) : h('p.dim', null, 'Aún no tienes máquinas ni extractores.'),
  ];
}
function eco(ui: UI) {
  const s = ui.app.s, l = s.ledger, prods = seen(ui, 'eco').sort((a, b) => (l.income[b.id] ?? 0) - (l.income[a.id] ?? 0)), H = l.history, top = () => Math.max(1, ...H.map(x => x[0])), spent = () => Object.values(l.spent).reduce((a, b) => a + b, 0);
  const ago = (i: number) => (i === H.length - 1 ? 'Este minuto' : `Hace ${H.length - 1 - i} min`);
  return [
    h('div.tiles', null, tile(() => num(s.credits), 'Créditos'), tile(() => num(earnedPerMinute(s)), 'Ganado en 60 s'), tile(() => num(l.earned), 'Ganado en total'), tile(() => num(spent()), 'Gastado en total')),
    h('h4', null, `Créditos ganados por minuto de juego (últimos ${HISTORY_MIN})`),
    h('div.chart', { role: 'img', 'aria-label': 'Créditos ganados por minuto' }, h('small.max', null, () => num(top())), h('div.plot', null, H.map((x, i) => h('span', ui.tip(() => `<b>${ago(i)}</b><br>Ganado: ${num(x[0])}<br>Gastado: ${num(x[1])}`), h('i', { style: () => `height:${((x[0] / top()) * 100).toFixed(1)}%` })))), h('div.axis', null, h('small', null, `Hace ${HISTORY_MIN} min`), h('small', null, 'Ahora'))),
    h('div.two', null,
      h('div', null, h('h4', null, 'Ingresos por producto'), prods.length ? table('inc', ['Producto', 'Pagadas', 'Ganado'], prods.map(i => h('tr', null, name(ui, i.id, i.name), h('td', null, () => num(l.rewarded[i.id] ?? 0)), h('td', null, h('b', null, () => num(l.income[i.id] ?? 0)))))) : h('p.dim', null, 'Todavía no has ganado nada.')),
      h('div', null, h('h4', null, 'Gastos por concepto'), table('inc', ['Concepto', 'Gastado'], (Object.keys(SPENT) as Spend[]).map(k => h('tr', null, h('td', null, SPENT[k]), h('td', null, h('b', null, () => num(l.spent[k])))))))),
    h('details', null, h('summary', null, 'Historial por minuto en tabla'), table('inc', ['Minuto', 'Ganado', 'Gastado'], H.map((x, i) => h('tr', null, h('td', null, ago(i)), h('td', null, () => num(x[0])), h('td', null, () => num(x[1])))).reverse())),
  ];
}
function gen(ui: UI) {
  const s = ui.app.s, c = (f: (k: string) => boolean) => () => { let n = 0; for (const e of s.ents.values()) if (f(e.def.kind)) n++; return num(n); };
  const row = (t: string, v: () => string) => h('tr', null, h('td', null, t), h('td', null, h('b', null, v)));
  return table('gens', ['Partida', ''], [
    row('Tiempo de juego, con lo trabajado sin ti', () => dur(s.tick / TPS)), row('Nivel tecnológico', () => String(techLevel(s))), row('Tecnologías investigadas', () => `${s.techs.size} de ${TECHS.length}`),
    row('Unidades producidas', () => num(total(s.ledger.produced))), row('Unidades contribuidas al Nexo', () => num(total(s.history))), row('Tipos de material descubiertos', () => `${ITEMS.filter(i => s.ledger.produced[i.id]).length} de ${ITEMS.length}`),
    row('Extractores', c(k => k === 'extractor')), row('Máquinas', c(k => k === 'machine')), row('Almacenes', c(k => k === 'store')), row('Cintas, túneles y repartidores', c(k => k === 'belt' || k === 'router' || k === 'tunnel')), row('Nexos', c(k => k === 'nexus')),
    row('Objetos en movimiento', () => { let n = 0; for (const e of s.ents.values()) n += e.items.length; return num(n); }), row('Semilla del mundo', () => String(s.seed)),
  ]);
}
