# Arcane Factory

Videojuego 2D de automatización industrial en pixel art. Se extraen recursos, se transportan por cintas físicas, se fabrican productos y se entregan al Nexo para investigar cinco niveles de tecnología.

## Ejecutar

Necesitas [Node.js](https://nodejs.org) 22 o superior.

```bash
npm install
npm run dev        # desarrollo, abre http://localhost:5173
npm test           # 73 pruebas del motor
npm run build      # genera dist/index.html, un único archivo
npm run preview    # sirve la versión final en http://localhost:4173
npx playwright install chromium && npm run e2e   # prueba en navegador, con preview en marcha
```

`dist/index.html` funciona en cualquier alojamiento estático.

## Jugar sin instalar nada

Abre `jugar.html` con doble clic. Es el juego ya compilado. Si cambias el código, `npm run build` genera una versión nueva en `dist/index.html`; cópiala encima de `jugar.html`.

## Subir a GitHub

1. Crea un repositorio vacío en github.com y pulsa «uploading an existing file».
2. Arrastra todos los archivos de este zip y pulsa «Commit changes».
3. Para publicarlo: Settings → Pages → «Deploy from a branch» → `main` y `/ (root)`. El juego queda en `https://TU_USUARIO.github.io/TU_REPOSITORIO/jugar.html`.

No subas `node_modules` ni `dist`. Esta versión no incluye la publicación automática, porque GitHub exige que ese archivo esté en la carpeta `.github/workflows`.

## Archivos

Versión con todos los archivos en un solo nivel.

- Datos: `items`, `recipes`, `buildings`, `techs`, `upgrades`
- Base de la simulación: `types`, `game`, `grid`, `rng`, `stats`, `world`
- Sistemas: `machines`, `transport`, `construction`, `nexus`, `progression`, `economy`, `offline`
- Guardado: `save`, `storage`
- Dibujo: `scene`, `atlas`, `camera` y los `art-*`
- Interfaz: `ui`, `dom`, `input`, `sound`, `style.css`
- Arranque: `index.html`, `main`, `app`, `debug`
- Pruebas: los `*.test.ts`, `bot`, `helpers` y `e2e.mjs`

## Decisiones importantes

- **Phaser 3.90 en lugar de la 4**: la rama 3 está más probada. Phaser solo dibuja; la simulación es propia, sin motor de física.
- **Sprites generados por código** con una paleta única. No hay recursos externos ni licencias que revisar.
- **Mochila y reserva separadas.** Lo entregado al Nexo pasa a la reserva (construir, mejorar, vender) y no puede volver a la mochila. Si pudiera, se entregaría dos veces lo mismo y el historial sería infinito.
- **Investigar cuesta también créditos.** El historial no se gasta, así que sin otro coste no habría que elegir qué investigar primero.
- **Se añadió la arena** (en playas), porque vidrio y ladrillos no tenían materia prima. El cristal arcano sale de yacimientos.
- **Recetas alternativas** para componentes y vigas. Las orientativas dejaban ejes y clavos sin uso, y escudo, engranajes y viga comparten ingredientes.
- **Extracción sin agotamiento.** El límite es la abundancia del radio, no reconstruir minas.
- **Dos objetos por casilla de cinta**, para que cada sprite se distinga.
- **«Eficiencia» y «consumo» se solapaban.** Eficiencia da producto extra; ahorro gasta menos ingredientes.

## Ampliar a los niveles 6-10

1. `items.ts`: nuevos materiales, y su dibujo en `art-items.ts`.
2. `recipes.ts` y `buildings.ts`: recetas y edificios, con su dibujo en `art-buildings.ts`.
3. `techs.ts`: tecnologías, y `ready: true` en `LEVELS`.
4. Energía: `BuildingDef.power` y el estado `nopower` ya existen; falta la red en un nuevo `power.ts` y su comprobación en `machineTick`.

Las pruebas de datos avisan de ciclos, precios incoherentes, materiales inalcanzables y tecnologías imposibles.

## Pendiente

- Niveles 6 a 10: aparecen en el árbol como no disponibles. No hay contenido ni energía.
- Música. Solo hay efectos de sonido.
- Deshacer, planos para copiar zonas y minimapa.

## Limitaciones conocidas

- La producción offline es una estimación por intervalos: en las cadenas probadas se desvía menos de un 8 % de la simulación real. Si una cinta mezcla ingredientes en proporción incorrecta, en vivo puede atascarse y el cálculo offline puede ser optimista.
- La producción offline se limita a 24 horas.
- Trazar una cinta sobre otra la reorienta, no la cruza. Para cruzar se usan túneles.
- Las partidas viven en el navegador. Para cambiar de dispositivo: Menú → Exportar partida.
- El rendimiento gráfico solo se ha medido con renderizado por software.
