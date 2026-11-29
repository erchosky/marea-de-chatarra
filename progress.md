Original prompt: Mejora lo que veas necesario y por el camino arregla bugs que veas

- La compilación inicial funciona. La primera ejecución dio 40/42 pruebas. Durante la revisión aparecieron en la carpeta correcciones al sorteo del Mercado Negro y a la cadencia que usa la prueba del M4. Se conservan esas correcciones.
- El trueque consume unidades de la pila y conserva el resto. Las fichas muestran el requisito real y tratan los textos del guardado como texto plano.
- El disparo registra pulsaciones completas entre fotogramas, descarta disparos pendientes al pausar y aplica el efecto del último cartucho especial. La postura solo acelera la recuperación de dispersión.
- Los atajos actúan sobre su propio panel. X permite marcar y desmarcar el cajón seleccionado. El mando pausa antes de procesar movimiento o disparo.
- La prueba de producción inspecciona el paquete desde carpetas con espacios y detecta archivos duplicados en sus subcarpetas. Los controles de inspección y tiempo se incluyen solo en desarrollo.
- Verificación local: compilación correcta y 43 pruebas en verde. Chrome comprobó inicio, trueque con guardado, diario, inventario, mapa, marcado de cajones, despliegue en Zona Cero, último cartucho incendiario, clic rápido, pausa y recarga. La pausa por mando se probó con entrada simulada. El paquete compilado arrancó, desplegó y reanudó una incursión sin errores de navegador.

## Rediseño de menús

- Se ha priorizado la acción de empezar o continuar en la portada. Ajustes, diario, despliegue y estaciones se organizan por tarea.

## Compatibilidad de pantallas y controles

- Se añaden controles multitáctiles, soporte para puntero híbrido, ampliación y arrastre del mapa, pantalla completa y ajuste de HUD y paneles a las zonas seguras y a la orientación.
- El encuadre compensa la pantalla vertical. El renderizado limita los píxeles internos según el tamaño de pantalla y usa calidad baja por defecto en pantallas táctiles. Los dispositivos con WebGL 2 sin buffers HDR usan un modo gráfico básico.
- Verificación con Chrome, Firefox y WebKit. Juego táctil en 320 × 568, teléfono girado y tableta de 768 × 1024, más teclado y mando simulado en escritorio. La prueba de pantalla completa cubrió entrada y salida de Ajustes. Se comprobó el límite del búfer hasta 3840 × 2160.
- En el paquete compilado se comprobaron despliegue, disparo, pausa y márgenes seguros de un móvil emulado. Se simularon la falta de WebGL 2 y de buffers HDR. La suite pasó 43/43.
- Se han simplificado los accesos del HUD y reorganizado el inventario, el mapa, la pausa y los informes. Abrir la postal mantiene el informe hasta que se elige regresar a la base.
- La portada usa arte original generado con ImageGen y optimizado en `src/ui/puerto-junco.webp`.

- Verificación en Chromium de portada con y sin guardado, ajustes, pausa, estaciones, transferencia de objetos, mapa, botín, despliegue, informe y postal. La maqueta móvil se revisó al 125 % de escala. La compilación y las 43 pruebas automatizadas pasaron.

Prompt de la ilustración

> Use case: stylized-concept. Original cinematic key art for the title screen of Marea de Chatarra, an indie extraction game set in the fictional Spanish industrial fishing port of Puerto Junco. Wide landscape 16:9 composition. On the RIGHT, at 72% of frame, a determined anthropomorphic mallard dock scavenger with deep dark olive feathers, a clear weathered orange duck bill, faded mustard waterproof hood pushed back, olive workwear and a rugged rolled-canvas backpack, holding a small handheld radio at their side, standing on a rain-slick dock, three-quarter profile looking toward the distant harbor. Behind them old harbor cranes, a dark concrete customs warehouse, containers and amber lamps reflected in puddles; coastal rain and haze at blue hour. A grounded painterly 3D game cinematic, finely textured surfaces with warm amber rim lighting and muted blue-green mist. The LEFT 42% is intentionally dark simple open space with the soft silhouette of a warehouse for a large separate HTML title and menu, with no foreground objects there. Hero clearly visible and full upper body with head high in frame, memorable orange bill silhouette. No lettering, logos, text, UI, watermark, weapons, or resemblance to existing game artwork.

## Interacción y contenido de los menús

- La pausa abre los paneles como submenús. Cancelar el abandono devuelve a la pausa y la confirmación muestra el inventario en riesgo.
- Los servicios del Andén 6 se recorren desde el mismo panel. Despliegue mantiene el destino, la dificultad y el botón de inicio a la vista mientras se consulta el plan. El informe permite preparar otra incursión desde el refugio.
- La mochila admite Tab y Enter. El inspector conserva sus acciones a mano, la recogida total mantiene el inventario abierto y la vista estrecha alterna los compartimentos.
- La portada y los paneles admiten navegación con mando y la guía separa teclado, mando y pantalla táctil. Se verificó el flujo en Chromium con mando simulado, escritorio y pantalla táctil emulada al 125 %. La compilación y las 43 pruebas automatizadas pasaron.

## Rendimiento y limpieza

- El motor mantiene el sector activo en la escena y reduce la frecuencia de dibujo del fondo con un panel abierto. Se comprobó el refugio y los cuatro sectores en Chrome con calidad media. En la prueba del mapa las llamadas de dibujo bajaron de 4.988 a 830, con el tiempo de incursión en pausa.
- La resolución automática ya reacciona a una cadencia sostenida de 10 FPS y aplica la escala sobre el límite de píxeles de la pantalla. Al salir del sector se restaura el material original de los techos y se libera la copia temporal.
- Las copias fechadas y la versión local de Sites se guardaron en la carpeta hermana `Duckov - Archivo`. En macOS reaparecían archivos numerados al regenerar `dist` dentro de Documentos. `npm run build` compila en un directorio temporal, conserva los archivos idénticos de `dist` y retira los obsoletos.
- Pasaron las 44 pruebas. La compilación local arrancó en Chrome y permitió desplegar, abrir el mapa desde pausa, volver a la pausa y reanudar la incursión.

## Depuración

- La caché de Vite (`node_modules/.vite`) venía copiada de otra carpeta y cargaba Three.js dos veces en desarrollo. Se regeneró. Si reaparece el aviso «Multiple instances of Three.js», basta con borrar esa carpeta.
- Pulsar R justo después de disparar ya no se pierde: la recarga se resolvía antes que el disparo del mismo fotograma, se rechazaba con el cargador lleno y la pulsación desaparecía. Ahora queda en el búfer de recarga 0,34 s.
- Los materiales sin textura reciben `map: null` en lugar de `undefined`, sin los avisos de Three.js al arrancar. Se retiró una expresión muerta en la recarga del mando (sigue en R3).
- Verificado en el navegador: consola limpia al arrancar, despliegue en Zona Cero y recarga tras disparo único y ráfaga. Compilación y 44 pruebas en verde.
