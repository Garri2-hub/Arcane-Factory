// @ts-ignore Módulo de Node: el juego no necesita sus tipos.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// La versión final es un único index.html que funciona en cualquier alojamiento estático.
declare const process: { env: Record<string, string | undefined> };
// Versión visible en el menú del juego: la de package.json y, al publicar desde GitHub, el commit.
const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version + (process.env.GITHUB_SHA ? ' · ' + process.env.GITHUB_SHA.slice(0, 7) : '');
export default defineConfig({
  // Rutas relativas: funciona en la raíz de un dominio o en una subcarpeta como /Arcane-Factory/.
  base: './',
  define: { __VERSION__: JSON.stringify(version) },
  plugins: [viteSingleFile()],
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  test: { include: ['*.test.ts'] },
});
