# Marea de Chatarra

La idea de este proyecto es hacer un juego de extracción desde el navegador, con patos y un puerto industrial ficticio como escenario. El juego transcurre en Puerto Junco y tiene su propio refugio, zonas de incursión y una estética propia.

## Por dónde empezaría

Yo empezaría por dar una vuelta al refugio para ubicar el inventario, el mercado y el mapa. Luego haría una incursión corta para probar qué equipo me compensa llevar y qué pasa con lo que recojo al volver. Hay controles táctiles y de mando, con parte de la comprobación hecha mediante emulación.

## ¿De qué va?

Entras a una zona, investigas, recoges botín, gestionas el inventario y decides cuándo regresar al refugio. Hay un mercado con trueques, mapa, diario, estaciones y equipamiento. La gracia es combinar la parte de explorar y conseguir cosas con el riesgo de perder lo que llevas encima.

Está hecho con Three.js, TypeScript y Vite. Hay controles de teclado, mando y pantalla táctil, aunque parte de las comprobaciones de móvil y mando se han hecho mediante emulación.

## Cómo se ve jugando

![El refugio de Andén 6](docs/demo/marea-v2-02-refugio.webp)

Saqué estas capturas de la compilación local con una partida de prueba. La última muestra el refugio en horizontal a 864 × 400.

- [Menú de Puerto Junco](docs/demo/marea-v2-01-menu.webp)
- [Refugio de Andén 6](docs/demo/marea-v2-02-refugio.webp)
- [Inventario](docs/demo/marea-v2-03-inventario.webp)
- [Diario de encargos](docs/demo/marea-v2-04-diario.webp)
- [Refugio en móvil emulado](docs/demo/marea-v2-05-movil.webp)

![Recorrido real por el refugio de Andén 6](docs/demo/marea-06-recorrido.gif)

## Cómo arrancarlo

Desde la carpeta del proyecto:

```bash
npm ci
npm run dev
```

Para compilar y comprobar:

```bash
npm run build
npm test
```

## Estado del proyecto

Sigue en desarrollo. En [progress.md](progress.md) voy dejando constancia de las mejoras, los bugs que se han arreglado y las pruebas que se han hecho. Ahí se puede ver qué se ha comprobado realmente y qué queda por revisar.

Otro de mis experimentos con vibecoding, a ver hasta dónde llega.
