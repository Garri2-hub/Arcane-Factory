/** Mini-DOM reactivo: las funciones se reevalúan en cada refresco sin recrear nodos (así no se pierden clics). */
type Dyn<T> = T | (() => T);
type Child = Node | string | number | null | undefined | false | (() => string | number) | Child[];
export type Props = Record<string, unknown> & { onclick?: (e: MouseEvent) => void };

let binds: (() => void)[] = [];
export class Panel {
  private live: (() => void)[] = []; private key: string | null = null;
  constructor(readonly el: HTMLElement, private keyOf: () => string | null, private make: () => Child) {}
  /** Reconstruye solo si cambia la clave; si no, actualiza los valores vivos. */
  refresh() {
    const k = this.keyOf();
    if (k !== this.key) {
      this.key = k;
      const sc = [...this.el.querySelectorAll('[data-scroll]')].map(e => [(e as HTMLElement).dataset.scroll, e.scrollTop, e.scrollLeft] as const);
      this.el.replaceChildren(); this.el.hidden = k === null; this.live = [];
      if (k === null) return;
      const prev = binds; binds = this.live = [];
      append(this.el, this.make());
      binds = prev;
      for (const [n, t, l] of sc) { const e = this.el.querySelector(`[data-scroll="${n}"]`); if (e) { e.scrollTop = t; e.scrollLeft = l; } }
    }
    for (const f of this.live) f();
  }
  invalidate() { this.key = '\u0000'; }
}
function append(p: Node, c: Child) {
  if (c === null || c === undefined || c === false) return;
  if (Array.isArray(c)) c.forEach(x => append(p, x));
  else if (typeof c === 'function') { const t = document.createTextNode(''); let o = ''; const u = () => { const v = String(c()); if (v !== o) t.data = o = v; }; u(); binds.push(u); p.appendChild(t); }
  else p.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
}
function set(e: HTMLElement, k: string, v: unknown) {
  if (k === 'class') e.className = String(v);
  else if (k === 'style') e.style.cssText = String(v);
  else if (k in e && typeof v !== 'string') (e as unknown as Record<string, unknown>)[k] = v;
  else if (v === false || v === null || v === undefined) e.removeAttribute(k); else e.setAttribute(k, String(v));
}
/** h('div.clase', {props}, ...hijos). Una prop función (salvo on*) queda viva. */
export function h(tag: string, props?: Props | null, ...ch: Child[]): HTMLElement {
  const [t, ...cls] = tag.split('.'), e = document.createElement(t);
  if (cls.length) e.className = cls.join(' ');
  for (const k in props) {
    const v = props[k] as Dyn<unknown>;
    if (k.startsWith('on')) (e as unknown as Record<string, unknown>)[k] = v;
    else if (typeof v === 'function') { let o: unknown = Symbol(); const u = () => { const n = (v as () => unknown)(); if (n !== o) set(e, k, (o = n)); }; u(); binds.push(u); }
    else set(e, k, v);
  }
  append(e, ch);
  return e;
}
export const num = (n: number) => (n === Infinity ? '∞' : n >= 1e6 ? (n / 1e6).toLocaleString('es', { maximumFractionDigits: 2 }) + ' M' : n >= 1e5 ? Math.floor(n / 1000).toLocaleString('es') + ' k' : Math.floor(n).toLocaleString('es', { useGrouping: true }));
export const dec = (n: number, d = 1) => n.toLocaleString('es', { maximumFractionDigits: d });
export const dur = (s: number) => (s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
