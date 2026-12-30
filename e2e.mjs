// Pruebas de extremo a extremo con ratón, dedo y teclado reales en Chromium.
// Uso: node e2e.mjs <url> [carpeta de capturas] [escritorio|antigua|movil|390x664|360x640|430x932|844x390]
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const require = createRequire(process.env.PW_DIR ?? import.meta.url);
const { chromium } = require('playwright');
const [, , url = 'http://localhost:5199/', dir = '/tmp', only] = process.argv;
const errs = [], ok = (c, t) => { console.log((c ? '✓ ' : '✗ ') + t); if (!c) process.exitCode = 1; };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function open(opts = {}) {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 860 }, ...opts })).newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url + '#debug'); await p.waitForSelector('#home:not([hidden]) h1', { timeout: 60000 });
  const t = {
    p, ev: (f, a) => p.evaluate(f, a), shot: n => p.screenshot({ path: `${dir}/${n}.png` }), wait: n => p.waitForTimeout(n),
    at: (x, y) => p.evaluate(([x, y]) => window.app.cam.toScreen(x * 32 + 16, y * 32 + 16), [x, y]),
    look: (x, y, z = 1) => p.evaluate(([x, y, z]) => { const c = window.app.cam; c.zoomTo(z, c.w / 2, c.h / 2); c.x = x * 32 + 16; c.y = y * 32 + 16; }, [x, y, z]),
    move: async (x, y) => p.mouse.move(...await t.at(x, y)),
    click: async (x, y) => { await t.move(x, y); await p.mouse.down(); await p.mouse.up(); await t.wait(60); },
    drag: async (x0, y0, x1, y1) => { await t.move(x0, y0); await p.mouse.down(); const [a, c] = await t.at(x0, y0), [d, e] = await t.at(x1, y1); await p.mouse.move((a + d) / 2, (c + e) / 2); await p.mouse.move(d, e); await t.wait(60); await p.mouse.up(); await t.wait(60); },
    choose: async (cat, id) => { await p.click('[data-hud=construir]'); await p.click(`.cats [aria-label="${cat}"]`); await p.click(`[data-build=${id}]`); await t.wait(60); },
    run: sec => p.evaluate(n => { for (let i = 0; i < n; i++) window.sim.step(window.app.s); }, sec * 20),
    state: () => p.evaluate(() => { const { s, tool, hover } = window.app; return { cr: s.credits, inv: { ...s.inventory }, hist: { ...s.history }, earned: s.ledger.earned, ents: s.ents.size, tool: tool.kind, hover, techs: s.techs.size }; }),
  };
  return t;
}
const hidden = (p, s) => p.evaluate(s => !document.querySelector(s) || document.querySelector(s).hidden, s);
const newGame = async t => { await t.p.fill('#gname', 'Prueba'); await t.p.fill('#gseed', '7'); await t.p.click('text=Nueva partida'); await t.p.waitForSelector('.window.help'); await t.p.click('.window.help .close'); await t.wait(300); };
const spot = (p, r) => p.evaluate(r => { const { s } = window.app; let best = null; for (let y = -14; y < 14; y++) for (let x = -16; x < 16; x++) { if (Math.max(Math.abs(x), Math.abs(y)) < 5) continue; let n = 0, free = true; for (let j = -2; j < 4; j++) for (let i = -2; i < 4; i++) if (s.world.isSource(x + i, y + j, r)) n++; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (!s.world.buildable(x + i, y + j)) free = false; if (free && (!best || n > best[2])) best = [x, y, n]; } return best; }, r);

async function escritorio() {
  const t = await open(), { p, ev } = t; await newGame(t); await t.look(0, 0);
  // 1 · Menú superior
  ok(await ev(() => !document.querySelector('#top, #chips, #goal') && ![...document.querySelectorAll('#hud > *')].some(e => !e.hidden && e.getBoundingClientRect().top < innerHeight / 2)), '1. El menú superior ya no existe y nada permanente ocupa la mitad de arriba');
  ok(await ev(() => document.querySelectorAll('.hud').length === 3), '1. Hay exactamente tres iconos'); await t.shot('1-mundo');
  // 2 y 3 · Menú de construcción
  await p.click('[data-hud=construir]'); await t.wait(200); ok(!await hidden(p, '#build'), '2. El icono de construcción abre el menú');
  ok(await ev(() => { const r = document.querySelector('#build').getBoundingClientRect(); return r.width * r.height < innerWidth * innerHeight * 0.15; }), '2. El menú ocupa menos del 15 % de la pantalla');
  const cats = await ev(() => [...document.querySelectorAll('.cats button')].map(b => b.getAttribute('aria-label')));
  ok(cats.join() === 'Extracción,Procesamiento,Manufactura,Transporte,Almacenamiento,Infraestructura', '3. Categorías: ' + cats.join(', '));
  let seen = 0, locked = 0; for (const c of cats) { await p.click(`.cats [aria-label="${c}"]`); const n = await ev(() => [document.querySelectorAll('.card').length, document.querySelectorAll('.card.locked').length]); seen += n[0]; locked += n[1]; }
  ok(seen === 28 && locked === 24, `3. ${seen} edificios repartidos, ${locked} bloqueados con candado`);
  await p.click('.cats [aria-label="Manufactura"]'); await t.shot('2-menu-construccion');
  // 4 y 5 · Elegir cierra el menú y la previsualización sigue al cursor
  await p.click('.cats [aria-label="Extracción"]'); await p.click('[data-build=extractor_madera]'); await t.wait(200);
  ok(await hidden(p, '#build') && !await hidden(p, '#place'), '4. Al elegir un edificio el menú se cierra solo');
  ok((await t.state()).hover !== null, '5. La previsualización aparece al instante');
  const pos = []; for (const [x, y] of [[-6, 2], [5, -4], [8, 6]]) { await t.move(x, y); await t.wait(60); const h = (await t.state()).hover; pos.push(h.x === x && h.y === y); } ok(pos.every(Boolean), '5. La previsualización sigue al cursor en tres puntos');
  // 6 · Girar y cancelar
  const r0 = await ev(() => window.app.rot); await p.keyboard.press('r'); const r1 = await ev(() => window.app.rot); await p.click('#place [aria-label="Girar"]'); ok(r1 === (r0 + 1) % 4 && await ev(() => window.app.rot) === (r0 + 2) % 4, '6. Se gira con R y con el botón');
  await p.keyboard.press('Escape'); ok((await t.state()).tool === 'none' && await hidden(p, '#place'), '6. Escape cancela');
  await t.choose('Extracción', 'extractor_madera'); await p.click('#place [aria-label="Cancelar"]'); ok((await t.state()).tool === 'none', '6. El botón visible cancela'); await ev(() => { window.app.rot = 0; });
  // 7 · Validación: rojo sobre el Nexo, verde junto al bosque
  const [tx, ty] = await spot(p, 'tree'); await t.choose('Extracción', 'extractor_madera');
  const colour = async (x, y) => { await t.move(x, y); await t.wait(250); const [a, c] = await t.at(x, y); const f = await p.screenshot({ clip: { x: a - 14, y: c - 14, width: 28, height: 28 } }); return ev(async src => { const i = new Image(); i.src = src; await i.decode(); const k = document.createElement('canvas'); k.width = k.height = 28; const g = k.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, 28, 28).data; let r = 0, v = 0; for (let n = 0; n < d.length; n += 4) { r += d[n]; v += d[n + 1]; } return r / v; }, 'data:image/png;base64,' + f.toString('base64')); };
  const red = await colour(0, 0), why = await p.textContent('#place .why'), n0 = await t.state(); await t.shot('3-previsualizacion-roja');
  await t.click(0, 0); let s = await t.state(); ok(s.ents === n0.ents && s.cr === n0.cr && s.tool === 'build', `7. Sobre el Nexo no se coloca ni se cobra («${why}») y se puede seguir probando`);
  const green = await colour(tx, ty); await t.shot('4-previsualizacion-verde'); ok(red > 1.3 && green < 0.95, `7. Rojo si no se puede (R/V ${red.toFixed(2)}), verde si se puede (${green.toFixed(2)})`);
  // 8 · Colocar y pagar
  const wood = await ev(([x, y]) => { const { s } = window.app; let n = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (s.world.feat(x + i, y + j) === 1) n += 2; return n; }, [tx, ty]);
  await t.click(tx, ty); s = await t.state(); ok(s.ents === n0.ents + 1 && n0.cr - s.cr === 40 && n0.inv.madera - s.inv.madera === 10 - wood, `8. Se coloca y descuenta 40 cr y 10 de madera (más ${wood} de madera talada)`);
  ok(s.tool === 'none', '8. Al colocar termina el modo construcción');
  // Cinta hasta el Nexo
  const bx = tx + 2; await t.choose('Transporte', 'cinta1'); await t.drag(bx, ty, 0, 0); s = await t.state();
  if (s.tool !== 'none') console.log('  aviso línea:', await p.textContent('#place .why'));
  ok(s.tool === 'none' && s.ents > n0.ents + 3, `8. Una cinta arrastrada se construye entera (${s.ents - n0.ents - 1} tramos)`); await t.shot('5-primera-linea');
  // 11, 12 y 13 · Contribución automática
  const c0 = await t.state(); await t.run(120); await t.wait(300); s = await t.state(); const h = s.hist.madera ?? 0, d = h - (c0.hist.madera ?? 0);
  ok(d > 15 && Math.abs(s.cr - c0.cr - d * 0.8) < 0.01, `11. ${d} de madera contribuidas pagan solas ${(s.cr - c0.cr).toFixed(1)} cr`);
  ok(s.inv.madera - c0.inv.madera === d, '12. El material contribuido sigue en el inventario');
  await ev(() => { window.app.paused = true; }); await p.click('[data-hud=nexo]'); await p.click('.wtabs >> text=Contribuciones'); await t.wait(250); await t.shot('6-nexo-contribuciones');
  const pre = await t.state(), pend = await ev(() => Object.values(window.app.s.fresh).reduce((a, b) => a + b, 0)); if (pend) await p.click('.window.nexus button.primary'); const one = await t.state(); await t.wait(250);
  const dis = await ev(() => document.querySelector('.window.nexus button.primary').disabled); ok(dis && (await t.state()).cr === one.cr, `13. Tras contribuir ${pend} unidades a mano, el botón queda sin nada que pagar`);
  ok(await ev(() => { const { ledger: l, history: h } = window.app.s; return Object.keys(h).every(k => h[k] <= l.produced[k] && l.rewarded[k] <= l.produced[k]); }), '13. Ni el historial ni lo pagado superan lo producido');
  // 9 · Todo el Nexo en su panel
  await p.click('.wtabs >> text=Investigación'); await t.wait(200); ok(await ev(() => document.querySelectorAll('.node').length === 27 && !!document.querySelector('.needs')), '9. Investigación: árbol con 27 tecnologías y requisitos'); await t.shot('7-nexo-investigacion');
  await p.click('.wtabs >> text=Nexos'); await t.wait(200); ok(await ev(() => document.querySelectorAll('.nx').length === 2 && /Conectado/.test(document.querySelector('.nx').textContent)), '9. Nexos: los dos con su estado'); await t.shot('8-nexo-estado');
  await p.keyboard.press('Escape'); await t.look(0, 0); await t.click(0, 0); ok(await ev(() => document.querySelector('.wtabs .on').textContent === 'Nexos'), '9. Pulsar un Nexo del mundo abre ese mismo panel');
  // 10 · Estadísticas contra la simulación
  await p.click('[data-hud=estadisticas]'); await t.wait(200); const cells = (sel, k) => ev(([sel, k]) => { const r = [...document.querySelectorAll(sel + ' tbody tr')].find(r => r.cells[0].textContent.includes(k)); return r && [...r.cells].map(c => c.textContent); }, [sel, k]), es = n => Math.floor(n).toLocaleString('es');
  const L = await ev(() => JSON.parse(JSON.stringify(window.app.s.ledger))); const pr = await cells('.rates', 'Madera'); ok(pr[4] === es(L.produced.madera), `10. Producción total de madera: ${pr[4]}`);
  await t.shot('9-estadisticas-produccion'); await p.click('.wtabs >> text=Inventario'); await t.wait(200); ok((await cells('.invs', 'Madera'))[1] === es((await t.state()).inv.madera), '10. Inventario correcto');
  await p.click('.wtabs >> text=Fábricas'); await t.wait(200); ok((await cells('.fabs', 'Extractor de madera')).slice(1, 3).map(Number).reduce((a, b) => a + b) === 1, '10. Fábricas activas y paradas correctas');
  await p.click('.wtabs >> text=Economía'); await t.wait(200); const ec = await cells('.inc', 'Madera'); ok(ec[2] === es(L.income.madera) && await ev(e => document.querySelectorAll('.tiles .tile b')[2].textContent === e, es(L.earned)), `10. Dinero generado correcto (${ec[2]} cr)`); await t.shot('10-estadisticas-economia');
  await p.click('.wtabs >> text=General'); await t.wait(150); await p.keyboard.press('Escape'); ok(await hidden(p, '#modal'), '10. El panel se cierra con Escape');
  // 14 · Guardar, recargar y offline
  await ev(() => window.app.save()); const g0 = await ev(() => { const { credits, history, ledger, inventory, fresh, ents } = window.app.s; return JSON.stringify([credits, history, ledger.rewarded, ledger.earned, inventory, fresh, ents.size]); });
  await ev(async () => { const d = window.app; d.playing = false; });
  for (let i = 0; i < 2; i++) { await p.reload(); await p.waitForSelector('.cont', { timeout: 60000 }); await p.evaluate(() => { window.app.catchUp = () => {}; const f = window.app.frame.bind(window.app); window.app.frame = () => { window.app.paused = true; f(); }; }); await p.click('.cont'); await t.wait(400); await ev(() => window.app.save()); }
  const g1 = await ev(() => { const { credits, history, ledger, inventory, fresh, ents } = window.app.s; return JSON.stringify([credits, history, ledger.rewarded, ledger.earned, inventory, fresh, ents.size]); }); ok(g0 === g1, '14. Recargar dos veces deja dinero, historial, recompensas e inventario idénticos');
  await p.reload(); await p.waitForSelector('.cont', { timeout: 60000 }); await p.click('.cont'); await t.wait(400);
  const o0 = await t.state(); await ev(async () => { const a = window.app, d = JSON.parse(JSON.stringify(window.sim.serialize(a.s))); d.savedAt -= 7200e3; a.resume(d, a.slot, a.slotName); }); await p.waitForSelector('.window.offline'); const o1 = await t.state(), od = o1.hist.madera - o0.hist.madera; ok(od > 1000 && Math.abs(o1.cr - o0.cr - od * 0.8) < 3, `14. Dos horas sin jugar contribuyen ${od} de madera y se pagan una vez`); await t.shot('11-offline'); await p.keyboard.press('Escape');
  // 16 · Lo anterior: recolectar, investigar, inspector, derribar
  await t.look(0, 0); const tree = await ev(() => { const { s } = window.app; for (let r = 5; r < 12; r++) for (let x = -r; x <= r; x++) for (let y = -6; y < 7; y++) if (s.world.feat(x, y) === 1 && !s.grid.has((x + 1048576) * 2097152 + y + 1048576)) return [x, y]; }); const f0 = await ev(() => window.app.s.fresh.madera ?? 0); await t.click(...tree); ok(await ev(() => window.app.s.fresh.madera ?? 0) > f0, '16. Recolectar a mano sigue funcionando');
  await ev(() => { const { s } = window.app; s.ledger.produced.piedra = (s.ledger.produced.piedra ?? 0) + 30; s.inventory.piedra = (s.inventory.piedra ?? 0) + 30; s.fresh.piedra = 30; }); await p.keyboard.press('n'); await p.click('.wtabs >> text=Contribuciones'); await p.click('.window.nexus button.primary'); await p.click('.wtabs >> text=Investigación'); await p.click('[data-tech=ext1]'); await p.click('aside >> text=Investigar'); await t.wait(200); ok((await t.state()).techs === 1, '16. Investigar desbloquea la tecnología'); await p.keyboard.press('Escape');
  await p.keyboard.press('b'); await p.click('.cats [aria-label="Extracción"]'); ok(await ev(() => !document.querySelector('[data-build=extractor_mineral]').classList.contains('locked')), '16. El edificio desbloqueado pierde el candado'); await p.keyboard.press('Escape');
  await t.click(tx, ty); ok(!await hidden(p, '#inspect'), '16. El inspector de máquinas se abre'); const k0 = await t.state(); await p.click('#inspect >> text=Derribar'); const k1 = await t.state(); ok(k1.ents === k0.ents - 1 && k1.cr >= k0.cr + 40, '16. Derribar devuelve el coste');
  // Fábrica grande
  await ev(() => window.sim.showcase(window.app)); await t.wait(1500); await t.shot('12-fabrica'); await ev(() => { window.app.sel = [...window.app.s.ents.values()].find(e => e.def.id === 'laboratorio'); }); await t.wait(300); await t.shot('13-inspector');
  ok(await ev(() => { const a = document.querySelector('#inspect').getBoundingClientRect(), d = document.querySelector('#dock').getBoundingClientRect(); return a.bottom < d.top && a.top >= 0; }), '16. El inspector no tapa los iconos');
  const fps = await ev(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => (++n, performance.now() - t < 1500 ? requestAnimationFrame(f) : r(n / 1.5)); f(); })); console.log(`  FPS con renderizado por software: ${fps.toFixed(0)}`);
}

/** Mete en IndexedDB una partida real de la versión anterior y la abre como haría cualquiera. */
async function antigua() {
  const t = await open(), { p, ev } = t, d = JSON.parse(readFileSync(new URL('./partida-v1.json', import.meta.url), 'utf8')); d.savedAt = Date.now();
  await ev(d => new Promise((ok, ko) => { const r = indexedDB.open('arcane-factory', 1); r.onsuccess = () => { const x = r.result.transaction('saves', 'readwrite'); x.objectStore('saves').put({ id: 'vieja', name: 'Mi fábrica vieja', savedAt: d.savedAt, level: 3, seed: d.seed, data: d }); x.oncomplete = ok; x.onerror = ko; }; }), d);
  await p.reload(); await p.waitForSelector('.cont', { timeout: 60000 }); await p.click('.cont'); await t.wait(500); const s = await t.state();
  ok(s.ents === d.ents.length && s.techs === d.techs.length, `15. La partida anterior se abre con sus ${s.ents} edificios y ${s.techs} tecnologías`);
  ok(Object.keys(d.history).every(k => s.hist[k] >= d.history[k]), '15. El historial se conserva'); ok(Object.keys(d.reserve).every(k => s.inv[k] >= d.reserve[k]), '15. Reserva y mochila están en el inventario'); ok(s.cr >= d.credits, `15. Créditos: ${Math.floor(d.credits)} antes, ${Math.floor(s.cr)} después`);
  await t.shot('20-partida-antigua'); await ev(() => window.app.save());
  const cr = (await t.state()), rows = () => ev(() => new Promise(ok => { const r = indexedDB.open('arcane-factory', 1); r.onsuccess = () => { const q = r.result.transaction('saves').objectStore('saves').getAll(); q.onsuccess = () => ok(q.result.map(x => [x.id, x.data.v, x.data.credits])); }; }));
  const l = await rows(); ok(l.some(x => x[0] === 'vieja' && x[1] === 2) && l.some(x => x[0] === 'vieja-v1' && x[1] === 1 && x[2] === d.credits), '15. Queda una copia intacta de la partida original');
  await p.reload(); await p.waitForSelector('.cont', { timeout: 60000 }); await p.click('.cont'); await t.wait(400); const z = await t.state(); ok(z.cr - cr.cr < 3000 && z.earned - cr.earned === z.cr - cr.cr || Math.abs((z.earned - cr.earned) - (z.cr - cr.cr)) < 0.01, `15. Volver a abrirla no repite el pago de la actualización (+${Math.round(z.cr - cr.cr)} cr de producción)`);
  const paid = await ev(() => /actualizada/.test(document.querySelector('#toasts').textContent)); ok(!paid, '15. El aviso de actualización solo sale una vez');
}

/** Teléfonos: el de Safari con barras, uno pequeño, uno grande y apaisado. */
const PHONES = [[390, 664], [360, 640], [430, 932], [844, 390]];
const movil = async () => { for (const [w, h] of PHONES) await telefono(w, h); };
async function telefono(W, H) {
  const N = `Móvil ${W}×${H}: `, t = await open({ viewport: { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), { p, ev } = t, shot = n => t.shot(`m${W}-${n}`), tap = s => p.tap(s);
  const cdp = await p.context().newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const drag = async (a, b) => { const [x0, y0] = await t.at(...a), [x1, y1] = await t.at(...b); await touch('touchStart', x0, y0); for (let i = 1; i <= 6; i++) { await touch('touchMove', x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6); await t.wait(16); } await touch('touchEnd'); await t.wait(120); };
  const tapAt = async (x, y) => { await p.touchscreen.tap(...await t.at(x, y)); await t.wait(120); };
  await p.fill('#gname', 'Prueba'); await p.fill('#gseed', '7'); await tap('text=Nueva partida'); await p.waitForSelector('.window.help'); await tap('.window.help .close'); await t.wait(300); await shot('1-mundo');
  const inside = s => ev(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; }, s);
  const share = s => ev(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.width * r.height / (innerWidth * innerHeight); }, s);
  const clash = () => ev(() => { const v = ['#dock', '#wallet', '#place', '#build', '#inspect', '.window'].map(s => document.querySelector(s)).filter(e => e && !e.hidden && e.offsetWidth).map(e => e.getBoundingClientRect()); return v.some((a, i) => v.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)); });
  const cut = s => ev(s => [...document.querySelectorAll(s)].filter(e => e.offsetWidth && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2)).map(e => e.textContent || e.getAttribute('aria-label')), s);
  const small = s => ev(s => [...document.querySelectorAll(s)].filter(e => e.offsetWidth && Math.min(e.offsetHeight, e.offsetWidth) < 40).map(e => e.textContent || e.getAttribute('aria-label')), s);
  ok(await inside('#dock') && await inside('#wallet') && !await clash(), N + 'iconos y monedero caben sin pisarse');
  // Menús
  await tap('[data-hud=construir]'); await t.wait(250); const area = await share('#build'); ok(await inside('#build') && !await clash() && area > 0.72, N + `construcción ocupa el ${Math.round(area * 100)} % de la pantalla sin pisar los iconos`);
  await tap('.cats [aria-label="Manufactura"]'); const over = await ev(() => [...document.querySelectorAll('.card')].some(c => { const k = [...c.children].map(e => e.getBoundingClientRect()), b = c.getBoundingClientRect(); return k.some((r, i) => r.bottom > b.bottom || k.some((q, j) => j > i && r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1)); })); ok(!over, N + 'las tarjetas de edificio no se pisan por dentro');
  const c1 = await cut('.cats button, .card'), c2 = await small('.cats button, .card, #build header button'); ok(!c1.length && !c2.length, N + 'categorías y tarjetas sin textos cortados y con botones grandes' + (c1.length || c2.length ? ': ' + [...c1, ...c2] : '')); await tap('.cats [aria-label="Manufactura"]'); await shot('2-construccion');
  for (const i of ['nexo', 'estadisticas']) { await tap(`[data-hud=${i}]`); await t.wait(250); const a = await share('.window'), x = await small('.wtabs button, .window .close'); ok(await inside('.window') && !await clash() && a > 0.72 && !x.length && !(await cut('.wtabs button')).length, N + `${i} ocupa el ${Math.round(a * 100)} % y se pasa de un menú a otro con un toque`); }
  for (const x of ['Inventario', 'Fábricas', 'Economía', 'General', 'Producción']) { await tap(`.wtabs >> text=${x}`); await t.wait(80); if (!await ev(() => { const e = document.querySelector('.window .scroll'); return e.scrollWidth <= e.clientWidth + 1; })) ok(false, N + `${x} se desborda a lo ancho`); }
  await shot('3-estadisticas'); await tap('[data-hud=estadisticas]'); ok(await hidden(p, '#modal'), N + 'pulsar otra vez el icono cierra la ventana');
  // Colocar un edificio con el dedo
  const [x, y] = await spot(p, 'tree'); await t.look(x, y); await tap('[data-hud=construir]'); await tap('.cats [aria-label="Extracción"]'); await tap('[data-build=extractor_madera]'); await t.wait(250);
  ok(await hidden(p, '#build') && (await t.state()).hover !== null && await inside('#place') && !(await small('#place button')).length && !(await cut('#place button')).length, N + 'elegir cierra el menú y deja la previsualización con la barra de colocación'); await shot('4-colocar');
  const h0 = (await t.state()).hover, cam = () => ev(() => [window.app.cam.x, window.app.cam.y].map(Math.round).join()), k0 = await cam();
  await drag([h0.x, h0.y], [h0.x + 2, h0.y - 2]); let s = await t.state(); ok(s.hover.x === h0.x + 2 && s.hover.y === h0.y - 2 && await cam() === k0, N + 'arrastrar el edificio lo mueve');
  await drag([h0.x - 3, h0.y - 3], [h0.x - 2, h0.y - 2]); ok((await t.state()).hover.x === h0.x + 2 && await cam() !== k0, N + 'arrastrar el mundo mueve la cámara y no el edificio');
  const f0 = await ev(() => JSON.stringify(window.app.flows())); await tap('#place [aria-label="Girar"]'); await t.wait(80); ok(await ev(() => JSON.stringify(window.app.flows())) !== f0, N + 'girar gira también las flechas'); for (let i = 0; i < 3; i++) await tap('#place [aria-label="Girar"]'); ok(await ev(() => JSON.stringify(window.app.flows())) === f0, N + 'cuatro giros vuelven al principio');
  await t.look(x, y); const e0 = (await t.state()).ents; await tapAt(x, y); s = await t.state(); ok(s.tool === 'build' && s.ents === e0 && s.hover.x === x && s.hover.y === y, N + 'un toque lleva la previsualización allí sin construir'); await tap('#place [aria-label="Colocar"]'); await t.wait(120); s = await t.state(); ok(s.ents === e0 + 1 && s.tool === 'none', N + 'Colocar construye y vuelve al mundo');
  // Cintas: se trazan, se revisan y se confirman
  const line = await ev(([x, y]) => { const { s } = window.app; for (let r = 0; r < 14; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { let f = true; for (let a = 0; a < 4 && f; a++) for (let b = 0; b < 3; b++) if (!s.world.buildable(x + i + a, y + j + b) || s.world.feat(x + i + a, y + j + b) || s.grid.has((x + i + a + 1048576) * 2097152 + y + j + b + 1048576)) f = false; if (f) return [x + i, y + j]; } }, [0, 6]);
  await t.look(line[0] + 1, line[1] + 2); await tap('[data-hud=construir]'); await tap('.cats [aria-label="Transporte"]'); await tap('[data-build=cinta1]'); await t.wait(100);
  const e1 = (await t.state()).ents; await drag(line, [line[0] + 3, line[1] + 2]); s = await t.state(); const p0 = await ev(() => JSON.stringify(window.app.path())); ok(s.ents === e1 && s.tool === 'build' && await ev(() => window.app.pinned && window.app.path().length === 6), N + 'soltar una cinta la deja en previsualización, sin construir'); await shot('5-cinta');
  await tap('#place [aria-label="Cambiar esquina"]'); await t.wait(60); ok(await ev(() => JSON.stringify(window.app.path())) !== p0, N + 'la esquina se puede cambiar antes de confirmar');
  await tap('#place [aria-label="Colocar"]'); await t.wait(120); s = await t.state(); ok(s.ents === e1 + 6 && s.tool === 'none', N + 'Colocar construye la cinta entera');
  await tap('[data-hud=construir]'); await tap('[data-build=cinta1]'); await drag([line[0], line[1]], [line[0] + 1, line[1]]); await tap('#place [aria-label="Cancelar"]'); s = await t.state(); ok(s.tool === 'none' && s.ents === e1 + 6 && await ev(() => !window.app.drag && !window.app.pinned), N + 'Cancelar descarta el trazo');
  await ev(() => { window.app.s.credits = 9999; }); await t.look(6, 6); await tap('[data-hud=construir]'); await tap('.cats [aria-label="Infraestructura"]'); await tap('[data-build=comercio]'); await tap('#place [aria-label="Colocar varios"]'); ok(await ev(() => window.app.repeat), N + 'se pueden colocar varios seguidos'); await tap('#place [aria-label="Cancelar"]');
  // Inspector
  await t.look(x, y); await tapAt(x, y); await t.wait(150); ok(await inside('#inspect') && !await clash() && !(await small('#inspect button')).length, N + 'el inspector cabe'); await shot('6-inspector'); await tap('#inspect .close');
  // Árbol
  await tap('[data-hud=nexo]'); await t.wait(350); const tr = await ev(() => { const b = document.querySelector('.tree').getBoundingClientRect(), n = [...document.querySelectorAll('.node')]; return { n: n.length, seen: n.filter(e => { const r = e.querySelector('.ico').getBoundingClientRect(); return r.left >= b.left && r.right <= b.right + 1 && r.top >= b.top && r.bottom <= b.bottom + 1; }).length, links: document.querySelectorAll('.canvas > svg > path[d]').length, wide: document.querySelector('.tree').scrollWidth <= document.querySelector('.tree').clientWidth + 1 }; });
  ok(tr.n === 27 && tr.seen >= 22 && tr.wide && tr.links > 25, N + `árbol: ${tr.seen} de ${tr.n} tecnologías a la vista sin desplazarse y ${tr.links} conexiones`); const nc = await cut('.node > span, .bh'); ok(!nc.length, N + 'nombres completos' + (nc.length ? ': ' + nc : '')); await shot('7-arbol');
  for (const id of ['ext1', 'mec3', 'con5']) { if (!await ev(id => !!document.querySelector(`[data-tech=${id}]`), id)) { ok(false, 'no existe ' + id); continue; } await tap(`[data-tech=${id}]`); await t.wait(250); const r = await ev(id => { const n = document.querySelector(`[data-tech=${id}] .ico`).getBoundingClientRect(), c = document.querySelector('aside').getBoundingClientRect(), b = document.querySelector('.tree').getBoundingClientRect(); return { hit: n.right > c.left && n.bottom > c.top + 1, out: n.top < b.top + 24 || n.left < b.left - 1, heads: [...document.querySelectorAll('aside h4')].map(h => h.textContent), card: innerWidth && c.width > 0 }; }, id); ok(r.card && !r.hit && !r.out && r.heads.includes('Materiales contribuidos') && r.heads.includes('Requisitos previos') && r.heads.length > 2, N + `tarjeta de ${id} sin tapar su nodo: ${r.heads.join(', ')}`); if (id === 'mec3') await shot('8-tarjeta'); }
  await tap('aside .close'); await t.wait(100); ok(await ev(() => !document.querySelector('aside').offsetWidth && !document.querySelector('#modal').hidden), N + 'la tarjeta se cierra y el árbol sigue ahí');
  await tap('.zoom [aria-label="Ampliar"]'); await t.wait(100); ok(await ev(() => { const e = document.querySelector('.tree'); return e.scrollWidth > e.clientWidth; }), N + 'el árbol se amplía'); await shot('9-ampliado'); await tap('.zoom [aria-label="Alejar"]');
  await tap('.wtabs >> text=Contribuciones'); await t.wait(150); await shot('a-contribuciones'); await tap('.window .close');
  // Guardado
  await ev(() => window.app.save()); const g = (await t.state()).ents; await p.reload(); await p.waitForSelector('.cont', { timeout: 60000 }); await tap('.cont'); await t.wait(400); ok((await t.state()).ents === g, N + 'al recargar siguen todos los edificios'); await p.close();
}
const all = { escritorio, antigua, movil }, one = Object.fromEntries(PHONES.map(([w, h]) => [`${w}x${h}`, () => telefono(w, h)]));
for (const k of only ? [only] : Object.keys(all)) { try { await { ...all, ...one }[k](); } catch (e) { ok(false, `${k}: ${e.message.split('\n')[0]} ${e.stack.split('\n').find(l => l.includes('e2e.mjs')) ?? ''}`); } }
ok(!errs.length, 'Sin errores en la consola' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ') : ''));
await b.close();
