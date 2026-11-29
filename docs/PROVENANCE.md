# Procedencia de recursos — «Marea de Chatarra»

El proyecto combina recursos extraídos de **Escape from Duckov** (paquete original de trabajo autorizado por el usuario) con la lógica, narrativa y sistemas propios de **Marea de Chatarra**:

| Categoría | Ubicación | Procedencia |
|---|---|---|
| Personajes, armas, armaduras y props 3D (`.glb`) | `public/assets/models/` y `src/core/assets.ts` | Modelos `.glb` extraídos de *Escape from Duckov* (AssetRipper PrefabHierarchyObject / Mesh) con respaldo procedural. |
| Texturas de terreno, muros, asfalto y calcomanías | `public/assets/textures/` y `src/core/assets.ts` | Texturas PNG de *Escape from Duckov* con respaldo procedural en `<canvas>` 2D. |
| Iconos de interfaz, armas, armaduras, inyectores y tarjetas | `public/assets/icons/` y `src/core/icons.ts` | Sprites PNG de 256×256 extraídos de *Escape from Duckov*, con respaldo SVG vectorial original. |
| Efectos de sonido y música por mapa | `public/assets/audio/` y `src/core/audio.ts` | Audio WAV de `Audio_FMOD` y pistas MP3 transcodificadas del juego original, con síntesis Web Audio de respaldo. |
| Base de datos, campaña, sectores y códice | `public/data/*.json`, `src/data/*`, `src/game/*` | Estadísticas de referencia de *Escape from Duckov* adaptadas a los 4 sectores y sistemas propios de «Marea de Chatarra». |
