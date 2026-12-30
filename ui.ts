import type { App } from './app';
import { BUILDING, BUILDINGS, type BuildingDef, type Category } from './buildings';
import { ITEM, ITEMS, type ItemId, type Stock } from './items';
import { EXTRACTION, RECIPE } from './recipes';
import { BRANCHES, LEVELS, PREV_LEVEL_TECHS, TECH, TECHS, type TechDef } from './techs';
import { MAX_UPGRADE, UPGRADE, upgradeCost } from './upgrades';
import { add, entries, total, type Ent, type MachineState } from './types';
import { earnedPerMinute, perMinute } from './stats';
import { checkUpgrade, demolish, rotate, upgrade } from './construction';
import { available, canPay, priceOf, sellReserve, setSell } from './economy';
import { batchOf, capOf, countSources, cycleSeconds, inCap, jobOf, levelOf, outCap, progressOf, radiusOf, RICH_FULL, room, setRecipe, store } from './machines';
import { deliver, deliverAll } from './nexus';
import { levelOpen, research, techLevel, techProgress, techsOfLevel, techStatus } from './progression';
import { beltRate, type OfflineReport } from './offline';
import { deleteSave, listSaves, volatile, type SlotInfo } from './storage';
import { serialize } from './save';
import { seedFromText } from './rng';
import { dec, dur, h, num, Panel, type Props } from './dom';
import { audio, sfx, toggleSound } from './sound';

type Modal = 'tech' | 'inv' | 'eco' | 'prod' | 'help' | 'menu' | 'offline' | 'win' | null;
const CATS: { id: Category; name: string }[] = [{ id: 'transporte', name: 'Transporte' }, { id: 'extraccion', name: 'Extracción' }, { id: 'produccion', name: 'Producción' }, { id: 'arcano', name: 'Arcano' }, { id: 'especial', name: 'Logística y Nexo' }];
const STATE: Record<MachineState, string> = { working: 'Produciendo', waiting: 'Esperando materiales', blocked: 'Salida bloqueada', nopower: 'Sin energía', stopped: 'Detenida', norecipe: 'Sin receta' };
const $ = (id: string) => document.getElementById(id)!;

export class UI {
  modal: Modal = null;
  private cat: Category = 'extraccion'; private tech = 'ext1'; private pinned: string | null = null;
  private saves: SlotInfo[] | null = null; private report: OfflineReport | null = null; private confirm = ''; private io = '';
  private panels: Panel[] = []; private wonShown = false; private tipEl = $('tip');

  constructor(private app: App, private icons: Record<string, string>) {
    app.onToast = (t, k) => this.toast(t, k);
    app.onOffline = r => { this.report = r; this.open('offline'); };
    const P = (id: string, key: () => string | null, make: () => Parameters<typeof h>[2]) => this.panels.push(new Panel($(id), key, make));
    const live = (f: () => string) => () => (app.playing ? f() : null);
    P('top', live(() => 'top'), () => this.top());
    P('chips', live(() => this.chipList().map(i => i.id).join()), () => this.chipList().map(i => h('span.chip', { ...this.tip(() => `<b>${i.name}</b><br>Reserva del Nexo: ${num(app.s.reserve[i.id] ?? 0)}<br>Mochila: ${num(app.s.backpack[i.id] ?? 0)}`) }, this.icon(i.id, 20), h('b', null, () => num(available(app.s, i.id))))));
    P('goal', live(() => { const t = this.goal(); return t ? t.id + techStatus(app.s, t) : 'end'; }), () => this.goalCard());
    P('build', live(() => this.cat + [...app.s.unl.buildings].length), () => this.buildBar());
    P('tool', () => (app.playing && app.tool.kind !== 'none' ? (app.tool.kind === 'build' ? app.tool.def.id : 'x') : null), () => this.toolCard());
    P('inspect', () => (app.playing && app.sel ? this.inspectKey(app.sel) : null), () => this.inspector(app.sel!));
    P('modal', () => this.modalKey(), () => this.modalBody());
    P('home', () => (app.playing ? null : 'home' + this.confirm + this.io + (this.saves?.map(s => s.id + s.savedAt).join() ?? '…')), () => this.home());
    void this.loadSaves();
    addEventListener('pointermove', e => { if (!this.tipEl.hidden) this.placeTip(e.clientX, e.clientY); });
    setInterval(() => this.refresh(), 150);
  }
  refresh() {
    if (this.app.playing && this.app.s.won && !this.wonShown) { this.wonShown = true; let seen = false; try { seen = localStorage.getItem('af-won-' + this.app.slot) === '1'; localStorage.setItem('af-won-' + this.app.slot, '1'); } catch { /* sin almacenamiento */ } if (!seen) this.open('win'); }
    for (const p of this.panels) p.refresh();
    document.body.classList.toggle('building', this.app.tool.kind !== 'none');
    document.body.classList.toggle('sel', !!this.app.sel);
  }
  open(m: Modal) { this.modal = m; this.confirm = ''; this.io = ''; this.hideTip(); if (m === 'menu') void this.loadSaves(); this.refresh(); }
  toggle(m: Modal) { this.open(this.modal === m ? null : m); }
  hotkey(n: number) { const l = this.list(this.cat); if (l[n] && this.app.s.unl.buildings.has(l[n].id)) { this.app.pick(l[n]); this.refresh(); } }
  private async loadSaves() { try { this.saves = await listSaves(); } catch { this.saves = []; } this.refresh(); }

  // ── Avisos ──
  toast(t: string, kind: 'ok' | 'bad' | 'arcane' = 'ok') {
    const box = $('toasts'); if ([...box.children].some(c => c.textContent === t)) return;
    const e = h('div.toast.' + kind, { role: 'status' }, t); box.append(e); while (box.children.length > 3) box.firstChild!.remove();
    setTimeout(() => e.remove(), kind === 'bad' ? 2600 : 4200);
  }
  float(t: string, x: number, y: number) { const e = h('div.float', { style: `left:${x}px;top:${y}px` }, t); document.body.append(e); setTimeout(() => e.remove(), 800); }
  private tip(html: () => string): Props {
    return { onpointerenter: (e: PointerEvent) => { if (e.pointerType === 'touch') return; this.tipEl.innerHTML = html(); this.tipEl.hidden = false; this.placeTip(e.clientX, e.clientY); }, onpointerleave: () => this.hideTip() };
  }
  private hideTip() { this.tipEl.hidden = true; }
  private placeTip(x: number, y: number) { const r = this.tipEl.getBoundingClientRect(); this.tipEl.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 14)) + 'px'; this.tipEl.style.top = (y + 18 + r.height > innerHeight ? y - r.height - 12 : y + 18) + 'px'; }

  /** Materiales disponibles; delante, los que pide la herramienta elegida o la investigación en curso. */
  private chipList() {
    const { s, tool } = this.app, g = this.goal(), first = (k: ItemId) => (tool.kind === 'build' && k in tool.def.cost.items ? 0 : g && k in g.need ? 1 : 2);
    return ITEMS.filter(i => available(s, i.id) > 0).sort((a, b) => first(a.id) - first(b.id));
  }

  // ── Piezas ──
  private icon(id: string, s = 24, cls = '') { return h('img.pix' + cls, { src: this.icons[id], width: s, height: s, alt: ITEM[id as ItemId]?.name ?? BUILDING[id]?.name ?? '' }); }
  private slot(k: ItemId, q: string | (() => string), cls: string | (() => string) = '') {
    return h('span', { class: typeof cls === 'function' ? () => 'slot ' + cls() : 'slot ' + cls, title: ITEM[k].name }, this.icon(k, 24), h('b', null, q));
  }
  private cost(c: { cr: number; items: Stock }, n = () => 1) {
    const s = this.app.s;
    return h('span.cost', null, c.cr > 0 && h('span', { class: () => (s.credits >= c.cr * n() ? 'cr' : 'cr lack') }, () => num(c.cr * n()) + ' cr'), entries(c.items).map(([k, q]) => h('span', { class: () => (available(s, k) >= q * n() ? 'need' : 'need lack'), title: ITEM[k].name }, this.icon(k, 18), () => num(q * n()))));
  }
  private bar(f: () => number, cls = '') { return h('div.bar.' + (cls || 'plain'), null, h('i', { style: () => `width:${(Math.min(1, f()) * 100).toFixed(1)}%` })); }
  private btn(t: string | (() => string), fn: () => void, p: Props & { cls?: string } = {}) { const { cls, ...r } = p; return h('button' + (cls ? '.' + cls.split(' ').join('.') : ''), { type: 'button', ...r, onclick: () => { fn(); this.refresh(); } }, t); }

  // ── Barra superior ──
  private top() {
    const a = this.app, m = (id: Exclude<Modal, null>, t: string, k: string) => h('button', { type: 'button', class: () => (this.modal === id ? 'on' : ''), title: `${t} (${k})`, onclick: () => this.toggle(id) }, t, id === 'tech' && h('i.dot', { hidden: () => !TECHS.some(t => techStatus(a.s, t) === 'ready') }));
    return [
      h('div.level', null, h('b', null, () => String(techLevel(a.s))), h('span', null, () => LEVELS[techLevel(a.s) - 1].name)),
      h('div.credits', this.tip(() => `Ingresos del último minuto: ${num(earnedPerMinute(a.s))} créditos`), h('b', null, () => num(a.s.credits)), h('span', null, 'créditos')),
      h('nav', null, m('tech', 'Nexo', 'T'), m('inv', 'Inventario', 'I'), m('eco', 'Economía', 'E'), m('prod', 'Producción', 'P'), m('help', 'Ayuda', 'H'), m('menu', 'Menú', 'Esc')),
      h('button.pausebtn', { type: 'button', class: () => (a.paused ? 'pausebtn on' : 'pausebtn'), onclick: () => { a.paused = !a.paused; this.refresh(); } }, () => (a.paused ? 'Reanudar' : 'Pausa')),
    ];
  }

  // ── Objetivo ──
  private goal(): TechDef | null {
    const s = this.app.s;
    if (this.pinned && !s.techs.has(this.pinned) && techStatus(s, TECH[this.pinned]) !== 'locked') return TECH[this.pinned];
    const l = TECHS.filter(t => ['ready', 'progress'].includes(techStatus(s, t)));
    return l.find(t => techStatus(s, t) === 'ready') ?? l.sort((a, b) => a.level - b.level || TECHS.indexOf(a) - TECHS.indexOf(b))[0] ?? null;
  }
  private goalCard() {
    const t = this.goal(), s = this.app.s;
    if (!t) return [h('h3', null, 'Los cinco niveles están completos'), h('p', null, 'Sigue ampliando tu fábrica.')];
    const ready = techStatus(s, t) === 'ready';
    return [
      h('button.goalhead', { type: 'button', onclick: () => { this.tech = t.id; this.open('tech'); } }, h('small', null, ready ? 'Lista para investigar' : 'Próxima investigación'), h('h3', null, t.name)),
      h('p', null, t.desc),
      this.needs(t),
      ready && this.btn('Investigar', () => this.doResearch(t), { cls: 'primary' }),
    ];
  }
  private needs(t: TechDef) {
    const s = this.app.s;
    return h('ul.needs', null, entries(t.need).map(([k, n]) => h('li', { class: () => ((s.history[k] ?? 0) >= n ? 'ok' : '') }, this.icon(k, 20), h('span', null, ITEM[k].name), h('b', null, () => `${num(Math.min(n, s.history[k] ?? 0))} / ${num(n)}`), this.bar(() => (s.history[k] ?? 0) / n))),
      t.cr > 0 && h('li', { class: () => (s.techs.has(t.id) || s.credits >= t.cr ? 'ok' : '') }, h('i.coin'), h('span', null, 'Créditos (se gastan)'), h('b', null, () => (s.techs.has(t.id) ? num(t.cr) : `${num(Math.min(t.cr, s.credits))} / ${num(t.cr)}`)), this.bar(() => (s.techs.has(t.id) ? 1 : s.credits / t.cr))));
  }
  private doResearch(t: TechDef) {
    if (!research(this.app.s, t.id)) return;
    sfx('research'); this.toast(`Investigado: ${t.name}`, 'arcane');
    const b = t.unlock?.buildings?.[0]; if (b) this.cat = BUILDING[b].cat;
    void this.app.save();
  }

  // ── Construcción ──
  private list(c: Category) { return BUILDINGS.filter(b => b.cat === c); }
  private buildBar() {
    const a = this.app, s = a.s, l = this.list(this.cat), open = l.filter(b => s.unl.buildings.has(b.id));
    return [
      h('div.tabs', { role: 'tablist' }, CATS.map(c => h('button', { type: 'button', role: 'tab', class: c.id === this.cat ? 'on' : '', onclick: () => { this.cat = c.id; this.refresh(); } }, c.name))),
      h('div.cards', { 'data-scroll': 'cards' },
        h('button', { type: 'button', class: () => 'card danger' + (a.tool.kind === 'demolish' ? ' on' : ''), ...this.tip(() => '<b>Derribar</b> (X)<br>Arrastra para seleccionar un área. Se recupera el 100 % del coste.'), onclick: () => { a.tool = a.tool.kind === 'demolish' ? { kind: 'none' } : { kind: 'demolish' }; a.sel = null; this.refresh(); } }, h('i.xmark'), h('span', null, 'Derribar')),
        l.map(b => open.includes(b)
          ? h('button', { type: 'button', class: () => 'card' + (a.tool.kind === 'build' && a.tool.def === b ? ' on' : '') + (canPay(s, b.cost) ? '' : ' poor'), ...this.tip(() => `<b>${b.name}</b><br>${b.desc}<br>${this.costText(b)}`), onclick: () => { this.hideTip(); if (a.tool.kind === 'build' && a.tool.def === b) a.tool = { kind: 'none' }; else a.pick(b); this.refresh(); } }, this.icon(b.id, 40), h('span', null, b.name))
          : h('button', { type: 'button', class: 'card locked', ...this.tip(() => `<b>${b.name}</b><br>Se desbloquea con «${TECHS.find(t => t.unlock?.buildings?.includes(b.id))!.name}».`), onclick: () => { this.tech = TECHS.find(t => t.unlock?.buildings?.includes(b.id))!.id; this.open('tech'); } }, this.icon(b.id, 40), h('span', null, b.name)))),
    ];
  }
  private costText(b: BuildingDef) { return `${b.cost.cr} cr` + entries(b.cost.items).map(([k, q]) => ` · ${q} ${ITEM[k].name.toLowerCase()} (${num(available(this.app.s, k))})`).join(''); }
  private toolCard() {
    const a = this.app, t = a.tool;
    if (t.kind === 'demolish') return [h('b', null, 'Derribar'), h('p', null, 'Pulsa o arrastra un área. Recuperas todo el coste y el contenido va a la mochila.'), this.btn('Terminar', () => a.cancel(), { cls: 'ghost' })];
    if (t.kind !== 'build') return null;
    const d = t.def, n = () => (d.kind === 'belt' ? Math.max(1, a.path().length) : 1);
    return [h('b', null, d.name), this.cost(d.cost, n), h('p', null, d.kind === 'belt' ? 'Arrastra para trazar. Puedes empezar y acabar encima de las máquinas.' : d.kind === 'tunnel' ? 'Arrastra de la entrada a la salida.' : d.kind === 'extractor' ? 'Colócalo donde se iluminen más casillas.' : 'Flechas verdes: entradas. Flechas doradas: salidas.'),
      h('div.row', null, d.kind !== 'tunnel' && d.kind !== 'nexus' && this.btn('Girar (R)', () => { a.rot = (a.rot + 1) & 3; }), d.kind === 'belt' && this.btn('Cambiar esquina (F)', () => { a.vertFirst = !a.vertFirst; }), this.btn('Terminar', () => { a.drag = null; a.cancel(); }, { cls: 'ghost' }))];
  }

  // ── Inspector ──
  private inspectKey(e: Ent) {
    const s = this.app.s;
    return [e.id, e.recipe, JSON.stringify(e.upg), JSON.stringify(s.unl.upgrades), s.unl.recipes.size, e.cfg.join(), e.paused, this.confirm,
      e.def.kind === 'store' ? Object.keys(e.out).sort().join() : '', e.def.kind === 'nexus' ? Object.keys(s.backpack).sort().join() + Object.keys(s.history).length : ''].join('|');
  }
  private inspector(e: Ent) {
    const a = this.app, s = a.s, d = e.def;
    const head = h('header', null, this.icon(d.id, 48), h('div', null, h('h2', null, d.name), h('small', null, d.upgrades ? `Nivel ${levelOf(e)}` : `Tecnología de nivel ${d.level}`)), h('button.close', { type: 'button', 'aria-label': 'Cerrar', onclick: () => { a.sel = null; this.refresh(); } }, '×'));
    const foot = h('footer', null, d.kind !== 'tunnel' && d.kind !== 'nexus' && this.btn('Girar', () => rotate(s, e)), d.kind !== 'nexus' && this.btn('Copiar', () => { a.rot = e.rot; a.pick(d, e.recipe); }), this.btn('Derribar', () => { if (!demolish(s, e)) this.toast('Debe quedar al menos un Nexo', 'bad'); else { sfx('demolish'); a.sel = null; } }, { cls: 'danger' }));
    const body: Parameters<typeof h>[2][] = [];
    if (d.recipes) body.push(...this.machine(e));
    else if (d.kind === 'store') body.push(
      h('p', null, () => `${num(total(e.out))} de ${num(capOf(e))} unidades`), this.bar(() => total(e.out) / capOf(e)),
      h('div.slots', null, ITEMS.filter(i => e.out[i.id]).map(i => this.slot(i.id, () => num(e.out[i.id] ?? 0)))),
      h('div.row', null, this.btn('Recoger todo', () => { for (const [k, n] of entries(e.out)) add(s.backpack, k, n); e.out = {}; }), this.btn('Guardar mochila', () => { for (const [k, n] of entries(s.backpack)) { const m = Math.min(n, room(e, k)); if (m > 0) { add(s.backpack, k, -m); store(s, e, k, m); } } })),
      h('h4', null, 'Qué sirve por las salidas'), this.picker(e, 0, [[null, 'Todo']]), this.upgrades(e));
    else if (d.kind === 'router') body.push(h('p', null, d.desc),
      d.router === 'filter' && [h('h4', null, 'Material que sigue recto'), this.picker(e, 0, [[null, 'Todo']])],
      d.router === 'dist' && ['Frente', 'Derecha', 'Izquierda'].map((n, i) => [h('h4', null, `Salida: ${n.toLowerCase()}`), this.picker(e, i, [['*', 'Resto'], [null, 'Cerrada']])]));
    else if (d.kind === 'belt' || d.kind === 'tunnel') body.push(h('p', null, `Caudal máximo: ${dec(beltRate(e))} objetos por segundo.`), h('p', null, () => { const o = e.isExit ? s.ents.get(e.pair) ?? e : e; return `Transporta ahora ${o.items.length} objetos.`; }));
    else if (d.kind === 'trader') body.push(h('p', null, d.desc), h('p', null, () => `Vendidas aquí: ${num(e.made)} unidades.`));
    else if (d.kind === 'nexus') {
      const ks = ITEMS.filter(i => s.backpack[i.id]);
      body.push(h('p', null, 'Entrega por cualquiera de sus cuatro lados. Lo entregado queda en el historial para siempre y pasa a la reserva, de donde salen construcciones y ventas.'),
        h('h4', null, 'Entregar desde la mochila'), ks.length ? [h('div.slots', null, ks.map(i => h('button.slot', { type: 'button', title: `Entregar ${i.name}`, onclick: () => { deliver(s, i.id, Infinity); sfx('coin'); this.refresh(); } }, this.icon(i.id, 24), h('b', null, () => num(s.backpack[i.id] ?? 0))))), this.btn('Entregar todo', () => { const n = deliverAll(s); sfx('coin'); this.toast(`${num(n)} unidades entregadas al Nexo`); }, { cls: 'primary' })] : h('p.dim', null, 'La mochila está vacía. Recoge recursos a mano o desde las máquinas.'),
        this.btn('Abrir investigación', () => this.open('tech')), h('h4', null, 'Historial de contribuciones'), this.history());
    }
    return [head, h('div.scroll', { 'data-scroll': 'insp' }, body), foot];
  }
  private machine(e: Ent) {
    const s = this.app.s, j = e.recipe ? jobOf(e.recipe) : null, ext = e.def.kind === 'extractor', out: Parameters<typeof h>[2][] = [];
    out.push(h('div', { class: () => 'state ' + e.state }, () => (ext && e.recipe && !e.rich ? 'Sin recursos en el radio' : STATE[e.state])));
    const rs = e.def.recipes!.filter(r => s.unl.recipes.has(r)), locked = e.def.recipes!.length - rs.length;
    out.push(h('h4', null, ext ? 'Recurso' : 'Receta activa'), h('div.recipes', null, rs.map(r => {
      const q = jobOf(r), n = ext ? countSources(s, e.x, e.y, e.def.size, radiusOf(e), r) : 0;
      return h('button', { type: 'button', class: 'recipe' + (r === e.recipe ? ' on' : ''), disabled: ext && !n && r !== e.recipe, onclick: () => { setRecipe(s, e, r); sfx('click'); this.refresh(); } },
        h('span.name', null, ext ? ITEM[EXTRACTION[r].item].name : RECIPE[r].name),
        h('span.flow', null, entries(q.in).map(([k, c]) => this.slot(k, String(c))), !ext && h('i.arrow'), entries(q.out).map(([k, c]) => this.slot(k, String(c))), h('small', null, ext ? `${n} casillas` : `${q.time} s`)));
    }), locked > 0 && h('small.dim', null, `${locked} ${locked > 1 ? 'opciones' : 'opción'} por investigar`)));
    if (j) {
      out.push(h('div.prog', null, this.bar(() => progressOf(e), 'big'), h('small', null, () => { const c = cycleSeconds(s, e); return e.run && c < Infinity ? `Quedan ${dec((1 - progressOf(e)) * c)} s · lote ×${e.run}` : c < Infinity ? `Ciclo de ${dec(c, 2)} s` : 'Parada'; })));
      const rate = (q: number) => () => dec((q * batchOf(e) * 60) / cycleSeconds(s, e), 1);
      if (!ext) out.push(h('h4', null, 'Entrada'), h('div.io', null, entries(j.in).map(([k, q]) => h('div', null, this.slot(k, () => `${num(e.inv[k] ?? 0)}/${inCap(e, q)}`), h('small', null, rate(q), ' por min'), this.bar(() => (e.inv[k] ?? 0) / inCap(e, q))))));
      out.push(h('h4', null, 'Salida'), h('div.io', null, entries(j.out).map(([k, q]) => h('div', null, this.slot(k, () => `${num(e.out[k] ?? 0)}/${outCap(e, q)}`), h('small', null, rate(q), ' por min'), this.bar(() => (e.out[k] ?? 0) / outCap(e, q))))));
      if (ext) out.push(h('p', null, () => `Abundancia: ${dec(e.rich * 100, 0)} % (100 % con ${RICH_FULL} casillas)`));
      out.push(h('div.row', null,
        !ext && this.btn('Rellenar', () => { let n = 0; for (const k in j.in) { const id = k as ItemId, m = Math.min(s.backpack[id] ?? 0, room(e, id)); if (m > 0) { add(s.backpack, id, -m); store(s, e, id, m); n += m; } } if (!n) this.toast('No llevas esos materiales en la mochila', 'bad'); }, { title: 'Desde la mochila' }),
        this.btn('Recoger', () => { for (const [k, n] of entries(e.out)) add(s.backpack, k, n); e.out = {}; }, { title: 'A la mochila' }),
        this.btn(e.paused ? 'Reanudar' : 'Detener', () => { e.paused = !e.paused; })));
      out.push(h('p.dim', null, () => `Producidas en total: ${num(e.made)}`));
    }
    out.push(this.upgrades(e));
    return out;
  }
  private upgrades(e: Ent) {
    const s = this.app.s;
    return [h('h4', null, 'Mejoras'), h('div.upg', null, e.def.upgrades!.map(u => {
      const l = e.upg[u] ?? 0, max = s.unl.upgrades[u] ?? 0, d = UPGRADE[u], c = l < MAX_UPGRADE ? upgradeCost(e.def, u, l + 1) : null;
      return h('div', null, h('div.uhead', null, h('b', null, d.name), h('span.pips', null, [0, 1, 2].map(i => h('i', { class: i < l ? 'on' : i < max ? 'can' : '' }))), h('small', null, d.desc)),
        c && l < max ? h('div.urow', null, this.cost(c), this.btn('Mejorar', () => { if (upgrade(s, e, u)) sfx('research'); }, { cls: 'primary', disabled: () => !checkUpgrade(s, e, u).ok })) : h('small.dim', null, l >= MAX_UPGRADE ? 'Nivel máximo' : `Requiere «${TECHS.find(t => (t.unlock?.upgrades?.[u] ?? 0) > l)!.name}»`));
    }))];
  }
  private picker(e: Ent, i: number, extra: [ItemId | '*' | null, string][]) {
    const s = this.app.s, known = ITEMS.filter(it => [...s.unl.recipes].some(r => it.id in jobOf(r).out) || available(s, it.id) > 0);
    const b = (v: ItemId | '*' | null, c: Parameters<typeof h>[2], t: string) => h('button', { type: 'button', title: t, class: e.cfg[i] === v ? 'on' : '', onclick: () => { e.cfg[i] = v; for (const o of e.items) o.o = undefined; this.refresh(); } }, c);
    return h('div.picker', null, extra.map(([v, t]) => b(v, t, t)), known.map(k => b(k.id, this.icon(k.id, 24), k.name)));
  }

  // ── Ventanas ──
  private modalKey(): string | null {
    const s = this.app.s, m = this.modal;
    if (!m || !this.app.playing) return null;
    if (m === 'tech') return m + this.tech + TECHS.map(t => techStatus(s, t)[0]).join('') + this.pinned;
    if (m === 'inv') return m + Object.keys(s.backpack).sort().join() + '|' + Object.keys(s.reserve).sort().join() + Object.keys(s.history).length;
    if (m === 'eco') return m + ITEMS.filter(i => s.history[i.id] || s.reserve[i.id]).length + JSON.stringify(s.sell);
    if (m === 'prod') return m + this.prodItems().join();
    return m + this.confirm + this.io + audio.on + this.app.slot;
  }
  private modalBody() {
    const m = this.modal!, T: Record<string, string> = { tech: 'El Nexo', inv: 'Inventario', eco: 'Economía', prod: 'Producción', help: 'Cómo se juega', menu: 'Menú', offline: 'Mientras no estabas', win: 'El Nexo despierta' };
    const c = { tech: () => this.techTree(), inv: () => this.inventory(), eco: () => this.economy(), prod: () => this.production(), help: () => this.help(), menu: () => this.menu(), offline: () => this.offline(), win: () => this.win() }[m]();
    return [h('div.veil', { onclick: () => this.open(null) }), h('section.window.' + m, { role: 'dialog', 'aria-label': T[m] }, h('header', null, h('h2', null, T[m]), h('button.close', { type: 'button', 'aria-label': 'Cerrar', onclick: () => this.open(null) }, '×')), c)];
  }
  private techTree() {
    const s = this.app.s, CW = 168, RH = 128, X0 = 138, Y0 = 46, cols = LEVELS.filter(l => l.ready).length;
    const pos: Record<string, [number, number]> = {};
    for (const b of BRANCHES) for (let l = 1; l <= cols; l++) TECHS.filter(t => t.branch === b.id && t.level === l).forEach((t, i, all) => { pos[t.id] = [X0 + (l - 1) * CW, Y0 + BRANCHES.indexOf(b) * RH + (all.length > 1 ? i * 60 : 30)]; });
    const W = X0 + cols * CW + 190, H = Y0 + 5 * RH + 6;
    const lines = TECHS.flatMap(t => t.pre.map(p => { const [ax, ay] = pos[p], [bx, by] = pos[t.id], hot = p === this.tech || t.id === this.tech, x1 = ax + 150, y1 = ay + 26, x2 = bx, y2 = by + 26; const same = x2 < x1; return `<path d="${same ? `M${ax + 75} ${ay + 52}L${bx + 75} ${by}` : `M${x1} ${y1}C${x1 + 24} ${y1} ${x2 - 24} ${y2} ${x2} ${y2}`}" class="${s.techs.has(p) ? 'on' : ''} ${hot ? 'hot' : ''}"/>`; })).join('');
    const svg = h('div.lines'); svg.innerHTML = `<svg width="${W}" height="${H}">${lines}</svg>`;
    const t = TECH[this.tech], st = techStatus(s, t), un = t.unlock;
    return h('div.techwrap', null,
      h('div.tree', { 'data-scroll': 'tree' }, h('div.canvas', { style: `width:${W}px;height:${H}px` },
        BRANCHES.map((b, i) => h('div.lane', { style: `top:${Y0 + i * RH}px;height:${RH}px` }, h('span', null, b.name))),
        LEVELS.filter(l => l.ready).map((l, i) => h('div.col', { class: 'col' + (levelOpen(s, l.n) ? ' open' : ''), style: `left:${X0 + i * CW}px` }, h('b', null, String(l.n)), l.name)),
        svg,
        TECHS.map(q => { const qs = techStatus(s, q), ic = q.unlock?.buildings?.[0] ?? (q.unlock?.recipes ? Object.keys(jobOf(q.unlock.recipes[0]).out)[0] : null); return h('button', { type: 'button', class: `node ${qs}${q.id === this.tech ? ' cur' : ''}`, style: `left:${pos[q.id][0]}px;top:${pos[q.id][1]}px`, onclick: () => { this.tech = q.id; this.refresh(); } }, ic ? this.icon(ic, 32) : h('i.gem'), h('span', null, q.name), qs === 'progress' && this.bar(() => techProgress(s, q))); }),
        h('div.future', { style: `left:${X0 + cols * CW + 8}px;top:${Y0}px` }, h('b', null, 'Niveles 6 a 10'), h('p', null, 'Previstos para futuras versiones. Todavía no se pueden jugar.'), h('ol', { start: 6 }, LEVELS.filter(l => !l.ready).map(l => h('li', null, l.name)))))),
      h('aside', { 'data-scroll': 'techside' },
        h('small', null, `Nivel ${t.level} · ${BRANCHES.find(b => b.id === t.branch)!.name}`), h('h3', null, t.name), h('p', null, t.desc), this.needs(t),
        t.pre.length > 0 && h('p', null, 'Requiere: ', t.pre.map((p, i) => [i > 0 && ', ', h('button', { type: 'button', class: 'link' + (s.techs.has(p) ? ' ok' : ''), onclick: () => { this.tech = p; this.refresh(); } }, TECH[p].name)])),
        !levelOpen(s, t.level) && h('p.warn', null, `Antes necesitas ${PREV_LEVEL_TECHS} tecnologías de nivel ${t.level - 1} (tienes ${techsOfLevel(s, t.level - 1)}).`),
        (un?.buildings || un?.recipes) && h('div.slots', null, un.buildings?.map(b => h('span.slot', { title: BUILDING[b].name }, this.icon(b, 32))), un.recipes?.map(r => Object.keys(jobOf(r).out)[0]).filter((k, i, l) => l.indexOf(k) === i).map(k => h('span.slot', { title: ITEM[k as ItemId].name }, this.icon(k, 28)))),
        st === 'done' ? h('p.ok', null, 'Investigada') : [this.btn('Investigar', () => this.doResearch(t), { cls: 'primary', disabled: () => techStatus(s, t) !== 'ready' }), st !== 'locked' && this.pinned !== t.id && this.btn('Seguir esta investigación', () => { this.pinned = t.id; }, { cls: 'ghost' })],
        h('p.dim', null, 'Las cantidades salen del historial común de todos los Nexos y no se gastan.')));
  }
  private inventory() {
    const s = this.app.s, pack = ITEMS.filter(i => s.backpack[i.id]), res = ITEMS.filter(i => s.reserve[i.id]);
    const grid = (l: typeof ITEMS, st: () => Stock, fn?: (k: ItemId) => void) => l.length ? h('div.grid', null, l.map(i => h(fn ? 'button.cell' : 'div.cell', { title: i.name, ...(fn && { type: 'button', onclick: () => { fn(i.id); this.refresh(); } }) }, this.icon(i.id, 32), h('b', null, () => num(st()[i.id] ?? 0)), h('small', null, i.name)))) : h('p.dim', null, 'Vacía');
    return h('div.scroll', { 'data-scroll': 'inv' },
      h('h3', null, 'Mochila'), h('p', null, 'Lo que llevas encima. Sirve para rellenar máquinas, construir o entregar al Nexo. Pulsa un material para entregarlo.'), grid(pack, () => s.backpack, k => { deliver(s, k, Infinity); sfx('coin'); }), pack.length > 0 && this.btn('Entregar todo al Nexo', () => { this.toast(`${num(deliverAll(s))} unidades entregadas al Nexo`); sfx('coin'); }, { cls: 'primary' }),
      h('h3', null, 'Reserva del Nexo'), h('p', null, 'Material ya entregado. Paga construcciones, mejoras y ventas; no puede volver a la mochila, así que nadie puede contar dos veces la misma entrega.'), grid(res, () => s.reserve),
      h('h3', null, 'Historial de contribuciones'), h('p', null, 'Todo lo entregado desde el principio, sumando todos los Nexos. Nunca baja y es lo que cuenta para investigar.'), this.history());
  }
  /** Registro permanente, común a todos los Nexos. */
  private history() {
    const s = this.app.s, l = ITEMS.filter(i => s.history[i.id]);
    return l.length ? h('div.slots', null, l.map(i => this.slot(i.id, () => num(s.history[i.id] ?? 0)))) : h('p.dim', null, 'Aún no has entregado nada.');
  }
  private economy() {
    const s = this.app.s, l = ITEMS.filter(i => s.history[i.id] || s.reserve[i.id]);
    return h('div.scroll', { 'data-scroll': 'eco' }, h('p', null, 'Vende desde la reserva del Nexo. Con la venta automática solo sale lo que supere la reserva mínima. Un puesto comercial vende directamente lo que le llegue por cinta.'),
      h('table', null, h('thead', null, h('tr', null, ['Producto', 'Precio', 'Reserva', 'Vender', 'Automática', 'Mínimo'].map(t => h('th', null, t)))), h('tbody', null, l.map(i => {
        const c = s.sell[i.id] ?? { auto: false, min: 100 };
        return h('tr', null, h('td', null, h('span.pname', null, this.icon(i.id, 24), i.name)), h('td', null, () => dec(priceOf(s, i.id), 2)), h('td', null, () => num(s.reserve[i.id] ?? 0)),
          h('td', null, h('span.row', null, [10, 100, Infinity].map(n => this.btn(n === Infinity ? 'Todo' : String(n), () => { const g = sellReserve(s, i.id, n === Infinity ? s.reserve[i.id] ?? 0 : n); if (g) { sfx('coin'); this.toast(`Venta: ${num(g)} créditos`); } }, { disabled: () => !(s.reserve[i.id]! > 0) })))),
          h('td', null, h('input', { type: 'checkbox', 'aria-label': `Venta automática de ${i.name}`, checked: c.auto, onchange: (e: Event) => { setSell(s, i.id, (e.target as HTMLInputElement).checked, c.min); this.refresh(); } })),
          h('td', null, h('input', { type: 'number', min: 0, step: 50, 'aria-label': `Reserva mínima de ${i.name}`, value: String(c.min), onchange: (e: Event) => { setSell(s, i.id, c.auto, Number((e.target as HTMLInputElement).value)); this.refresh(); } })));
      }))));
  }
  private prodItems() { const s = this.app.s; return ITEMS.filter(i => perMinute(s, 'made', i.id) + perMinute(s, 'used', i.id) > 0).map(i => i.id); }
  private production() {
    const s = this.app.s, l = this.prodItems(), mach = () => [...s.ents.values()].filter(e => e.def.recipes), cnt = (st: MachineState) => mach().filter(e => e.state === st).length;
    const mx = () => Math.max(1, ...l.map(k => Math.max(perMinute(s, 'made', k), perMinute(s, 'used', k))));
    return h('div.scroll', { 'data-scroll': 'prod' },
      h('div.tiles', null, (['working', 'waiting', 'blocked', 'stopped', 'norecipe'] as MachineState[]).map(st => h('button', { type: 'button', class: 'tile ' + st, title: 'Ir a la siguiente', onclick: () => { const m = mach().filter(e => e.state === st); if (!m.length) return; const e = m[(m.indexOf(this.app.sel!) + 1) % m.length]; this.app.sel = e; this.app.cam.x = (e.x + 1) * 32; this.app.cam.y = (e.y + 1) * 32; this.open(null); } }, h('b', null, () => String(cnt(st))), STATE[st]))),
      h('p', null, () => `Ingresos: ${num(earnedPerMinute(s))} créditos por minuto. Tasas medidas en los últimos 60 segundos.`),
      l.length ? h('table.rates', null, h('thead', null, h('tr', null, ['Material', 'Producido por min', 'Consumido por min', 'Balance'].map(t => h('th', null, t)))), h('tbody', null, l.map(k => h('tr', null, h('td', null, h('span.pname', null, this.icon(k, 24), ITEM[k].name)),
        h('td', null, () => dec(perMinute(s, 'made', k), 0), this.bar(() => perMinute(s, 'made', k) / mx())), h('td', null, () => dec(perMinute(s, 'used', k), 0), this.bar(() => perMinute(s, 'used', k) / mx(), 'used')), h('td', null, () => { const b = perMinute(s, 'made', k) - perMinute(s, 'used', k); return (b > 0 ? '+' : '') + dec(b, 0); }))))) : h('p.dim', null, 'Todavía no hay máquinas produciendo.'));
  }
  private help() {
    const k = (a: string, b: string) => h('li', null, h('kbd', null, a), b);
    return h('div.scroll.helpgrid', null,
      h('div', null, h('h3', null, 'Primeros pasos'), h('ol', null,
        h('li', null, 'Mantén pulsado sobre árboles y rocas para recoger madera y piedra a mano.'), h('li', null, 'Coloca un extractor de madera junto al bosque y una cantera junto a las rocas.'), h('li', null, 'Elige la cinta y arrastra desde el extractor hasta un lado del Nexo.'),
        h('li', null, 'Cuando el historial alcance lo que pide una investigación, pulsa Investigar.'), h('li', null, 'Las máquinas se seleccionan con un clic: ahí eliges receta, mejoras y puedes mover material a mano.'))),
      h('div', null, h('h3', null, 'Consejos'), h('ul', null, h('li', null, 'Entradas verdes, salidas doradas. Una máquina solo acepta los ingredientes de su receta: si mezclas en una cinta algo que no usa, la cinta se atasca.'), h('li', null, 'Las máquinas grandes tienen cinco entradas: úsalas para no mezclar.'), h('li', null, 'Los túneles cruzan cintas, ríos y montañas.'), h('li', null, 'Las ruinas esconden créditos y cristales. Pulsa sobre ellas.'), h('li', null, 'La fábrica sigue trabajando hasta 24 horas con el juego cerrado.'))),
      h('div', null, h('h3', null, 'Controles'), h('ul.keys', null, k('Arrastrar', 'Mover la cámara (también WASD)'), k('Rueda', 'Zoom'), k('R', 'Girar'), k('F', 'Cambiar la esquina de la cinta'), k('Q', 'Copiar el edificio bajo el cursor'), k('X', 'Derribar'), k('1 a 9', 'Elegir edificio de la barra'), k('Clic derecho', 'Cancelar herramienta'), k('V', 'Mostrar u ocultar productos'), k('Espacio', 'Pausa'), k('C', 'Volver al primer Nexo'), k('T I E P', 'Nexo, inventario, economía, producción'))));
  }
  private menu() {
    const a = this.app;
    return h('div.scroll', null, h('p', null, () => `${a.slotName} · semilla ${a.s.seed} · guardado automático cada 20 segundos`), volatile && h('p.warn', null, 'Este navegador no permite guardar datos. Copia la partida antes de cerrar.'),
      h('div.stack', null, this.btn('Seguir jugando', () => this.open(null), { cls: 'primary' }), this.btn('Guardar ahora', () => { void a.save().then(ok => ok && this.toast('Partida guardada')); }), this.btn(() => (audio.on ? 'Silenciar sonido' : 'Activar sonido'), toggleSound), this.btn('Exportar partida', () => { this.io = 'export'; }),
        this.btn('Salir al inicio', () => { void a.save().then(() => { a.playing = false; a.sel = null; a.tool = { kind: 'none' }; this.wonShown = false; this.open(null); void this.loadSaves(); }); })),
      this.io === 'export' && this.exporter());
  }
  private exporter() {
    const txt = JSON.stringify(serialize(this.app.s)), ta = h('textarea', { readonly: 'true', rows: 4, 'aria-label': 'Código de la partida' }) as HTMLTextAreaElement; ta.value = txt;
    return h('div.stack', null, h('p', null, 'Copia este código y guárdalo. En la pantalla de inicio puedes importarlo.'), ta, this.btn('Copiar código', () => { ta.select(); navigator.clipboard?.writeText(txt).then(() => this.toast('Código copiado'), () => this.toast('Selecciona el texto y cópialo a mano', 'bad')); }, { cls: 'primary' }));
  }
  private offline() {
    const r = this.report!;
    return h('div.scroll', null, h('p', null, `La fábrica ha trabajado ${dur(r.seconds)} sin ti${r.seconds >= 86400 ? ' (máximo 24 h)' : ''}.`), r.credits > 0 && h('p.big', null, `+${num(r.credits)} créditos`),
      r.contributed.length ? [h('h3', null, 'Entregado al Nexo'), h('div.grid', null, r.contributed.sort((a, b) => b[1] - a[1]).map(([k, n]) => h('div.cell', null, this.icon(k, 32), h('b', null, num(n)), h('small', null, ITEM[k].name))))] : h('p.dim', null, 'No llegó nada al Nexo. Revisa si hay máquinas bloqueadas o cintas sin conectar.'), this.btn('Continuar', () => this.open(null), { cls: 'primary' }));
  }
  private win() { return h('div.scroll', null, h('p', null, 'Has completado los cinco niveles de esta versión: de talar el primer árbol a fabricar núcleos arcanos. Los niveles 6 a 10 llegarán en futuras versiones; mientras tanto, tu fábrica puede seguir creciendo.'), this.btn('Seguir construyendo', () => this.open(null), { cls: 'primary' })); }

  // ── Inicio ──
  private home() {
    const a = this.app, f = { name: h('input', { id: 'gname', placeholder: 'Mi fábrica', maxlength: 28 }) as HTMLInputElement, seed: h('input', { id: 'gseed', placeholder: 'Al azar', maxlength: 24 }) as HTMLInputElement };
    const go = () => { const t = f.seed.value.trim(); a.create(t ? seedFromText(t) : Math.floor(Math.random() * 1e9), f.name.value.trim()); this.saves = null; this.wonShown = false; this.cat = 'extraccion'; this.tech = 'ext1'; this.pinned = null; this.open('help'); };
    const last = this.saves?.[0];
    const load = (id: string) => { this.wonShown = false; this.pinned = null; void a.load(id).then(() => this.refresh(), e => this.toast(String(e.message ?? e), 'bad')); };
    return h('div.homebox', null, h('h1', null, 'Arcane Factory'), h('p.lead', null, 'Construye, transporta y automatiza hasta despertar el Nexo.'),
      last && h('button.primary.cont', { type: 'button', onclick: () => load(last.id) }, 'Continuar', h('small', null, `${last.name} · nivel ${last.level}`)),
      h('form', { onsubmit: (e: Event) => { e.preventDefault(); go(); } }, h('label', null, 'Nombre', f.name), h('label', null, 'Semilla del mundo', f.seed), h('button', { type: 'submit', class: last ? '' : 'primary' }, 'Nueva partida')),
      this.saves === null ? h('p.dim', null, 'Buscando partidas…') : this.saves.length > 0 && h('ul.saves', null, this.saves.map(s => h('li', null, h('button', { type: 'button', onclick: () => load(s.id) }, h('b', null, s.name), h('small', null, `Nivel ${s.level} · semilla ${s.seed} · ${new Date(s.savedAt).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' })}`)),
        this.btn(this.confirm === s.id ? '¿Borrar?' : 'Borrar', () => { if (this.confirm === s.id) { this.confirm = ''; void deleteSave(s.id).then(() => this.loadSaves()); } else this.confirm = s.id; }, { cls: 'danger' })))),
      this.btn('Importar partida', () => { this.io = this.io ? '' : 'import'; }, { cls: 'ghost' }), this.io === 'import' && this.importer(), volatile && h('p.warn', null, 'Este navegador no permite guardar datos: usa Exportar partida antes de cerrar.'));
  }
  private importer() {
    const ta = h('textarea', { rows: 3, placeholder: 'Pega aquí el código exportado', 'aria-label': 'Código de partida' }) as HTMLTextAreaElement;
    return h('div.stack', null, ta, this.btn('Cargar código', () => { try { const d = JSON.parse(ta.value); this.app.resume(d, 'p' + Date.now().toString(36), 'Partida importada'); void this.app.save(); this.io = ''; } catch { this.toast('El código no es válido', 'bad'); } }, { cls: 'primary' }));
  }
}
