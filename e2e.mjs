// Prueba de extremo a extremo con ratón y teclado reales en Chromium. Uso: node e2e.mjs <url> [carpeta de capturas]
import { createRequire } from 'module';
const require = createRequire(process.env.PW_DIR ?? import.meta.url);
const { chromium } = require('playwright');
const [, , url = 'http://localhost:5199/', dir = '/tmp'] = process.argv;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
const ok = (c, t) => { console.log((c ? '✓ ' : '✗ ') + t); if (!c) process.exitCode = 1; };
const shot = n => p.screenshot({ path: `${dir}/${n}.png` });
const ev = (f, a) => p.evaluate(f, a);
const t0 = Date.now();
await p.goto(url + '#debug'); await p.waitForSelector('#home:not([hidden]) h1', { timeout: 60000 });
console.log(`Arranque: ${Date.now() - t0} ms`);
await p.waitForTimeout(1500); await shot('1-inicio');
await p.fill('#gname', 'Prueba'); await p.fill('#gseed', '7'); await p.click('text=Nueva partida');
await p.waitForSelector('.window.help'); await shot('2-ayuda'); await p.keyboard.press('Escape');

// Coordenadas de pantalla de una casilla, moviendo antes la cámara.
const look = (x, y, z = 1) => ev(([x, y, z]) => { const c = window.app.cam; c.zoomTo(z, c.w / 2, c.h / 2); c.x = x * 32 + 16; c.y = y * 32 + 16; }, [x, y, z]);
const at = (x, y) => ev(([x, y]) => window.app.cam.toScreen(x * 32 + 16, y * 32 + 16), [x, y]);
const click = async (x, y) => { const [a, c] = await at(x, y); await p.mouse.move(a, c); await p.mouse.down(); await p.mouse.up(); };
const drag = async (x0, y0, x1, y1) => { const [a, c] = await at(x0, y0), [d, e] = await at(x1, y1); await p.mouse.move(a, c); await p.mouse.down(); await p.mouse.move((a + d) / 2, (c + e) / 2); await p.mouse.move(d, e); await p.waitForTimeout(80); await p.mouse.up(); };
const card = async (tab, n) => { await p.click(`.tabs >> text="${tab}"`); await p.click(`.card >> text="${n}"`); };
// Mejor sitio para un extractor en el entorno del Nexo.
const spot = r => ev(r => { const { s } = window.app; let best = null; for (let y = -20; y < 20; y++) for (let x = -20; x < 20; x++) { if (Math.max(Math.abs(x), Math.abs(y)) < 5) continue; let n = 0, free = true; for (let j = -2; j < 4; j++) for (let i = -2; i < 4; i++) if (s.world.isSource(x + i, y + j, r)) n++; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (!s.world.buildable(x + i, y + j)) free = false; if (free && (!best || n > best[2])) best = [x, y, n]; } return best; }, r);

const [tx, ty] = await spot('tree'); await look(0, 0, 1);
await card('Extracción', 'Extractor de madera'); await click(tx, ty); await p.keyboard.press('Escape');
ok(await ev(() => [...window.app.s.ents.values()].some(e => e.def.id === 'extractor_madera')), 'Se construye un extractor con el ratón');
// Cinta arrastrando desde la salida hasta dentro del Nexo.
await card('Transporte', 'Cinta básica');
const ex = await ev(() => { const e = [...window.app.s.ents.values()].find(e => e.def.id === 'extractor_madera'); return [e.x, e.y]; });
await drag(ex[0] + 2, ex[1], ex[0] + 2, 0); await drag(ex[0] + 2, 0, ex[0] + 2 < 0 ? -1 : 1, 0);
await p.keyboard.press('Escape'); await shot('3-primera-linea');
// Recolección manual.
const tree = await ev(() => { const { s } = window.app; for (let r = 4; r < 20; r++) for (let x = -r; x <= r; x++) for (let y = -6; y < 8; y++) if (s.world.feat(x, y) === 1 && !s.grid.has((x + 1048576) * 2097152 + y + 1048576)) return [x, y]; });
await click(...tree); ok(await ev(() => window.app.s.backpack.madera > 0), 'Un clic en un árbol recoge madera');
await ev(async () => { const { step } = window.sim; for (let i = 0; i < 20 * 120; i++) step(window.app.s); });
await p.waitForTimeout(400);
const wood = await ev(() => window.app.s.history.madera ?? 0); ok(wood > 20, `La cinta entrega madera al Nexo (${wood} en 2 min)`);
await p.keyboard.press('t'); await p.waitForSelector('.window.tech'); await p.waitForTimeout(300); await shot('4-tecnologias'); await p.keyboard.press('Escape');

// Guardado y recarga reales con IndexedDB.
await ev(() => window.app.save()); const before = await ev(() => [window.app.s.ents.size, window.app.s.history.madera]);
await ev(() => { window.app.playing = false; }); await p.reload(); await p.waitForSelector('.cont', { timeout: 60000 }); await p.click('.cont'); await p.waitForTimeout(700);
const after = await ev(() => [window.app.s.ents.size, window.app.s.history.madera]);
ok(before[0] === after[0] && after[1] >= before[1], `Al recargar se recupera la partida (${before} → ${after})`);
// Offline: envejece la partida guardada 2 horas.
await ev(async () => { const a = window.app; await a.save(); const d = JSON.parse(JSON.stringify(window.sim.serialize(a.s))); d.savedAt -= 7200e3; a.resume(d, a.slot, a.slotName); });
await p.waitForSelector('.window.offline'); await shot('5-offline'); ok(await ev(() => window.app.s.history.madera > 1500), 'Producción offline de 2 h: ' + await ev(() => window.app.s.history.madera));
await p.keyboard.press('Escape');

// Fábrica grande de demostración con todo desbloqueado, para capturas y rendimiento.
await ev(() => window.sim.showcase(window.app)); await p.waitForTimeout(3500);
await shot('6-fabrica');
await look(8, -6, 2); await p.waitForTimeout(900); await shot('7-detalle');
await look(8, 0, 0.35); await p.waitForTimeout(2500); await shot('8-lejos');
const vis = await ev(() => window.scene.stats); ok(vis.items > 100, `Objetos visibles con el zoom al mínimo: ${vis.items}`);
await look(13, 11, 1.5); await p.waitForTimeout(900); await shot('10-talleres'); await look(4, 9, 1.5);
await ev(() => { window.app.sel = [...window.app.s.ents.values()].find(e => e.def.id === 'laboratorio'); }); await p.waitForTimeout(500); await shot('9-inspector');
for (const [k, n] of [['i', 'inventario'], ['e', 'economia'], ['p', 'produccion']]) { await p.keyboard.press(k); await p.waitForTimeout(350); await shot('m-' + n); await p.keyboard.press('Escape'); }
const fps = await ev(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => (++n, performance.now() - t < 2000 ? requestAnimationFrame(f) : r(n / 2)); f(); })); console.log(`FPS con renderizado por software: ${fps}`);
await ev(() => { window.app.sel = null; }); await look(8, 2, 1); await card('Producción', 'Fundición'); await p.mouse.move(700, 430); await p.waitForTimeout(250); await shot('11-fantasma'); await p.keyboard.press('Escape');
await ev(() => { window.app.sel = [...window.app.s.ents.values()].find(e => e.def.kind === 'nexus'); }); await p.waitForTimeout(300); await shot('12-nexo');
// Móvil.
const m = await b.newPage({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); m.on('pageerror', e => errs.push('móvil: ' + e.message));
await m.goto(url + '#debug'); await m.waitForSelector('#home h1', { timeout: 60000 }); await m.waitForTimeout(800); await m.screenshot({ path: `${dir}/a-movil-inicio.png` });
await m.click('text=Nueva partida'); await m.waitForTimeout(500); await m.click('.window .close'); await m.waitForTimeout(900); await m.screenshot({ path: `${dir}/b-movil.png` });
ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Sin desbordes horizontales en móvil');
ok(!errs.length, 'Sin errores de consola' + (errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''));
await b.close();
