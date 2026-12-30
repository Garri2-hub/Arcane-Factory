import { BUILDING } from './buildings';
import { ITEM, type ItemId } from './items';
import { EXTRACTION, RECIPE } from './recipes';
import { BRANCHES, LEVELS, PREV_LEVEL_TECHS, TECH, TECHS, type TechDef } from './techs';
import { UPGRADE, type UpgradeId } from './upgrades';
import { entries } from './types';
import { jobOf } from './machines';
import { levelOpen, techProgress, techsOfLevel, techStatus } from './progression';
import { h, Panel } from './dom';
import type { UI } from './ui';

/** Icono que representa a una tecnología: su edificio, su primer producto o la mejora que abre. */
export function techIcon(t: TechDef): string {
  const u = t.unlock;
  return u?.buildings?.[0] ?? (u?.recipes ? Object.keys(jobOf(u.recipes[0]).out)[0] : u?.upgrades ? 'g_mejora' : 'g_estrella');
}
const PLAY = LEVELS.filter(l => l.ready), SVG = 'http://www.w3.org/2000/svg';
const cell = (level: number, branch: string) => TECHS.filter(t => t.level === level && t.branch === branch);
const STATUS = { done: 'Investigada', ready: 'Lista para investigar', progress: 'Disponible', locked: 'Bloqueada' } as const;
/** Puntos de corte para que los nombres largos no se recorten en columnas estrechas. */
const soft = (n: string) => n.replace(/\S{12,}/g, w => w.replace(/(ciones|ción|tura|neas|mos)$/, '\u00ad$1'));
const zooms = [1, 1.35, 1.8];

/**
 * Árbol completo en el espacio que haya: en vertical las ramas son columnas y los niveles bajan;
 * en apaisado los niveles avanzan hacia la derecha. Las conexiones son los requisitos reales de cada tecnología.
 */
export function techTree(ui: UI) {
  const s = ui.app.s;
  const nodes = new Map(TECHS.map(t => [t.id, h('button', {
    type: 'button', 'data-tech': t.id, 'aria-label': () => `${t.name}: ${STATUS[techStatus(s, t)]}`,
    class: () => { const sel = ui.card && ui.tech === t.id, rel = ui.card && (t.pre.includes(ui.tech) || TECH[ui.tech].pre.includes(t.id)); return `node ${techStatus(s, t)}${sel ? ' cur' : rel ? ' rel' : ''}`; },
    onclick: () => { if (ui.card && ui.tech === t.id && !wrap.classList.contains('wide')) ui.card = false; else { ui.tech = t.id; ui.card = true; } ui.refresh(); show(); },
  }, h('i.ico', null, ui.icon(techIcon(t), 32), h('i.lock', null, ui.icon('g_candado', 20)), h('i.tick', null, ui.icon('g_colocar', 20))), h('span', null, soft(t.name)), h('i.mini-bar', { hidden: () => techStatus(s, t) !== 'progress' }, h('i', { style: () => `width:${(techProgress(s, t) * 100).toFixed(0)}%` })))]));
  const svg = document.createElementNS(SVG, 'svg');
  svg.innerHTML = '<defs>' + ['off', 'on', 'hot'].map(c => `<marker id="mk-${c}" class="${c}" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L6 3L0 6z"/></marker>`).join('') + '</defs>';
  const links = TECHS.flatMap(t => t.pre.map(p => { const e = document.createElementNS(SVG, 'path'); svg.append(e); return { p, t: t.id, e }; }));
  const paint = () => { for (const l of links) { const c = ui.card && (l.p === ui.tech || l.t === ui.tech) ? 'hot' : s.techs.has(l.p) ? 'on' : 'off'; if (l.e.getAttribute('class') !== c) { l.e.setAttribute('class', c); l.e.setAttribute('marker-end', `url(#mk-${c})`); if (c === 'hot') svg.append(l.e); } } return ''; };
  const heads = BRANCHES.map(b => h('div.bh', { title: b.name }, b.short)), levels = PLAY.map(l => h('div', { class: () => 'lh' + (levelOpen(s, l.n) ? ' open' : ''), title: l.name }, h('b', null, String(l.n)), h('span', null, l.name)));
  const bands = [0, 1, 2, 3, 4].map(() => h('div.band'));
  const canvas = h('div.canvas', { 'data-paint': paint }, bands, svg as unknown as HTMLElement, levels, heads, [...nodes.values()]);
  const tree = h('div.tree', null, canvas);
  const zoom = (d: number) => { const i = zooms.indexOf(ui.zoom) + d; if (!zooms[i]) return; const k = zooms[i] / ui.zoom, cx = tree.scrollLeft + tree.clientWidth / 2, cy = tree.scrollTop + tree.clientHeight / 2; ui.zoom = zooms[i]; layout(); tree.scrollLeft = cx * k - tree.clientWidth / 2; tree.scrollTop = cy * k - tree.clientHeight / 2; ui.refresh(); };
  const tools = h('div.zoom', null,
    h('button.mini', { type: 'button', 'aria-label': 'Alejar', disabled: () => ui.zoom === zooms[0], onclick: () => zoom(-1) }, '−'),
    h('button.mini', { type: 'button', 'aria-label': 'Ampliar', disabled: () => ui.zoom === zooms[2], onclick: () => zoom(1) }, '+'));
  const card = h('aside', { hidden: () => !ui.card }), panel = new Panel(card, () => (ui.card ? ui.tech + techStatus(s, TECH[ui.tech]) + levelOpen(s, TECH[ui.tech].level) + ui.pinned : null), () => details(ui, TECH[ui.tech], () => { ui.card = false; ui.refresh(); show(); }));
  const legend = h('div.legend', null, (['done', 'ready', 'progress', 'locked'] as const).map(k => h('span', { class: 'lg ' + k }, h('i'), { done: 'Hecha', ready: 'Lista', progress: 'Disponible', locked: 'Bloqueada' }[k])), h('span.lg', { title: LEVELS.filter(l => !l.ready).map(l => `${l.n}. ${l.name}`).join('\n') }, 'Niveles 6 a 10: próximamente'));
  const wrap = h('div.techwrap', { 'data-card': () => { panel.refresh(); return ui.card ? '1' : '0'; } }, h('div.treebox', null, tree, h('div.treefoot', null, legend, tools)), card);
  // Los rótulos de ramas y niveles acompañan al desplazamiento cuando el árbol está ampliado.
  tree.onscroll = () => { canvas.style.setProperty('--sx', tree.scrollLeft + 'px'); canvas.style.setProperty('--sy', tree.scrollTop + 'px'); };

  /** Con la tarjeta abierta, el nodo elegido queda siempre a la vista. */
  function show() {
    const n = nodes.get(ui.tech)!, over = ui.card && !wrap.classList.contains('wide') ? card.getBoundingClientRect() : null, box = tree.getBoundingClientRect(), port = wrap.classList.contains('tall');
    canvas.style.marginBottom = over && port ? Math.max(0, box.bottom - over.top) + 'px' : '0'; canvas.style.marginRight = over && !port ? Math.max(0, box.right - over.left) + 'px' : '0';
    if (!ui.card) return;
    const r = n.getBoundingClientRect(), right = over && !port ? over.left : box.right, low = over && port ? over.top : box.bottom;
    if (r.bottom > low) tree.scrollTop += r.bottom - low + 6; else if (r.top < box.top + 32) tree.scrollTop -= box.top + 32 - r.top;
    if (r.right > right) tree.scrollLeft += r.right - right + 6; else if (r.left < box.left + 26) tree.scrollLeft -= box.left + 26 - r.left;
  }
  function layout() {
    const W0 = tree.clientWidth, H0 = tree.clientHeight; if (!W0 || !H0) return;
    const tall = H0 > W0 * 0.95, z = ui.zoom; wrap.classList.toggle('tall', tall);
    // 7 pasos en un eje: hay dos parejas de tecnologías que comparten nivel y rama.
    const rows = tall ? PLAY.map(l => Math.max(...BRANCHES.map(b => cell(l.n, b.id).length))) : BRANCHES.map(b => Math.max(...PLAY.map(l => cell(l.n, b.id).length)));
    const slots = rows.reduce((a, b) => a + b), gx = tall ? 24 : Math.min(112, W0 * 0.12), gy = 26, side0 = !tall && (W0 - gx) / 5 >= 104 && (H0 - gy) / slots < 74;
    const cw = Math.max(60, (W0 - gx) / 5) * z, sh = Math.max(side0 ? 38 : 58, (H0 - gy - 2) / slots) * z;
    const ico = Math.round(side0 ? Math.min(34 * z, sh - 6) : Math.max(29, Math.min(52 * z, sh - 29 * Math.min(z, 1.2), cw - 14))), side = side0;
    canvas.style.width = gx + cw * 5 + 'px'; canvas.style.height = gy + sh * slots + 'px'; canvas.style.setProperty('--ico', ico + 'px'); canvas.classList.toggle('side', side); canvas.classList.toggle('zoomed', z > 1); canvas.classList.toggle('tight', cw < 69);
    svg.setAttribute('width', String(gx + cw * 5)); svg.setAttribute('height', String(gy + sh * slots));
    const place = (e: HTMLElement, x: number, y: number, w: number, hh: number) => { e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = w + 'px'; e.style.height = hh + 'px'; };
    let y = gy; const top: number[] = []; rows.forEach((n, i) => { top.push(y); place(bands[i], 0, y, gx + cw * 5, n * sh); y += n * sh; });
    const colH = tall ? heads : levels, rowH = tall ? levels : heads;
    colH.forEach((e, i) => { place(e, gx + cw * i, 0, cw, gy); e.classList.add('col'); e.classList.remove('row'); }); rowH.forEach((e, i) => { place(e, 0, top[i], gx, rows[i] * sh); e.classList.add('row'); e.classList.remove('col'); });
    const at: Record<string, [number, number]> = {}; // centro del icono
    PLAY.forEach((l, li) => BRANCHES.forEach((b, bi) => { const c = cell(l.n, b.id), r = tall ? li : bi, k = tall ? bi : li; c.forEach((t, i) => {
      const Y = top[r] + (rows[r] * sh) / c.length * i + ((rows[r] * sh) / c.length - sh) / 2, X = gx + cw * k; place(nodes.get(t.id)!, X + 1, Y + 1, cw - 2, sh - 2);
      at[t.id] = side ? [X + 5 + ico / 2, Y + sh / 2] : [X + cw / 2, Y + 4 + ico / 2];
    }); }));
    const R = ico / 2 + 1;
    for (const l of links) {
      const [ax, ay] = at[l.p], [bx, by] = at[l.t]; let d: string;
      if (tall) {
        if (by - ay > ico + 10) { const y0 = ay + R, y1 = by - R - 1, k = Math.max(12, (y1 - y0) / 2); d = `M${ax} ${y0}C${ax} ${y0 + k} ${bx} ${y1 - k} ${bx} ${y1}`; }
        else { const sx = Math.sign(bx - ax); d = `M${ax + sx * R} ${ay}C${(ax + bx) / 2} ${ay} ${(ax + bx) / 2} ${by} ${bx - sx * (R + 1)} ${by}`; if (Math.abs(bx - ax) > cw * 1.5) { const m = Math.min(ay, by) - R - 5; d = `M${ax} ${ay - R}C${ax} ${m - 4} ${bx} ${m - 4} ${bx} ${by - R - 1}`; } }
      } else if (bx - ax > ico + 10) { // Con el nombre al lado, la línea nace al final del texto para no tacharlo.
        const x0 = side ? ax - ico / 2 - 4 + Math.min(cw - 10, ico + 13 + nodes.get(l.p)!.children[1].getBoundingClientRect().width) : ax + R, x1 = bx - R - 1, k = Math.max(side ? 5 : 12, (x1 - x0) / 2); d = `M${x0} ${ay}C${x0 + k} ${ay} ${x1 - k} ${by} ${x1} ${by}`; }
      else { const m = Math.min(ax, bx) - R - Math.min(18, Math.abs(by - ay) / 6) - 3; d = `M${ax - R} ${ay}C${m} ${ay} ${m} ${by} ${bx - R - 1} ${by}`; }
      l.e.setAttribute('d', d);
    }
  }
  new ResizeObserver(() => { const w = wrap.clientWidth, was = wrap.classList.contains('wide'); wrap.classList.toggle('wide', w >= 860); if (w >= 860 && !was) { ui.card = true; ui.refresh(); } layout(); show(); }).observe(wrap);
  return wrap;
}

/** Tarjeta con todo lo que hace falta saber de una tecnología. Sale íntegramente de los datos del juego. */
function details(ui: UI, t: TechDef, close: () => void) {
  const s = ui.app.s, st = techStatus(s, t), u = t.unlock, next = TECHS.filter(o => o.pre.includes(t.id));
  const link = (o: TechDef) => h('button', { type: 'button', class: 'chip ' + techStatus(s, o), onclick: () => { ui.tech = o.id; ui.refresh(); (document.querySelector(`[data-tech=${o.id}]`) as HTMLElement | null)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }, ui.icon(techIcon(o), 20), o.name);
  const made = (r: string) => { const j = jobOf(r), x = EXTRACTION[r]; return h('li', null, h('b', null, x ? `Extraer ${ITEM[x.item].name.toLowerCase()}` : RECIPE[r].name), h('span.flow', null, entries(j.in).map(([k, n]) => ui.slot(k, String(n))), !x && h('i.arrow'), entries(j.out).map(([k, n]) => ui.slot(k as ItemId, String(n))))); };
  const bonus = t.bonus && [t.bonus.extraccion && `+${t.bonus.extraccion * 100} % de extracción`, t.bonus.produccion && `+${t.bonus.produccion * 100} % de producción`, t.bonus.venta && `+${Math.round(t.bonus.venta * 100)} % de recompensas`].filter(Boolean).join(', ');
  return [
    h('header', null, ui.icon(techIcon(t), 40), h('div', null, h('h3', null, t.name), h('small', null, `Nivel ${t.level} · ${BRANCHES.find(b => b.id === t.branch)!.name}`)), h('button.close', { type: 'button', 'aria-label': 'Cerrar tarjeta', onclick: close }, '×')),
    h('div.cardbody', { 'data-scroll': 'techcard' + t.id },
      h('p', null, t.desc),
      st === 'done' ? h('p.ok', null, 'Investigada') : h('div.row', null, ui.btn('Investigar', () => ui.doResearch(t), { cls: 'primary', disabled: () => techStatus(s, t) !== 'ready' }), st !== 'locked' && (ui.pinned === t.id ? h('small.ok', null, 'La estás siguiendo') : ui.btn('Seguir', () => { ui.pinned = t.id; }, { cls: 'ghost', title: 'Mostrarla como próxima investigación' }))),
      h('h4', null, 'Materiales contribuidos'), ui.needs(t),
      h('h4', null, 'Requisitos previos'),
      t.pre.length || t.level > 1 ? h('div.chips', null, t.pre.map(p => link(TECH[p])), t.level > 1 && h('small', { class: levelOpen(s, t.level) ? 'ok' : 'warn' }, `${PREV_LEVEL_TECHS} tecnologías de nivel ${t.level - 1} (tienes ${techsOfLevel(s, t.level - 1)})`)) : h('small.dim', null, 'Ninguno'),
      u?.buildings && [h('h4', null, 'Edificios que desbloquea'), h('ul.gets', null, u.buildings.map(b => h('li.bd', null, ui.icon(b, 36), h('div', null, h('b', null, BUILDING[b].name), h('small', null, BUILDING[b].desc)))))],
      u?.recipes && [h('h4', null, 'Permite producir'), h('ul.gets', null, u.recipes.map(made))],
      (u?.upgrades || bonus) && [h('h4', null, 'Mejoras'), h('ul.gets', null, Object.entries(u?.upgrades ?? {}).map(([k, n]) => h('li', null, h('b', null, `${UPGRADE[k as UpgradeId].name}, nivel ${n}`), h('small', null, `${UPGRADE[k as UpgradeId].desc} por nivel`))), bonus && h('li', null, h('b', null, 'Bonificación global'), h('small', null, bonus)))],
      next.length > 0 && [h('h4', null, 'Abre el camino a'), h('div.chips', null, next.map(link))],
      h('small.dim', null, 'Los materiales salen del historial del Nexo y no se gastan.')),
  ];
}
