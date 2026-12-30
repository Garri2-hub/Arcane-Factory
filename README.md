# Arcane Factory

Videojuego 2D de automatización industrial en pixel art. Se extraen recursos, se transportan por cintas físicas, se fabrican productos y se contribuyen al Nexo, que paga créditos y abre cinco niveles de tecnología.

## Ejecutar

Necesitas [Node.js](https://nodejs.org) 22 o superior.

```bash
npm install
npm run dev        # desarrollo, abre http://localhost:5173
npm test           # 90 pruebas del motor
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

Si ya tenías el repositorio, sube los archivos igual: GitHub reemplaza los que se llaman igual.

No subas `node_modules` ni `dist`. Esta versión no incluye la publicación automática, porque GitHub exige que ese archivo esté en la carpeta `.github/workflows`.

## Archivos

Versión con todos los archivos en un solo nivel.

- Datos: `items`, `recipes`, `rewards`, `buildings`, `techs`, `upgrades`
- Base de la simulación: `types`, `game`, `grid`, `rng`, `stats`, `world`
- Sistemas: `machines`, `transport`, `construction`, `inventory`, `nexus`, `progression`, `economy`, `offline`
- Guardado: `save`, `storage`
- Dibujo: `scene`, `atlas`, `camera` y los `art-*`
- Interfaz: `ui`, `nexusPanel`, `statsPanel`, `dom`, `input`, `sound`, `style.css`
- Arranque: `index.html`, `main`, `app`, `debug`
- Pruebas: los `*.test.ts`, `bot`, `helpers`, `partida-v1.json` y `e2e.mjs`

## Decisiones importantes

- **Phaser 3.90 en lugar de la 4**: la rama 3 está más probada. Phaser solo dibuja; la simulación es propia, sin motor de física.
- **Sprites generados por código** con una paleta única. No hay recursos externos ni licencias que revisar.
- **Contribuir paga y no gasta.** Lo que llega a un Nexo se registra, se paga y se queda en el inventario.
- **Cada unidad paga una sola vez.** El inventario guarda cantidades, no objetos, así que cada material se lleva en dos lotes: total y sin contribuir (`fresh`). Fuera del inventario la marca viaja con la unidad, en cintas (`BeltItem.s`), máquinas y almacenes (`Ent.old`), y se guarda con la partida. Además `ledger` impide que lo pagado o el historial superen lo producido, aunque una marca se perdiera.
- **Se gasta antes lo ya contribuido**, y lo que devuelve un derribo vuelve como contribuido: construir y derribar no da dinero.
- **Recompensas calculadas, no escritas a mano** (`rewards.ts`): valor de los ingredientes más tiempo por la tarifa del nivel, por un margen de complejidad. Con varias recetas cuenta la más barata.
- **El puesto comercial se conserva** para cobrar lejos de un Nexo: paga lo mismo, pero se queda el material y no suma al historial.
- **Una línea de cintas se construye entera o no se construye**, y no puede cortar otra cinta.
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

Las pruebas de datos avisan de ciclos, recompensas incoherentes, materiales inalcanzables y tecnologías imposibles.

## Pendiente

- Niveles 6 a 10: aparecen en el árbol como no disponibles. No hay contenido ni energía.
- Música. Solo hay efectos de sonido.
- Deshacer, planos para copiar zonas y minimapa.

## Limitaciones conocidas

- La producción offline es una estimación por intervalos: en las cadenas probadas se desvía menos de un 8 % de la simulación real. Si una cinta mezcla ingredientes en proporción incorrecta, en vivo puede atascarse y el cálculo offline puede ser optimista.
- La producción offline se limita a 24 horas.
- Las cintas no se cruzan entre sí. Para cruzar se usan túneles.
- El inventario no alimenta máquinas solo: se rellenan a mano o con almacenes y cintas.
- Al convertir una partida de la versión 1, lo ya vendido o gastado antes no se puede reconstruir: el libro de cuentas empieza con el historial de contribuciones.
- Las partidas viven en el navegador. Para cambiar de dispositivo: Menú → Exportar partida.
- El rendimiento gráfico solo se ha medido con renderizado por software.
