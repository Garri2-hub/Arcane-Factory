import type { App } from './app';
import { BUILDING, BUILDINGS, CATEGORIES, type BuildingDef, type Category } from './buildings';
import { ITEM, ITEMS, type ItemId, type Stock } from './items';
import { EXTRACTION, RECIPE } from './recipes';
import { TECH, TECHS, type TechDef } from './techs';
import { MAX_UPGRADE, UPGRADE, upgradeCost } from './upgrades';
import { entries, total, type Ent } from './types';
import { earnedPerMinute } from './stats';
import { checkUpgrade, demolish, rotate, upgrade } from './construction';
import { available, canPay } from './economy';
import { collect, withdraw } from './inventory';
import { batchOf, capOf, countSources, cycleSeconds, inCap, jobOf, levelOf, outCap, progressOf, radiusOf, RICH_FULL, room, setRecipe, store } from './machines';
import { research, techStatus } from './progression';
import { beltRate, type OfflineReport } from './offline';
import { deleteSave, listSaves, volatile, type SlotInfo } from './storage';
import { serialize } from './save';
import { seedFromText } from './rng';
import { dec, dur, h, num, Panel, type Props } from './dom';
import { audio, sfx, toggleSound } from './sound';
import { nexusKey, nexusSum, nexusWindow, type NexusTab } from './nexusPanel';
import { flowsOf } from './transport';
import { statsKey, statsWindow, STATE, type StatsTab } from './statsPanel';

type Modal = 'nexus' | 'stats' | 'help' | 'menu' | 'offline' | 'win' | null;
/** Estas dos ventanas no oscurecen el mundo ni lo bloquean: un clic fuera las cierra. */
const LIGHT: Modal[] = ['nexus', 'stats'];
declare const __VERSION__: string;
const TITLE: Record<Exclude<Modal, null>, string> = { nexus: 'El Nexo', stats: 'Estadísticas', help: 'Cómo se juega', menu: 'Menú', offline: 'Mientras no estabas', win: 'El Nexo despierta' };
const BADGE: Partial<Record<Exclude<Modal, null>, string>> = { nexus: 'nexo', stats: 'estadisticas', win: 'nexo' };
const $ = (id: string) => document.getElementById(id)!;

export class UI {
  modal: Modal = null; building = false;
  nexusTab: NexusTab = 'tech'; statsTab: StatsTab = 'prod'; tech = 'ext1'; pinned: string | null = null; confirm = '';
  /** Tarjeta de tecnología abierta y ampliación del árbol. */
  card = false; zoom = 1;
  private cat: Category = 'extraccion'; private shownEarned = 0; private shownState: unknown = null;
  private saves: SlotInfo[] | null = null; private report: OfflineReport | null = null; private io = '';
  private panels: Panel[] = []; private wonShown = false; private tipEl = $('tip');

  constructor(readonly app: App, private icons: Record<string, string>) {
    app.onToast = (t, k) => this.toast(t, k);
    app.onPlaced = () => this.refresh();
    app.onOffline = r => { this.report = r; this.open('offline'); };
    const P = (id: string, key: () => string | null, make: () => Parameters<typeof h>[2]) => this.panels.push(new Panel($(id), key, make));
    const live = (f: () => string) => () => (app.playing ? f() : null);
    P('dock', live(() => 'dock'), () => this.dock());
    P('wallet', live(() => 'wallet'), () => this.wallet());
    P('build', () => (app.playing && this.building ? this.cat + TECHS.filter(t => app.s.techs.has(t.id)).length + app.s.unl.buildings.size : null), () => this.buildMenu());
    P('place', () => (app.playing && app.tool.kind !== 'none' ? (app.tool.kind === 'build' ? app.tool.def.id : 'x') + app.pointer.touch : null), () => this.placing());
    P('inspect', () => (app.playing && app.sel && app.sel.def.kind !== 'nexus' ? this.inspectKey(app.sel) : null), () => this.inspector(app.sel!));
    P('modal', () => this.modalKey(), () => this.modalBody());
    P('home', () => (app.playing ? null : 'home' + this.confirm + this.io + (this.saves?.map(s => s.id + s.savedAt).join() ?? '…')), () => this.home());
    void this.loadSaves();
    addEventListener('pointermove', e => { if (!this.tipEl.hidden) this.placeTip(e.clientX, e.clientY); });
    setInterval(() => this.refresh(), 150);
    setInterval(() => this.income(), 1500);
  }
  refresh() {
    if (this.app.playing && this.app.s.won && !this.wonShown) { this.wonShown = true; let seen = false; try { seen = localStorage.getItem('af-won-' + this.app.slot) === '1'; localStorage.setItem('af-won-' + this.app.slot, '1'); } catch { /* sin almacenamiento */ } if (!seen) this.open('win'); }
    if (this.app.tool.kind !== 'none') this.building = false;
    for (const p of this.panels) p.refresh();
    const c = document.body.classList; c.toggle('placing', this.app.tool.kind !== 'none');
    c.toggle('sheet', this.app.playing && (this.building || !!this.modal || (!!this.app.sel && this.app.sel.def.kind !== 'nexus')));
  }
  /** Las ventanas con velo detienen la cámara; las ligeras, no. */
  get blocking() { return !!this.modal && !LIGHT.includes(this.modal); }
  open(m: Modal) {
    if (m) { this.building = false; if (this.app.playing) this.app.stop(); }
    else if (this.modal === 'nexus' && this.app.sel?.def.kind === 'nexus') this.app.sel = null;
    this.modal = m; this.confirm = ''; this.io = ''; this.hideTip(); if (m === 'menu') void this.loadSaves(); this.refresh();
  }
  toggle(m: Modal) { this.open(this.modal === m ? null : m); }
  showNexus(tab?: NexusTab) { if (this.modal === 'nexus' && (!tab || tab === this.nexusTab)) { this.open(null); return; } if (tab) this.nexusTab = tab; if (this.modal !== 'nexus') this.card = false; this.open('nexus'); }
  showStats(tab?: StatsTab) { if (this.modal === 'stats' && (!tab || tab === this.statsTab)) { this.open(null); return; } if (tab) this.statsTab = tab; this.open('stats'); }
  showTech(id: string) { this.tech = id; this.card = true; this.nexusTab = 'tech'; this.open('nexus'); }
  toggleBuild(on = !this.building) { if (this.modal) this.open(null); this.building = on; if (on) { this.app.stop(); this.app.sel = null; } this.hideTip(); this.refresh(); }
  /** Al tocar el mundo se recogen los menús sin bloquear el gesto. */
  closeFloating() { this.building = false; this.hideTip(); if (this.modal && !this.blocking) this.open(null); }
  demolish() { const a = this.app, on = a.tool.kind === 'demolish'; if (this.modal) this.open(null); a.stop(); a.sel = null; this.building = false; if (!on) a.tool = { kind: 'demolish' }; this.hideTip(); this.refresh(); }
  /** Elegir edificio: se cierra el menú y empieza la previsualización. */
  choose(d: BuildingDef, recipe?: string | null) { if (this.modal) this.open(null); this.building = false; this.app.pick(d, recipe); this.hideTip(); sfx('click'); this.refresh(); }
  goTo(e: Ent) { this.app.sel = e; this.app.cam.x = (e.x + e.def.size / 2) * 32; this.app.cam.y = (e.y + e.def.size / 2) * 32; }
  /** Con el menú abierto, 1 a 9 eligen edificio; cerrado, 1 a 6 lo abren por categoría. */
  hotkey(n: number) {
    if (!this.building) { if (CATEGORIES[n]) { this.cat = CATEGORIES[n].id; this.toggleBuild(true); } return; }
    const l = this.list(this.cat); if (l[n] && this.app.s.unl.buildings.has(l[n].id)) this.choose(l[n]);
  }
  private async loadSaves() { try { this.saves = await listSaves(); } catch { this.saves = []; } this.refresh(); }

  // ── Avisos ──
  toast(t: string, kind: 'ok' | 'bad' | 'arcane' = 'ok') {
    const box = $('toasts'); if ([...box.children].some(c => c.textContent === t)) return;
    const e = h('div.toast.' + kind, { role: 'status' }, t); box.append(e); while (box.children.length > 3) box.firstChild!.remove();
    setTimeout(() => e.remove(), kind === 'bad' ? 2600 : 4200);
  }
  float(t: string, x: number, y: number, cls = '') { const e = h('div', { class: 'float ' + cls, style: `left:${x}px;top:${y}px` }, t); document.body.append(e); setTimeout(() => e.remove(), cls ? 1300 : 800); }
  tip(html: () => string): Props {
    return { onpointerenter: (e: PointerEvent) => { if (e.pointerType === 'touch') return; this.tipEl.innerHTML = html(); this.tipEl.hidden = false; this.placeTip(e.clientX, e.clientY); }, onpointerleave: () => this.hideTip() };
  }
  hideTip() { this.tipEl.hidden = true; }
  private placeTip(x: number, y: number) { const r = this.tipEl.getBoundingClientRect(); this.tipEl.style.left = Math.max(6, Math.min(innerWidth - r.width - 6, x + 14)) + 'px'; this.tipEl.style.top = (y + 18 + r.height > innerHeight ? y - r.height - 12 : y + 18) + 'px'; }

  /** Aviso discreto de lo ganado desde el último repaso, sobre el monedero. */
  private income() {
    const a = this.app, e = a.playing ? a.s.ledger.earned : 0, d = e - this.shownEarned, first = this.shownState !== a.s;
    this.shownEarned = e; this.shownState = a.s;
    if (first || d < 1 || document.hidden) return;
    const w = $('wallet').getBoundingClientRect(); this.float(`+${num(d)}`, w.left + 44, w.top + 14, 'gain');
  }

  // ── Piezas ──
  icon(id: string, s = 24, cls = '') { return h('img.pix' + cls, { src: this.icons[id], width: s, height: s, alt: ITEM[id as ItemId]?.name ?? BUILDING[id]?.name ?? '' }); }
  slot(k: ItemId, q: string | (() => string), cls: string | (() => string) = '') {
    return h('span', { class: typeof cls === 'function' ? () => 'slot ' + cls() : 'slot ' + cls, title: ITEM[k].name }, this.icon(k, 24), h('b', null, q));
  }
  cost(c: { cr: number; items: Stock }, n = () => 1) {
    const s = this.app.s;
    return h('span.cost', null, c.cr > 0 && h('span', { class: () => (s.credits >= c.cr * n() ? 'cr' : 'cr lack') }, () => num(c.cr * n()) + ' cr'), entries(c.items).map(([k, q]) => h('span', { class: () => (available(s, k) >= q * n() ? 'need' : 'need lack'), title: ITEM[k].name }, this.icon(k, 18), () => num(q * n()))));
  }
  bar(f: () => number, cls = '') { return h('div.bar.' + (cls || 'plain'), null, h('i', { style: () => `width:${(Math.min(1, f()) * 100).toFixed(1)}%` })); }
  btn(t: string | (() => string), fn: () => void, p: Props & { cls?: string } = {}) { const { cls, ...r } = p; return h('button' + (cls ? '.' + cls.split(' ').join('.') : ''), { type: 'button', ...r, onclick: () => { fn(); this.refresh(); } }, t); }

  // ── Iconos fijos ──
  private hud(id: string, name: string, key: string, on: () => boolean, tip: () => string, fn: () => void, ready?: () => boolean) {
    return h('button', { type: 'button', 'data-hud': id, 'aria-label': name, class: () => 'hud' + (on() ? ' on' : '') + (ready?.() ? ' ready' : ''), ...this.tip(() => `<b>${name}</b> (${key})${tip()}`), onclick: () => { fn(); sfx('click'); } }, h('i', { style: `background-image:url(${this.icons['hud_' + id]})` }));
  }
  private dock() {
    const a = this.app;
    const next = () => {
      const s = a.s, t = this.goal(); if (!t) return '<br>Los cinco niveles están completos';
      if (techStatus(s, t) === 'ready') return `<br>Lista para investigar: ${t.name}`;
      return `<br>Próxima investigación: ${t.name}` + entries(t.need).filter(([k, n]) => (s.history[k] ?? 0) < n).map(([k, n]) => `<br>${ITEM[k].name}: ${num(s.history[k] ?? 0)} de ${num(n)}`).join('') + (s.credits < t.cr ? `<br>Créditos: ${num(s.credits)} de ${num(t.cr)}` : '');
    };
    return [
      this.hud('estadisticas', 'Estadísticas', 'E', () => this.modal === 'stats', () => `<br>${num(earnedPerMinute(a.s))} créditos en el último minuto`, () => this.showStats()),
      this.hud('nexo', 'Nexo', 'N', () => this.modal === 'nexus', next, () => this.showNexus(), () => TECHS.some(t => techStatus(a.s, t) === 'ready')),
      this.hud('construir', 'Construcción', 'B', () => this.building, () => '', () => this.toggleBuild()),
    ];
  }
  private wallet() {
    const a = this.app;
    return [
      h('span.purse', this.tip(() => `<b>${num(a.s.credits)} créditos</b><br>${num(earnedPerMinute(a.s))} ganados en el último minuto`), this.icon('g_moneda', 20), h('b', null, () => num(a.s.credits)), h('small', null, () => { const n = earnedPerMinute(a.s); return n >= 1 ? `+${num(n)}/min` : ''; })),
      h('button.mini', { type: 'button', 'aria-label': 'Menú', ...this.tip(() => '<b>Menú</b> (Esc)<br>Guardar, sonido, ayuda y pausa'), onclick: () => this.toggle('menu') }, this.icon('g_ajustes', 20)),
      h('button.mini.paused', { type: 'button', hidden: () => !a.paused, onclick: () => { a.paused = false; this.refresh(); } }, 'En pausa'),
    ];
  }

  // ── Objetivo ──
  goal(): TechDef | null {
    const s = this.app.s;
    if (this.pinned && !s.techs.has(this.pinned) && techStatus(s, TECH[this.pinned]) !== 'locked') return TECH[this.pinned];
    const l = TECHS.filter(t => ['ready', 'progress'].includes(techStatus(s, t)));
    return l.find(t => techStatus(s, t) === 'ready') ?? l.sort((a, b) => a.level - b.level || TECHS.indexOf(a) - TECHS.indexOf(b))[0] ?? null;
  }
  needs(t: TechDef) {
    const s = this.app.s;
    return h('ul.needs', null, entries(t.need).map(([k, n]) => h('li', { class: () => ((s.history[k] ?? 0) >= n ? 'ok' : '') }, this.icon(k, 20), h('span', null, ITEM[k].name), h('b', null, () => `${num(Math.min(n, s.history[k] ?? 0))} / ${num(n)}`), this.bar(() => (s.history[k] ?? 0) / n))),
      t.cr > 0 && h('li', { class: () => (s.techs.has(t.id) || s.credits >= t.cr ? 'ok' : '') }, h('i.coin'), h('span', null, 'Créditos (se gastan)'), h('b', null, () => (s.techs.has(t.id) ? num(t.cr) : `${num(Math.min(t.cr, s.credits))} / ${num(t.cr)}`)), this.bar(() => (s.techs.has(t.id) ? 1 : s.credits / t.cr))));
  }
  doResearch(t: TechDef) {
    if (!research(this.app.s, t.id)) return;
    sfx('research'); this.toast(`Investigado: ${t.name}`, 'arcane');
    const b = t.unlock?.buildings?.[0]; if (b) this.cat = BUILDING[b].cat;
    void this.app.save();
  }

  // ── Construcción ──
  private list(c: Category) { return BUILDINGS.filter(b => b.cat === c); }
  private buildMenu() {
    const s = this.app.s, by = (b: BuildingDef) => TECHS.find(t => t.unlock?.buildings?.includes(b.id))!;
    return [
      h('header', null, this.badge('construir'), h('h2', null, CATEGORIES.find(c => c.id === this.cat)!.name),
        h('button.mini', { type: 'button', 'aria-label': 'Derribar', ...this.tip(() => '<b>Derribar</b> (X)<br>Recuperas todo el coste.'), onclick: () => this.demolish() }, this.icon('g_derribar', 20)),
        h('button.close', { type: 'button', 'aria-label': 'Cerrar', onclick: () => this.toggleBuild(false) }, '×')),
      h('div.cats', { role: 'tablist' }, CATEGORIES.map((c, i) => h('button', { type: 'button', role: 'tab', 'aria-label': c.name, 'aria-selected': c.id === this.cat ? 'true' : 'false', class: c.id === this.cat ? 'on' : '', ...this.tip(() => `<b>${c.name}</b> (${i + 1})`), onclick: () => { this.cat = c.id; this.hideTip(); this.refresh(); } }, this.icon(c.icon, 32)))),
      h('div.cards', { 'data-scroll': this.cat }, this.list(this.cat).map(b => s.unl.buildings.has(b.id)
        ? h('button', { type: 'button', 'data-build': b.id, class: () => 'card' + (canPay(s, b.cost) ? '' : ' poor'), ...this.tip(() => `<b>${b.name}</b><br>${b.desc}<br>${this.costText(b)}`), onclick: () => this.choose(b) }, this.icon(b.id, 40), h('span', null, b.name), h('em', null, b.desc), this.cost(b.cost))
        : h('button', { type: 'button', 'data-build': b.id, class: 'card locked', ...this.tip(() => `<b>${b.name}</b><br>Bloqueado. Se desbloquea en el Nexo con «${by(b).name}».`), onclick: () => this.showTech(by(b).id) }, this.icon(b.id, 40), h('span', null, b.name), h('em', null, b.desc), h('small', null, this.icon('g_candado', 20), h('span', null, `Nivel ${by(b).level}`), h('span.by', null, by(b).name))))),
    ];
  }
  /** Emblema de cada ventana: el mismo icono que la abre. */
  badge(id: string) { return h('i.badge', { style: `background-image:url(${this.icons['hud_' + id]})` }); }
  private costText(b: BuildingDef) { return `${b.cost.cr} cr` + entries(b.cost.items).map(([k, q]) => ` · ${q} ${ITEM[k].name.toLowerCase()} (tienes ${num(available(this.app.s, k))})`).join(''); }
  /** Barra fina de colocación: lo único que queda en pantalla mientras se construye, aparte de los iconos. */
  private placing() {
    const a = this.app, t = a.tool, touch = a.pointer.touch, cancel = this.glyph('g_cancelar', 'Cancelar', 'Esc', () => a.stop());
    if (t.kind === 'demolish') return [h('b', null, 'Derribar'), h('span.why', null, 'Pulsa o arrastra un área'), cancel];
    if (t.kind !== 'build') return null;
    const d = t.def, io = new Set(flowsOf(d, 0, 0, 0).map(f => f.io)); if (d.kind === 'tunnel') io.add('out');
    const hint = () => a.pinned ? 'Confirma o vuelve a trazar' : d.kind === 'belt' ? 'Arrastra para trazar' : d.kind === 'tunnel' ? 'Arrastra de la entrada a la salida' : touch ? 'Muévelo y tócalo para colocar' : d.kind === 'extractor' ? 'Busca más casillas iluminadas' : 'Haz clic para colocar';
    return [h('b', null, d.name), this.cost(d.cost, () => a.preview()?.n ?? 1),
      h('span', { class: () => 'why' + (a.preview()?.ok === false ? ' bad' : '') }, () => a.preview()?.why || hint()),
      h('span.io-key', null, io.has('in') && h('span', null, h('i.in'), 'Entra'), io.has('out') && h('span', null, h('i.out'), 'Sale')),
      h('span.tools', null,
        d.kind !== 'tunnel' && d.kind !== 'nexus' && this.glyph('g_girar', 'Girar', 'R', () => { a.rot = (a.rot + 1) & 3; }),
        d.kind === 'belt' && this.glyph('g_esquina', 'Cambiar esquina', 'F', () => { a.vertFirst = !a.vertFirst; }),
        h('button', { type: 'button', class: () => 'mini' + (a.repeat ? ' on' : ''), 'aria-label': 'Colocar varios', title: 'Colocar varios seguidos (Mayús)', onclick: () => { a.repeat = !a.repeat; this.refresh(); } }, this.icon('g_repetir', 20)),
        cancel, touch && this.glyph('g_colocar', 'Colocar', '', () => a.confirm()))];
  }
  private glyph(ic: string, name: string, key: string, fn: () => void) { return h('button.mini', { type: 'button', 'aria-label': name, title: key ? `${name} (${key})` : name, onclick: () => { fn(); this.refresh(); } }, this.icon(ic, 20), key && h('kbd', null, key)); }

  // ── Inspector ──
  private inspectKey(e: Ent) {
    const s = this.app.s;
    return [e.id, e.recipe, JSON.stringify(e.upg), JSON.stringify(s.unl.upgrades), s.unl.recipes.size, e.cfg.join(), e.paused, this.confirm,
      e.def.kind === 'store' ? Object.keys(e.out).sort().join() : ''].join('|');
  }
  private inspector(e: Ent) {
    const a = this.app, s = a.s, d = e.def;
    const head = h('header', null, this.icon(d.id, 48), h('div', null, h('h2', null, d.name), h('small', null, d.upgrades ? `Nivel ${levelOf(e)}` : `Tecnología de nivel ${d.level}`)), h('button.close', { type: 'button', 'aria-label': 'Cerrar', onclick: () => { a.sel = null; this.refresh(); } }, '×'));
    const foot = h('footer', null, d.kind !== 'tunnel' && d.kind !== 'nexus' && this.btn('Girar', () => rotate(s, e)), d.kind !== 'nexus' && this.btn('Copiar', () => { a.rot = e.rot; this.choose(d, e.recipe); }), this.btn('Derribar', () => { if (!demolish(s, e)) this.toast('Debe quedar al menos un Nexo', 'bad'); else { sfx('demolish'); a.sel = null; } }, { cls: 'danger' }));
    const body: Parameters<typeof h>[2][] = [];
    if (d.recipes) body.push(...this.machine(e));
    else if (d.kind === 'store') body.push(
      h('p', null, () => `${num(total(e.out))} de ${num(capOf(e))} unidades`), this.bar(() => total(e.out) / capOf(e)),
      h('div.slots', null, ITEMS.filter(i => e.out[i.id]).map(i => this.slot(i.id, () => num(e.out[i.id] ?? 0)))),
      h('div.row', null, this.btn('Recoger todo', () => collect(s, e, 'out'), { title: 'Al inventario' })),
      h('h4', null, 'Qué sirve por las salidas'), this.picker(e, 0, [[null, 'Todo']]), this.upgrades(e));
    else if (d.kind === 'router') body.push(h('p', null, d.desc),
      d.router === 'filter' && [h('h4', null, 'Material que sigue recto'), this.picker(e, 0, [[null, 'Todo']])],
      d.router === 'dist' && ['Frente', 'Derecha', 'Izquierda'].map((n, i) => [h('h4', null, `Salida: ${n.toLowerCase()}`), this.picker(e, i, [['*', 'Resto'], [null, 'Cerrada']])]));
    else if (d.kind === 'belt' || d.kind === 'tunnel') body.push(h('p', null, `Caudal máximo: ${dec(beltRate(e))} objetos por segundo.`), h('p', null, () => { const o = e.isExit ? s.ents.get(e.pair) ?? e : e; return `Transporta ahora ${o.items.length} objetos.`; }));
    else if (d.kind === 'trader') body.push(h('p', null, d.desc), h('p', null, () => `Compradas aquí: ${num(e.made)} unidades.`));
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
        !ext && this.btn('Rellenar', () => { let n = 0; for (const k in j.in) { const id = k as ItemId, m = Math.min(available(s, id), room(e, id)); if (m > 0) { const w = withdraw(s, id, m); store(s, e, id, w.n, w.old); n += w.n; } } if (!n) this.toast('No tienes esos materiales en el inventario', 'bad'); }, { title: 'Desde el inventario' }),
        this.btn('Recoger', () => collect(s, e, 'out'), { title: 'Al inventario' }),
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
    const m = this.modal;
    if (!m || !this.app.playing) return null;
    if (m === 'nexus') return m + nexusKey(this) + this.confirm;
    if (m === 'stats') return m + statsKey(this);
    return m + this.confirm + this.io + audio.on + this.app.slot;
  }
  private modalBody() {
    const m = this.modal!, c = { nexus: () => nexusWindow(this), stats: () => statsWindow(this), help: () => this.help(), menu: () => this.menu(), offline: () => this.offline(), win: () => this.win() }[m]();
    return [!LIGHT.includes(m) && h('div.veil', { onclick: () => this.open(null) }), h('section.window.' + m, { role: 'dialog', 'aria-label': TITLE[m] }, h('header', null, BADGE[m] && this.badge(BADGE[m]!), h('h2', null, TITLE[m]), m === 'nexus' && nexusSum(this), h('button.close', { type: 'button', 'aria-label': 'Cerrar', onclick: () => this.open(null) }, '×')), c)];
  }
  private help() {
    const k = (a: string, b: string) => h('li', null, h('kbd', null, a), b);
    return h('div.scroll.helpgrid', null,
      h('div', null, h('h3', null, 'Primeros pasos'), h('ol', null,
        h('li', null, 'Mantén pulsado sobre árboles y rocas para recoger madera y piedra a mano.'), h('li', null, 'Abre Construcción, abajo a la derecha, y coloca un extractor de madera junto al bosque.'), h('li', null, 'Elige la cinta y arrastra desde el extractor hasta un lado del Nexo. Lo que llega te paga créditos y se queda en tu inventario.'),
        h('li', null, 'Cuando el icono del Nexo brille, hay una investigación lista: ábrelo y pulsa Investigar.'), h('li', null, 'Las máquinas se seleccionan con un clic: ahí eliges receta, mejoras y puedes mover material a mano.'))),
      h('div', null, h('h3', null, 'Consejos'), h('ul', null, h('li', null, 'La previsualización es verde si se puede construir y roja si no. Abajo pone el motivo. Con el dedo: arrastra el edificio para moverlo, el mundo para desplazarte, y pulsa Colocar.'), h('li', null, 'Flecha verde, entra material; flecha amarilla, sale. El borde blanco indica que ya conecta. Una máquina solo acepta los ingredientes de su receta: si mezclas en una cinta algo que no usa, la cinta se atasca.'), h('li', null, 'Las máquinas grandes tienen cinco entradas: úsalas para no mezclar.'), h('li', null, 'Los túneles cruzan cintas, ríos y montañas.'), h('li', null, 'Las ruinas esconden créditos y cristales. Pulsa sobre ellas.'), h('li', null, 'La fábrica sigue trabajando hasta 24 horas con el juego cerrado.'))),
      h('div', null, h('h3', null, 'Controles'), h('ul.keys', null, k('Arrastrar', 'Mover la cámara (también WASD)'), k('Rueda', 'Zoom'), k('R', 'Girar'), k('F', 'Cambiar la esquina de la cinta'), k('Q', 'Copiar el edificio bajo el cursor'), k('X', 'Derribar'), k('B', 'Construcción'), k('1 a 6', 'Abrir una categoría; después, elegir edificio'), k('Esc', 'Cancelar o cerrar (también clic derecho)'), k('Mayús', 'Al colocar, seguir con el mismo edificio'), k('V', 'Mostrar u ocultar productos'), k('Espacio', 'Pausa'), k('C', 'Volver al primer Nexo'), k('N', 'Nexo'), k('E P I', 'Economía, producción, inventario'))));
  }
  private menu() {
    const a = this.app;
    return h('div.scroll', null, h('p', null, () => `${a.slotName} · semilla ${a.s.seed} · guardado automático cada 20 segundos`), h('p.dim', { id: 'version' }, `Versión ${__VERSION__}`), volatile && h('p.warn', null, 'Este navegador no permite guardar datos. Copia la partida antes de cerrar.'),
      h('div.stack', null, this.btn('Seguir jugando', () => this.open(null), { cls: 'primary' }), this.btn('Guardar ahora', () => { void a.save().then(ok => ok && this.toast('Partida guardada')); }), this.btn(() => (a.paused ? 'Reanudar' : 'Pausar'), () => { a.paused = !a.paused; }), this.btn('Cómo se juega', () => this.open('help')), this.btn(() => (audio.on ? 'Silenciar sonido' : 'Activar sonido'), toggleSound), this.btn('Exportar partida', () => { this.io = 'export'; }),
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
      r.contributed.length ? [h('h3', null, 'Contribuido al Nexo'), h('div.grid', null, r.contributed.sort((a, b) => b[1] - a[1]).map(([k, n]) => h('div.cell', null, this.icon(k, 32), h('b', null, num(n)), h('small', null, ITEM[k].name))))] : h('p.dim', null, 'No llegó nada al Nexo. Revisa si hay máquinas bloqueadas o cintas sin conectar.'), this.btn('Continuar', () => this.open(null), { cls: 'primary' }));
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
