import Phaser from 'phaser';
import '@fontsource/jersey-15/latin-400.css';
import '@fontsource/nunito-sans/latin-400.css';
import '@fontsource/nunito-sans/latin-700.css';
import './style.css';
import { App } from './app';
import { sim } from './debug';
import { openStorage } from './storage';
import { initTerrainArt } from './art-terrain';
import { buildAtlas } from './atlas';
import { GameScene } from './scene';
import { bindInput } from './input';
import { UI } from './ui';

async function boot() {
  const load = document.getElementById('load')!, bar = load.querySelector('i')!;
  const atlas = await buildAtlas(f => { bar.style.width = `${f * 100}%`; });
  initTerrainArt();
  await openStorage();
  const app = new App(), scene = new GameScene(app, atlas), host = document.getElementById('game')!;
  const game = new Phaser.Game({ type: Phaser.WEBGL, parent: host, width: 2, height: 2, pixelArt: true, scale: { mode: Phaser.Scale.NONE }, scene, banner: false, audio: { noAudio: true }, input: { mouse: false, touch: false, keyboard: false }, fps: { smoothStep: false } });
  await new Promise<void>(r => game.events.once(Phaser.Core.Events.READY, () => r()));
  const cv = game.canvas;
  const fit = () => {
    const w = innerWidth, h = innerHeight, d = Math.min(2, devicePixelRatio || 1);
    Object.assign(app.cam, { w, h, dpr: d });
    game.scale.resize(Math.round(w * d), Math.round(h * d));
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
  };
  fit(); addEventListener('resize', fit);
  const ui = new UI(app, atlas.icons);
  bindInput(app, ui, cv);
  // Guardar al ocultar o cerrar; al volver, App.frame() detecta el hueco y calcula la producción offline.
  document.addEventListener('visibilitychange', () => { if (document.hidden) void app.save(); });
  addEventListener('pagehide', () => void app.save());
  load.remove();
  if (location.hash === '#debug') Object.assign(window, { app, ui, scene, sim });
}
boot().catch(e => { document.getElementById('load')!.textContent = 'No se pudo iniciar el juego: ' + (e?.message ?? e) + '. Hace falta un navegador con WebGL.'; console.error(e); });
