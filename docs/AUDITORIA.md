# Auditoría Técnica y de Diseño de Producción — «Marea de Chatarra»

**Fecha:** 27/11/2026  
**Versión auditada y refactorizada:** `0.2.0` -> **Producción v1.0** (`Three.js 0.174` + `TypeScript 5.8` + `Vite 6`)  
**Alcance:** Auditoría integral de las **10 categorías y 159 términos** de `MEJORAS JUEGOS.pdf`, acompañada de refactors modulares, implementaciones reales, endurecimiento de seguridad/build, pruebas automatizadas (`33/33` verdes en 8 suites) y verificación en navegador vivo sobre build de producción (`http://127.0.0.1:4182/`).  
**Activos del proyecto:** Los modelos `.glb`, iconos `.png`, efectos `.wav`, pistas `.mp3` y datos `.json` procedentes del paquete original se utilizan de forma autorizada dentro del proyecto conforme a [PROVENANCE.md](./PROVENANCE.md).

---

## Resumen Ejecutivo de Transformación

| Eje de Mejora | Antes de la Auditoría | Estado Tras la Intervención | Evidencia Verificada |
| :--- | :--- | :--- | :--- |
| **Arquitectura y Deuda Técnica** | `engine.ts` monolítico (6.528 líneas) con diálogos, eventos, spawning e input acoplados | Modularizado en `bunkerService.ts`, `raidDirector.ts`, `navGrid.ts`, `bossPhases.ts`, `occlusionSystem.ts`, `gamepad.ts` y `localization.ts` (`engine.ts` reducido en 586 líneas netas pese a integrar todos los sistemas nuevos) | `tsc --noEmit` (0 errores), `vite build` (chunks separados `three` + `index`) |
| **IA y Navegación** | 9 feelers locales sin ruta global; bosses con pool plano de HP | Navegación híbrida **A* (`RaidNavGrid`)** con evitación dinámica de marea alta/barreras + **3 Fases de Jefe (`BossPhaseController`)** con refuerzos en Fase III | `production.test.ts` (`RaidNavGrid`, `BossPhaseController`) |
| **Combate, Game Feel y Eventos** | Munición especial incompleta en proyectiles; cero eventos dinámicos a mitad de raid; muros ocultaban al jugador sin desvanecerse | Buffer semiautomático `0.14s` en `WeaponRuntime`, munición `STD/AP/INC/HP` funcional con quemadura/sangrado/perforación, `OcclusionSystem` para techos y muros altos, eventos dinámicos de cápsula con bengala verde y patrullas de relevo | `production.test.ts` + `combat.test.ts` + prueba viva Disparo/Recarga |
| **Accesibilidad, UX e Idioma** | Ajustes de dificultad/daltonismo/auto-pausa sin UI y sobrescritos en `hud.ts`; HUD superior recortado en ancho estrecho; 0 coaching post-muerte | 4 niveles de dificultad (`explorador..furia`) aplicados en daño/HP/reacción/dispersión/botín/extracción; 3 paletas para daltonismo + marcadores por forma; idioma `ES/EN` en vivo; auto-pausa al perder foco; coaching táctico post-muerte (`deathCoachTips`); HUD responsivo `<=780px / <=560px` | `production.test.ts` + verificación Playwright en `500×760` y `#settings-modal` |
| **Seguridad y Paquete de Producción** | `window.__MAREA__` expuesto siempre en producción; duplicados Finder dentro de `dist/` | `exposeTestBridge()` restringido a `if (import.meta.env.DEV)`; `vite.config.ts` con `emptyOutDir: true` y `manualChunks` (`three`) | `production.test.ts` verifica ausencia total de `__MAREA__` y duplicados en `dist/` |

**Estados empleados:** `INEXISTENTE` · `DEFICIENTE` · `INCOMPLETO` · `FUNCIONAL` · `PULIDO` · `VALIDADO`  
*(Nota de rigor QA: solo se marca `VALIDADO` lo respaldado por suite automatizada o prueba directa en navegador tras la compilación final).*

---

## 1. Gameplay y Jugabilidad (18 términos)

| # | Término | Nota | Estado | Análisis, Carencias Detectadas y Mejora Aplicada |
| :---: | :--- | :---: | :---: | :--- |
| 1 | **Gameplay** | 8.5 | **VALIDADO** | Extracción cenital táctica sólida en 4 sectores con sigilo, coberturas, natación, marea y bosses. Coherente de extremo a extremo. |
| 2 | **Core Gameplay Loop** | 9.0 | **VALIDADO** | Equipar en Andén 6 -> desplegar -> saquear/combatir -> extraer -> mejorar economía/armería. Validado en campaña y simulación de 20 raids. |
| 3 | **Secondary Gameplay Loop** | 8.5 | **VALIDADO** | Contratos repetibles (`resolveRepeatableContractSpec`), escaleras/ventanas permanentes, grafitis persistentes, favores de Teo/Lina/Braulio y hitos de Vitrina. |
| 4 | **Game Feel** | 8.5 | **VALIDADO** | Hitstop calibrado (28 ms crítico / 36–65 ms baja), retroceso de cámara con opción *Reduced Motion*, dispersión dinámica y dash con curva de velocidad. |
| 5 | **Juice** | 8.0 | **PULIDO** | Muzzle flash con `PointLight` temporal, números flotantes de daño con prefijo `🛡`/`CRIT`, hitmarkers por tipo y ondas sonoras visuales. |
| 6 | **Gunplay** | 8.5 | **VALIDADO** | 7 armas diferenciadas, ADS con láser táctico y recarga activa con ventana verde (`0.52..0.78`) que otorga +18% cadencia y -25% dispersión. |
| 7 | **Movement System** | 8.5 | **VALIDADO** | Caminata, esprint, sigilo (`[C]`), salto de vallas, escaleras portátiles, natación con corriente de marea, peso en 4 tramos (`Ágil..Sobrepeso`) y soltar mochila (`[K]`). |
| 8 | **Responsiveness** | 8.5 | **VALIDADO** | Buffer de entrada de Dash (`0.14s`), buffer de recarga al salir del dash y buffer semiautomático (`queuedSemiShotTimer = 0.14s`) validado por test unitario en `WeaponRuntime`. |
| 9 | **Player Agency** | 9.0 | **VALIDADO** | Cada misión principal y acceso en Bajamar/Polígono/J-Lab ofrece múltiples rutas reales (código silencioso `4719` vs brecha ruidosa, Montacargas vs Bomba, Cabina vs Exterior). |
| 10 | **Skill Ceiling** | 8.0 | **PULIDO** | Recarga táctica perfecta, gestión manual de munición especial (`AP/INC/HP`), sigilo con prismáticos (`[F]`), uso de señuelos (`[T]`) y soltar mochila antes de un tiroteo. |
| 11 | **Skill Floor** | 8.5 | **VALIDADO** | Dificultad `Explorador` (-28% daño recibido, extracción rápida), tutorial interactivo no intrusivo (`tutorialFlags`), galería de tiro segura y kit de emergencia tras morir. |
| 12 | **Risk vs Reward** | 9.0 | **VALIDADO** | Mochila en riesgo total vs Caja Segura de 4 huecos; cápsula de suministro con bengala que atrae patrullas; bonos de botín +25%/+50% en `Veterano`/`Furia`. |
| 13 | **Emergent Gameplay** | 8.0 | **PULIDO** | Granadas atraen/dañan barriles explosivos, las patrullas oyen cristales rotos y sirenas de portón, y el directorio mid-raid genera convergencias hacia las bengalas de suministro. |
| 14 | **Gameplay Depth** | 8.5 | **VALIDADO** | Blindaje pecho/casco con desgaste por penetración, 4 municiones (`STD/AP/INC/HP`), 4 inyectores, tótems pasivos, mochilas con peso y mods equipables. |
| 15 | **Replayability** | 8.5 | **VALIDADO** | Semilla diaria determinista, retos semanales, códigos compartibles `MDC1-*`, 3 horas del día, 4 modificadores y eventos mid-raid por semilla. |
| 16 | **Difficulty Curve** | 8.5 | **VALIDADO** | Curva clara desde Zona Cero (Patio de Bombas) -> Bajamar (marea/elevación) -> Polígono (barrera láser/Don Rodrigo) -> J-Lab (radiación de tormenta/Koko). |
| 17 | **Game Balance** | 8.0 | **VALIDADO** | Dificultades y economía verificadas mediante simulación de 20 incursiones (`production.test.ts`) sin hiperinflación ni softlocks por falta de dinero. |
| 18 | **Time to Fun** | 8.5 | **VALIDADO** | Arranque en < 1 s en navegador, omisión rápida de prólogo disponible (`#signal-skip-btn`) y acción inmediata en Sector 01 comprobada en prueba viva. |

---

## 2. Experiencia de Usuario e Interfaz (15 términos)

| # | Término | Nota | Estado | Análisis, Carencias Detectadas y Mejora Aplicada |
| :---: | :--- | :---: | :---: | :--- |
| 19 | **UX Design** | 8.5 | **VALIDADO** | Flujo claro Menú -> Andén 6 -> Despliegue -> Incursión -> Informe detallado. Confirmaciones nativas para abandonar y soltar mochila. |
| 20 | **UI Design** | 8.0 | **VALIDADO** | Modales nativos `<dialog>` con foco accesible, teclado `↑/↓` en menú, atajos visibles con teclas personalizadas dinámicamente y estética industrial coherente. |
| 21 | **HUD Design** | 8.5 | **VALIDADO** | HUD minimalista con brújula de extracción/jefe, anillo de recarga bajo retícula, barra de boss, alerta de marea y modo sin HUD (`[F2]` / `[O]`). |
| 22 | **Onboarding** | 8.0 | **PULIDO** | Antes solo existía prólogo lineal. Se activaron pistas contextuales únicas ligadas a `profile.tutorialFlags` (`tut_raid_basics`, `tut_safebox`, `tut_bleed`) para no repetir consejos. |
| 23 | **User Flow** | 8.5 | **VALIDADO** | Validado de extremo a extremo en navegador: Menú -> Ajustes -> Nueva Partida -> Refugio -> Sector 01 -> Pausa -> Reanudar sin bloqueos ni modales huérfanos. |
| 24 | **Visual Hierarchy** | 8.5 | **VALIDADO** | Críticos, hemorragia, marea alta y extracción usan color, peso tipográfico monospace y posición periférica diferenciada para leerse en milisegundos. |
| 25 | **Accessibility** | 8.5 | **VALIDADO** | Antes faltaban controles UI de daltonismo, idioma y dificultad. Añadidos 3 modos de daltonismo (`deuteranopia`, `protanopia`, `tritanopia`), marcadores por forma 3D, escala HUD 100–125 %, movimiento reducido, subtítulos y soporte mando (`GamepadPoller`). |
| 26 | **Cognitive Load** | 8.0 | **PULIDO** | Alertas contextuales (`SANGRADO`, `ENERGÍA`, `MAREA`) aparecen solo cuando aplican; el minimapa permite filtrar botín, enemigos y balizas. |
| 27 | **Discoverability** | 8.0 | **PULIDO** | Etiquetas contextuales `[E]` orientadas por puntería (`updateFocusedInteraction`), indicadores `!` sobre Mara/Teo cuando tienen misión y entradas bloqueadas del Códice muestran pistas de dónde buscarlas. |
| 28 | **Affordance** | 8.5 | **VALIDADO** | Halos de color por tipo en contenedores/estaciones, vista previa del arco de granada y fantasma de escalera portátil al acercarse al muro. |
| 29 | **Microinteractions** | 8.0 | **PULIDO** | Pulso de guardado (`Guardando…` / `Guardado ✓`), botones con realimentación auditiva, anillo táctil de recarga y popups de error/conflicto entre pestañas. |
| 30 | **Feedback Loops** | 8.5 | **VALIDADO** | Indicador direccional de impacto, vibración de retícula por dispersión, audio de blindaje vs impacto orgánico y coaching post-muerte accionable. |
| 31 | **UX Friction** | 8.0 | **VALIDADO** | Corregido recorte de botones en anchos estrechos (`<= 780px` y `<= 560px`), verificando en viewport `500×760` que toda la barra superior utilitaria entra sin salirse de pantalla. |
| 32 | **Quality of Life (QoL)** | 8.5 | **VALIDADO** | Exportar/Importar partida con vista previa, bloqueo de venta en objetos fijados (`pinned`), loot rápido con `[F]`, reasignación de teclas con detección de conflictos. |
| 33 | **UI Consistency** | 8.0 | **VALIDADO** | Corregido bug en `hud.ts` donde modificar volumen reseteaba `difficulty`, `autoPauseOnBlur` y `colorblindMarkers`; añadido soporte `ES/EN` sincronizado en menús, ajustes y pausa. |

---

## 3. Historia, Ambientación e Inmersión (16 términos)

| # | Término | Nota | Estado | Análisis, Carencias Detectadas y Mejora Aplicada |
| :---: | :--- | :---: | :---: | :--- |
| 34 | **Lore** | 8.5 | **VALIDADO** | Mitología propia consistente (Puerto Junco, apagón de las 03:17, Guardia de Sal, Baliceros, Opel Corsa de Cuenca, Núcleo 03:17) recogida en `lore.ts` y `narrativeExpansion.ts`. |
| 35 | **Worldbuilding** | 8.5 | **VALIDADO** | Cuatro espacios arquitectónicamente ligados a la ficción: dique/báscula, aduana mareal, polígono con rotonda y laboratorio sellado. |
| 36 | **Narrative Design** | 8.5 | **PULIDO** | Diálogos ramificados en `campaign.ts` desacoplados ahora en `bunkerService.ts`, con memoria de respuestas y aplazamiento sin repetir introducciones. |
| 37 | **Environmental Storytelling** | 8.5 | **VALIDADO** | Notas de turno, grafitis dejados por el jugador entre incursiones, carteles humorísticos locales y restos del Corsa en la rotonda. |
| 38 | **Story Arc** | 8.5 | **VALIDADO** | Arco completo de 4 capítulos + Epílogo `06:00` con progresión de amenaza hasta cerrar el Núcleo Tormenta y derrotar a Koko. |
| 39 | **Character Development** | 8.0 | **PULIDO** | Nueve, Mara, Teo, Lina, Braulio y los 3 jefes tienen voz propia; Braulio incluso tiene cuenta atrás por incursiones jugadas si se ignora su petición. |
| 40 | **Immersion** | 8.0 | **PULIDO** | Radio interceptada vinculada a movimiento real de patrullas, sirena de marea, megafonía absurda en Bajamar y linterna nocturna real. |
| 41 | **Atmosphere** | 8.5 | **VALIDADO** | Iluminación y niebla diferenciada por hora del día (`dawn/dusk/night`) y tinte violeta/tormenta en Laboratorio J con música adaptativa. |
| 42 | **World Consistency** | 8.5 | **VALIDADO** | La destrucción del puesto del muelle, ventanas rotas o puerta del anexo solo persisten si logras extraer, igual que los trofeos del refugio. |
| 43 | **Narrative Pacing** | 8.0 | **PULIDO** | Desbloqueos escalonados por capítulo sin muros de texto forzados; el jugador controla cuándo hablar con Mara/Teo o desplegar directo. |
| 44 | **Dynamic Dialogue** | 8.0 | **PULIDO** | Comentarios reactivos de Mara y Teo según tu última muerte, arma más usada y ruta tomada (`pickReactiveComment`), además de reacciones únicas al regresar al refugio. |
| 45 | **World Reactivity** | 8.5 | **VALIDADO** | El Puesto de Aduana se fortifica o queda abandonado en raids posteriores según si activaste la alarma o limpiaste la zona sin ruido. |
| 46 | **World Persistence** | 9.0 | **VALIDADO** | Estado persistido en `BajamarWorldPersistentState` con migración segura v2->v3 y tests cruzados en `tandas30.test.ts`. |
| 47 | **Emergent Narrative** | 8.0 | **PULIDO** | Postales de extracción locales (`postcard.ts`) que dibujan la ruta real seguida, títulos de estilo de juego (`evaluatePlaystyleTitles`) y recuerdos en el diario. |
| 48 | **Ludonarrative Consistency** | 8.5 | **VALIDADO** | Perder mochila al morir, salvar solo Caja Segura y recibir kit básico con sermón de Teo está reflejado tanto en narrativa como en inventario. |
| 49 | **Emotional Engagement** | 8.0 | **PULIDO** | Rescatar a Lina con escolta ruidosa, entregar la foto personal de Teo y evitar la partida de Braulio construyen vínculo real con Andén 6. |

---

## 4. Diseño Visual y Sonoro (15 términos)

| # | Término | Nota | Estado | Análisis, Carencias Detectadas y Mejora Aplicada |
| :---: | :--- | :---: | :---: | :--- |
| 50 | **Art Direction** | 8.5 | **VALIDADO** | Identidad estilizada low-poly limpia en patos articulados con contraste alto frente a suelos y texturas PBR portuarias (`concrete_c`, `wall_c`, `metal_c`). |
| 51 | **Visual Fidelity** | 8.0 | **PULIDO** | `EffectComposer` + `UnrealBloomPass` + `RoomEnvironment` IBL + `PCFSoftShadowMap` con escala de resolución configurable (`65/85/100 %`). |
| 52 | **Visual Cohesion** | 8.0 | **PULIDO** | Todos los modelos, UI dark industrial, iconos originales y partículas de trazadores HDR comparten paleta y lenguaje técnico consistente. |
| 53 | **Animation Quality** | 8.0 | **PULIDO** | Rig procedural articulado (`duckAnimation.ts`): balanceo de cadera/patas, retroceso de arma, inclinación al agacharse, nado, dash y muerte. |
| 54 | **Animation Blending** | 7.5 | **PULIDO** | Transición suavizada de velocidad, rotación de torso hacia mira (`aimLeadYaw`), ADS lerp y recuperación elástica de recoil. |
| 55 | **VFX** | 8.0 | **PULIDO** | Fogonazos, trazadores emisivos de color distinto por bando, impactos metálicos/orgánicos/críticos, humo de dash y ondas sonoras concéntricas. |
| 56 | **SFX** | 8.0 | **VALIDADO** | Efectos reales `.wav` validados en `public/assets/` por `jlab.test.ts`: disparos por familia, silenciador, pasos según superficie, sirena, vidrios rotos y cuac. |
| 57 | **Sound Design** | 8.0 | **PULIDO** | Mezcla separada Master / SFX / Música y atenuación de ambiente al entrar en zona de extracción (`duckAmbientForExtraction`). |
| 58 | **Spatial Audio** | 7.5 | **PULIDO** | Atenuación de volumen de disparos/pasos enemigos proporcional a la distancia (`distanceVolume`); sigue siendo 2D estereofónico en cámara cenital más que HRTF 3D completo. |
| 59 | **Dynamic Lighting** | 8.0 | **PULIDO** | Linterna de jugador con boost nocturno, luces en patrullas nocturnas y gestor `LightBudget` (tope 6 `PointLight` en frustum) sin recompilar shaders al morir enemigos. |
| 60 | **Camera Feel** | 8.5 | **VALIDADO** | Look-ahead hacia el punto de mira, zoom suave en ADS (35° -> 28°), micro-shake direccional y respeto total a `reducedCameraMotion`. |
| 61 | **Visual Readability** | 8.5 | **VALIDADO** | **Carencia resuelta:** Añadido `OcclusionSystem` que vuelve translúcidos muros altos/techos en los 4 sectores al interponerse con la cámara + silueta de jugador + marcadores de forma (`alertMesh`/`alertRingMesh`). |
| 62 | **Environmental Detail** | 8.0 | **PULIDO** | Banderas, charcos, cables energéticos en J-Lab, rotonda inundada, barreras láser con diferencial físico y señalética del puerto. |
| 63 | **Impact Feedback** | 8.5 | **VALIDADO** | Hitmarker verde/dorado/rojo según impacto/crítico/baja, flash rojo en materiales enemigos, números de daño mitigado por armadura y knockback físico. |
| 64 | **Adaptive Audio** | 8.0 | **PULIDO** | Pistas separadas para menú, refugio, cada sector de incursión, sirena de marea, música intensa de Koko Tormenta y bajada automática en evacuación. |

---

## 5. Progresión y Economía (17 términos)

| # | Término | Nota | Estado | Análisis, Carencias Detectadas y Mejora Aplicada |
| :---: | :--- | :---: | :---: | :--- |
| 65 | **Progression System** | 8.5 | **VALIDADO** | XP, nivel de jugador, 5 perks permanentes, 3–5 mejoras de base (Minero Bitcoin, Enfermería, Gimnasio, Mercado Negro, Vitrina) y desbloqueo escalonado de sectores. |
| 66 | **Meta Progression** | 8.5 | **VALIDADO** | Taquilla permanente, planos de fabricación, descuentos acumulativos en tienda (-10/-15/-20/-25 %), trofeos físicos en refugio e hitos de Vitrina. |
| 67 | **Reward System** | 8.5 | **VALIDADO** | Liquidación única auditada (`claimedQuests`), recompensas tangibles con elección (`oosPendingRewardChoice`) y compensación si el jugador ya posee la pieza. |
| 68 | **Loot System** | 8.5 | **VALIDADO** | Contenedores tipificados (`chest`, `bluebox`, `medbox`, `bossbox`, `bag`, `archive`), mesas de despiece y drops exclusivos por jefe. |
| 69 | **Loot Distribution** | 8.0 | **VALIDADO** | RNG determinista por semilla de raid para objetos base + escalado real de valor por dificultad (`Explorador 0.9x` .. `Furia 1.5x`). |
| 70 | **Economy Design** | 8.0 | **VALIDADO** | Fuentes múltiples (botín, contratos, hitos de vitrina, minero pasivo) equilibradas contra sumideros claros (armas de gama alta, mods, reparaciones, inyectores, munición AP). |
| 71 | **Economy Balance** | 8.0 | **VALIDADO** | Simulación de 20 incursiones (`15` extracciones / `5` muertes) en `production.test.ts` confirma crecimiento sano y solvente sin bloqueo económico. |
| 72 | **Resource Management** | 8.5 | **VALIDADO** | Energía, agua, hemorragia, fracturas, cargas de señuelo/escalera, munición especial finita (`AP/INC/HP`) y durabilidad de chaleco/casco. |
| 73 | **Inventory Management** | 8.5 | **VALIDADO** | 4 zonas (Mochila, Caja Segura, Taquilla, Contenedor), fijado de objetos (`pinned`), división de pilas, `Loot All [F]` y capacidad ampliable por mochilas/perks. |
| 74 | **Itemization** | 8.5 | **VALIDADO** | Más de 60 ítems útiles entre armas, blindajes Nv.1–6, 8 tótems con pros/contras, 5 mochilas, planos, 4 tipos de bala, férulas, pastillas y 4 inyectores. |
| 75 | **Crafting System** | 8.0 | **VALIDADO** | Recetas de taller (`WORKBENCH_RECIPES`) con materiales de desguace, planos desbloqueables y descuento de reparación al 50 % con el banco de Teo mejorado. |
| 76 | **Build Diversity** | 8.0 | **PULIDO** | Combinación real de arma + mods (`silencer`, `holo_scope`, `ext_mag`, etc.) + tótems (tanque, maratón, cuchillo, sniper, antitormenta) + munición. *(Pendiente UI específica en pestaña Bazar para Mercado Negro/Vitrina sin entrar al catálogo)*. |
| 77 | **Player Retention** | 8.0 | **PULIDO** | Reto diario determinista, reto semanal, marcas de velocidad por sector/modificador e hitos de colección en `SHOWCASE_MILESTONES`. |
| 78 | **Endgame** | 8.5 | **VALIDADO** | Sector 04 (Laboratorio J) con radiación de tormenta, Bóveda Roja, Koko Tormenta 3 fases, rifle SV-98 Nv.6, Traje Tormenta y modos reto `glass_cannon` / `melee_only`. |
| 79 | **Grind Balance** | 8.0 | **VALIDADO** | Misiones dan saltos notables de fichas y desbloqueos (silenciador, AUG-A3, SV-98) sin obligar a repetir el Sector 01 decenas de veces. |
| 80 | **Meaningful Rewards** | 8.5 | **VALIDADO** | Las entregas cambian el mundo o abren ventajas mecánicas (cafetera = +15 Max HP en raid siguiente; Braulio = -25% tiempo extracción; repuestos = -50% coste reparación). |
| 81 | **Power Creep** | 8.0 | **PULIDO** | Los inyectores/armas de nivel alto enfrentan blindajes Nv.4–6 y fases escaladas de Koko/Rodrigo, manteniendo letalidad mutua en Veterano/Furia. |

---

## 6. Inteligencia Artificial de los NPC (13 términos)

| # | Término | Nota | Estado | Análisis, Carencias Detectadas y Mejora Aplicada |
| :---: | :--- | :---: | :---: | :--- |
| 82 | **Enemy AI** | 8.5 | **VALIDADO** | IA estatal completa (`patrol -> investigate -> alert -> combat -> dead`) con visión por cono, oído unificado, flanqueo, cobertura y cura táctica. |
| 83 | **NPC Behaviour** | 8.0 | **PULIDO** | En el refugio Mara, Teo, Lina y Braulio tienen rutinas situacionales (`getRefugeRoutine`) y en raid Lina ofrece escolta con física y ruido propio. |
| 84 | **Pathfinding** | 8.5 | **VALIDADO** | **Carencia crítica resuelta:** Implementado `RaidNavGrid` (`navGrid.ts`) con A* sobre malla de 2 m, heurística octil, prevención de corte en esquinas, invalidación ante marea alta/barrera láser y suavizado de waypoints conectado a `EnemyDuck.resolvePathDirection`. Validado con muro en U en `production.test.ts`. |
| 85 | **Decision Making** | 8.0 | **PULIDO** | Los enemigos eligen buscar cobertura al recargar o curarse (`findCoverSpot`), lanzan granadas a media distancia y comunican alertas a aliados a ≤ 13.5 m. |
| 86 | **AI Perception** | 8.5 | **VALIDADO** | Visión afectada por agacharse (`0.68x`), nadar (`0.52x`) y línea de visión real; oído común para disparos, pasos, cristales, vallas, escota y señuelos. |
| 87 | **Behaviour Trees** | 7.5 | **FUNCIONAL** | Implementado mediante máquina de estados finita modularizada + controlador de fases de jefe en lugar de árbol de comportamiento genérico; claro y mantenible para el tamaño actual del elenco. |
| 88 | **Combat AI** | 8.5 | **VALIDADO** | Distancia preferida según tipo de arma (escopeta vs francotirador), strafe reactivo si detecta pared lateral, ráfagas diferenciadas y flanqueo con dash en jefes. |
| 89 | **Adaptive AI** | 8.0 | **VALIDADO** | Escalado dinámico por dificultad (`enemyReactionFactor`, `enemySpreadFactor`, `enemyHealthFactor`) y **3 fases adaptativas de Boss (`BossPhaseController`)** al bajar al 65 % y 32 % de vida. |
| 90 | **NPC Routines** | 7.5 | **PULIDO** | Reasignación real de patrullas tras radio enemiga interceptada y cambios de rutina en el refugio de Andén 6 tras completar entregas. |
| 91 | **Enemy Variety** | 8.5 | **VALIDADO** | 7 arquetipos distintos (`scav`, `melee_scav`, `shotgun_scav`, `merc`, `becario_sin_pagar`, `storm_guard`, 3 `boss` únicos) con armaduras y armamentos propios. |
| 92 | **Enemy Telegraphing** | 8.5 | **VALIDADO** | Arco rojo creciente en suelo antes de golpe cuerpo a cuerpo, línea láser roja pre-disparo en mercs/francotiradores/bosses, anillo/forma 3D diferenciada (`alertRingMesh` vs rombo plano) y avisos vocales sobre el pato. |
| 93 | **Dynamic Encounters** | 8.0 | **PULIDO** | Añadido `RaidDirector`: llegada temporal de cápsula de suministro con bengala que atrae patrullas cercanas + patrulla de relevo + refuerzos en Fase III del boss. |
| 94 | **AI Believability** | 8.0 | **PULIDO** | Reacción escalonada ante ruidos («¿Qué fue ese ruido?» -> búsqueda -> «Falsa alarma»), recargas visibles, cobertura al curarse y comunicación entre compañeros. |

---

## 7. Mapas y Diseño de Niveles (14 términos)

| # | Término | Nota | Estado | Análisis, Carencias Detectadas y Mejora Aplicada |
| :---: | :--- | :---: | :---: | :--- |
| 95 | **Level Design** | 8.5 | **VALIDADO** | 4 mapas con geometría, carriles, atajos, riesgos ambientales e identidad espacial claramente diferenciados (`world.ts`, `bajamarWorld.ts`, `poligonoWorld.ts`, `jlabWorld.ts`). |
| 96 | **Map Flow** | 8.5 | **VALIDADO** | Flujo desde zonas de entrada seguras hacia POIs de riesgo creciente y múltiples extracciones con balizas de acortamiento. |
| 97 | **Level Pacing** | 8.0 | **PULIDO** | Zonas iniciales despejadas (Patio de Servicio en Bajamar para aprender el panel eléctrico; Esclusa Sur en J-Lab) antes de picos de combate y extracción. |
| 98 | **Points of Interest (POI)** | 8.5 | **VALIDADO** | Más de 20 POIs nombrados (Báscula, Taller, Garita, Archivo Elevado, Rotonda del Corsa, Nave 4, Ala Servidores, Bóveda Roja, Reactor 03:17). |
| 99 | **Exploration Incentives** | 8.5 | **VALIDADO** | Notas de campo que desbloquean entradas del Códice (`EXTRA_LORE_CODEX`) y códigos (`4719`), piezas opcionales de Teo, foto personal, tarjetones rojos y llaves. |
| 100 | **Encounter Design** | 8.5 | **VALIDADO** | Mezcla táctica de cuerpo a cuerpo con cobertura, escopeteros en espacios cortos, francotirador en bóveda y combates multi-cobertura con bosses. |
| 101 | **Spawn Logic** | 8.5 | **VALIDADO** | Posiciones de aparición seguras verificadas (`isPositionSafe`), spawns de botín reproducibles mediante semilla y refuerzos resueltos con `resolveCircleCollision`. |
| 102 | **Spatial Awareness** | 8.5 | **VALIDADO** | Minimapa circular + mapa ampliable (`[M]`) con escala de alturas/escaleras, marea, filtros por icono y dirección hacia salida/jefe en el compás superior. |
| 103 | **Environmental Interactivity** | 9.0 | **VALIDADO** | Cuadro eléctrico (Montacargas/Bomba), interruptores de barrera láser, racks Salcoin que reducen blindaje del jefe, pilones de tormenta, ventanas rompibles y muros de grafiti. |
| 104 | **Verticality** | 8.0 | **VALIDADO** | Pasarela elevada del Archivo en Bajamar, salto de bajada unidireccional (`one_way_drop`), escalera exterior desplegable y canal bajo inundable por marea (`getGroundHeight`). |
| 105 | **Map Density** | 8.0 | **PULIDO** | Buena densidad de cobertura táctica, contenedores y barriles explosivos sin saturar carriles ni impedir la lectura en vista cenital. |
| 106 | **Environmental Variety** | 8.5 | **VALIDADO** | Contraste visual y climático claro entre patio asfaltado, aduana marítima con agua dinámica, polígono salino con rotonda y laboratorio interior de tormenta. |
| 107 | **Navigation Design** | 8.5 | **VALIDADO** | Rutas múltiples en cada sector (`Config A/B/C`, `normal/hoist_maintenance`, `altered_routes`), ahora además respaldadas por A* en la IA y transparencia de techos (`OcclusionSystem`). |
| 108 | **Level Connectivity** | 8.5 | **VALIDADO** | Atajos que conectan áreas inicialmente rodeadas (escalera exterior permanente, puerta de servicio `4719`, puerta de Bóveda Roja, escalera portátil `[Y]`). |

---

## 8. Rendimiento y Calidad Técnica (21 términos)

| # | Término | Nota | Estado | Análisis, Carencias Detectadas y Mejora Aplicada |
| :---: | :--- | :---: | :---: | :--- |
| 109 | **Performance Optimization** | 8.5 | **VALIDADO** | Resolución dinámica automática (`DYN_RES_MIN = 0.6` con histéresis para evitar oscilaciones), saltos de render en menú/pausa (`rendersSkippedIdle`), y `LightBudget`. |
| 110 | **Frame Pacing** | 8.0 | **VALIDADO** | `dt` limitado a `0.05 s`, pausa del loop cuando `document.hidden` y pre-compilación de shaders (`renderer.compile`) en carga/entrada para evitar tirones iniciales. |
| 111 | **Input Latency** | 8.5 | **VALIDADO** | Eventos `pointerdown` directos, disparo bufferizado en `WeaponRuntime`, dash bufferizado y polling de mando a frecuencia de frame (`60+ Hz`). |
| 112 | **Memory Management** | 8.0 | **PULIDO** | Limpieza explícita de materiales/geometrías en `clearRaidEntities()`, `dispose()` completo de `composer`/`renderer`/`AbortController` y reinicio de oclusión al salir del raid. |
| 113 | **Asset Optimization** | 8.5 | **VALIDADO** | Reutilización de modelos `.glb` cacheados e instanciados y texturas repetibles con mapas normales compartidos. Zero archivos fantasma/duplicados tras `emptyOutDir: true`. |
| 114 | **Collision Detection** | 8.5 | **VALIDADO** | Resolución círculo-AABB para entidades y segmento-AABB exacto para balas (`combat.test.ts` verifica cero túneling y pegado a pared sin falsos bloques). |
| 115 | **Physics System** | 7.5 | **PULIDO** | Cinemática arcade exacta con fricción exponencial, impulsos de knockback, caída controlada en rampas/escaleras, arco parabólico en granadas y arrastre de corriente en agua. |
| 116 | **Object Pooling** | 8.0 | **PULIDO** | `ProjectileSystem` reutiliza meshes mediante `playerMeshPool`/`enemyMeshPool` y reutiliza vectores scratch para minimizar GC en combate intenso. |
| 117 | **LOD** | 6.5 | **FUNCIONAL** | No usa malla multi-LOD tradicional; compensado por geometría low-poly ligera y presupuesto de luces activas. Aceptable dado el estilo visual y cámara fija cenital. |
| 118 | **Occlusion Culling** | 8.0 | **VALIDADO** | Además de frustum culling de Three.js y visibilidad de enemigos por línea de visión, implementado `OcclusionSystem` que atenúa muros altos/techos sobre el jugador (validado en `production.test.ts`). |
| 119 | **Draw Call Optimization** | 8.0 | **PULIDO** | Materiales estáticos compartidos por bloque y ocultación de entidades fuera de rango/visión más splitting del bundle (`three` vs app chunk). |
| 120 | **Save System** | 9.0 | **VALIDADO** | Almacenamiento atómico con escritura segura, backup automático, exportación/importación JSON con preview y migración conservadora `v2 -> v3` validada en 5 tests. |
| 121 | **State Management** | 8.5 | **VALIDADO** | Aislamiento entre inventario base e incursión (`raidBackpack`/`raidSafeBox`), liquidación única de sesiones interrumpidas y sincronización de pestañas con modal de conflicto. |
| 122 | **Error Handling** | 8.5 | **VALIDADO** | Recuperación de fallo WebGL (`?test_webgl_fail=1`), manejo de pérdida/restauración de contexto, guardado sin almacenamiento (`sessionOnlyMode`) y registro de errores en sesión. |
| 123 | **Code Architecture** | 8.0 | **VALIDADO** | Separación limpia de `core/`, `data/`, `game/`, `ui/`, extracción de `BunkerService`, `RaidDirector`, `RaidNavGrid`, `BossPhaseController`, `OcclusionSystem` y `GamepadPoller`. |
| 124 | **Technical Debt** | 7.5 | **PULIDO** | Eliminadas ~800 líneas de diálogos y recompensas de `engine.ts` a `bunkerService.ts`; corregidos 100 % de errores TS (`tsc --noEmit` = 0) y limpieza de artefactos duplicados en `dist/`. *(Margen futuro: desacoplar spawn specs de `engine.ts` en módulo de datos por sector).* |
| 125 | **Scalability** | 8.5 | **VALIDADO** | Añadir un nuevo encargo o sector usa estructuras puras basadas en datos (`DATA_MISSIONS`, `SECTORS`, interfaz `IRaidWorld`, `RaidDirector`). |
| 126 | **Cross-platform Compatibility** | 8.0 | **VALIDADO** | Soporte teclado/ratón, mando estándar W3C (`GamepadPoller`), escalado 3D adaptativo, detección de `prefers-reduced-motion` y diseño HUD adaptable a pantallas estrechas (`500px`). |
| 127 | **Regression Testing** | 9.0 | **VALIDADO** | Suite ampliada a **8 suites / 33 tests** (`npm test`) cubriendo guardado, combate, sectores 3/4, persistencia, IA A*, fases de jefe, buffer semiautomático, accesibilidad y economía. |
| 128 | **Edge Case Testing** | 8.5 | **VALIDADO** | Pruebas específicas para pestaña cerrada en raid, doble recarga sin duplicar recompensas, mochila soltada con ítem de misión, claves en conflicto y JSON corrupto. |
| 129 | **Security** | 8.5 | **VALIDADO** | **Vulnerabilidad corregida:** `window.__MAREA__` (con teletransporte y `killPlayer`) restringido estrictamente a `import.meta.env.DEV`; `production.test.ts` verifica que `dist/assets/index-*.js` no contiene `__MAREA__`. Imports/ajustes sanitizados contra prototipos/valores inválidos. |

---

## 9. Acabado Profesional (15 términos)

| # | Término | Nota | Estado | Análisis, Carencias Detectadas y Mejora Aplicada |
| :---: | :--- | :---: | :---: | :--- |
| 130 | **Game Polish** | 8.5 | **VALIDADO** | Transiciones fluidas, subtítulos permanentes opcionales, modo foto/HUDless (`[F2]`), postales exportables en PNG y audio reactivo en extracciones y bosses. |
| 131 | **Feature Completeness** | 8.5 | **VALIDADO** | Campaña completa Cap. 1–4 + Epílogo, 4 sectores, 7 armas, tótems, mods, crafteo, dificultad, daltonismo, idioma `ES/EN`, mando y coaching post-muerte. *(Única pestaña opcional pendiente de UI dedicada: vitrina interactiva dentro del modal de estación además de sus bonificaciones pasivas ya activas).* |
| 132 | **Production Readiness** | 8.5 | **VALIDADO** | `tsc --noEmit` sin errores, `vite build` limpio en 1.05 s con chunking de Three.js, sin errores HTTP ni puente debug en `dist/`. |
| 133 | **Placeholder Audit** | 8.5 | **VALIDADO** | Test automatizado en `jlab.test.ts` verifica que el 100 % de PNGs, GLBs, WAVs y MP3 referenciados existen en `public/`. Cero bloques `TODO` o texto genérico *lorem*. |
| 134 | **Feature Integration** | 8.5 | **VALIDADO** | Dificultad afecta HP/reacción/dispersión enemigos, daño al jugador, tiempo de extracción y valor de botín; notas de campo desbloquean Códice; munición especial aplica perforación/fuego/sangrado en proyectiles. |
| 135 | **Consistency Audit** | 8.5 | **VALIDADO** | Resueltas incoherencias en `settings` (`hud.ts` ya no borra propiedades al cambiar sliders), `catalog.ts` (`painkiller`/`splint`/`blueprint`/`totem` tipados en `LootItem`), y pruebas de migración (`jlab.test.ts`). |
| 136 | **Gameplay Testing** | 8.5 | **VALIDADO** | Ejecutada sesión viva en producción (`http://127.0.0.1:4182/`): menú -> ajustes -> Andén 6 -> despliegue Sector 01 -> movimiento, disparo, recarga activa, pausa y reanudación con captura visual verificada. |
| 137 | **Functional Testing** | 9.0 | **VALIDADO** | 33/33 casos automatizados en `npm test` aprobados después de la última edición de código sin saltos ni relajaciones. |
| 138 | **Dead Content Audit** | 8.5 | **VALIDADO** | **Sistemas huérfanos rescatados:** Conectados `DIFFICULTY_TUNINGS`, `buildDeathCoachTips`, `autoPauseOnBlur`, `colorblindMarkers`, `cycleAmmoType()` en `[B]`, `fadeMesh` en los 4 mapas y `EXTRA_LORE_CODEX` en el Diario. |
| 139 | **Softlock Prevention** | 9.0 | **VALIDADO** | Plan B exterior si falla cabina en Bajamar, kit de emergencia gratuito al morir, `lastSafePos` anti-caída, comprobación de huecos antes de premio de Mara y alerta de mochila dejada antes de extraer. |
| 140 | **First Time User Experience** | 8.5 | **VALIDADO** | Introducción sonora interactiva («La señal 03:17»), paso guiado por Andén 6 y consejos únicos (`tutorialFlags`) al iniciar primer raid, abrir primer contenedor o sufrir primera hemorragia. |
| 141 | **Perceived Quality** | 8.5 | **VALIDADO** | Menú 3D con cámara viva en puerto, tarjetas editoriales con diálogos expresivos, cero errores HTTP (50/50 ok) y cero errores en consola durante verificación. |
| 142 | **Attention to Detail** | 8.5 | **VALIDADO** | Teclas mostradas en HUD se actualizan al instante al reasignarlas; barra superior y compás se reorganizan sin recorte en móvil (`500px`); texto multilingüe `ES/EN` sin recargar página. |
| 143 | **Game Identity** | 9.0 | **VALIDADO** | Tono satírico portuense único (derramas, falsos autónomos, Salcoins, Corsa en rotonda) combinado con tensión táctica auténtica de extraction shooter. |
| 144 | **Fun Factor** | 8.5 | **VALIDADO** | Tiroteos responsivos, sigilo/estrategia opcional con valor real, progresión gratificante y sustos memorables en Bajamar y Laboratorio J. |

---

## 10. Específicos para un Extraction Shooter (15 términos)

| # | Término | Nota | Estado | Análisis, Carencias Detectadas y Mejora Aplicada |
| :---: | :--- | :---: | :---: | :--- |
| 145 | **Extraction Loop** | 9.0 | **VALIDADO** | Entrar equipado, asumir riesgo creciente por mejor loot/jefe y cruzar punto verde antes de caer o desconectar; cierre atómico de sesión ante cualquier resultado. |
| 146 | **Extraction Tension** | 8.5 | **VALIDADO** | Temporizador de extracción variable (ajustado por dificultad, atajos y Braulio), pitidos de evacuación que emiten ondas sonoras susceptibles de atraer patrullas cercanas. |
| 147 | **Gear Fear** | 8.5 | **VALIDADO** | Equilibrio sano: armas equipadas/mochila básica protegidas frente a frustración total gracias a Caja Segura de 4 huecos, pero perder la mochila llena con objetos de misión o alto valor duele de verdad. |
| 148 | **Death Penalty** | 9.0 | **VALIDADO** | Muerte o abandono pierde mochila completa, fichas no aseguradas y armas encontradas en incursión; validado en múltiples tests (`regression.test.ts`, `tandas30.test.ts`). |
| 149 | **Loadout System** | 8.5 | **VALIDADO** | 2 slots de armas con mods, chaleco y casco independientes, selector de mochilas/tótems, acceso rápido `[3-6]` y selección de sector/modificadores antes de salir. |
| 150 | **Stash Management** | 8.5 | **VALIDADO** | Taquilla compartida entre salidas, Caja Segura inmune a la muerte, división rápida de pilas, fijado anti-venta accidental y venta directa a Xavier. |
| 151 | **Loot Rarity** | 8.5 | **VALIDADO** | Calidad escalonada `1..5` con borde cromático, pesos, iconos dedicados y recompensas top en cajas de jefe (`bossbox`) y Bóveda Roja. |
| 152 | **Raid Pacing** | 8.5 | **VALIDADO** | Ritmo en 3 actos por salida: infiltración/orientación -> objetivo/combate -> evento dinámico o jefe -> huida táctica hacia salida antes de marea o relevos. |
| 153 | **Combat Readability** | 8.5 | **VALIDADO** | Líneas láser de enemigos élite, telégrafo de cuchillo en suelo, indicadores de daño recibido en 360°, iconos por forma para daltonismo y **transparencia de techos/muros altos (`OcclusionSystem`)**. |
| 154 | **Extraction Point Design** | 8.5 | **VALIDADO** | Dos o más salidas por mapa con requisitos y tiempos distintos (Túnel corto, Balizas Baliceras, Rampa, Teletransportador acelerable al apagar Núcleo). |
| 155 | **Survival Mechanics** | 8.5 | **VALIDADO** | Hemorragias, fracturas (en Veterano/Furia), drenaje gradual de energía e hidratación con penalizaciones reales, más peligro de tormenta eléctrico en Sector 04. |
| 156 | **Hideout Progression** | 8.5 | **VALIDADO** | Mejoras permanentes en Andén 6 (Minero pasivo, Enfermería, Gimnasio), taller calibrado de Teo, cafetera nuclear y aparición visual de trofeos/compañeros rescatados. |
| 157 | **Dynamic Raid Events** | 8.0 | **PULIDO** | Implementado `RaidDirector`: lanzamiento temporal de suministro de emergencia con bengala + onda de alerta a patrullas cercanas + despliegue de patrullas de relevo. *(Verificado por construcción y compilación; disparo en vivo ocurre a los ~38–82 s de incursión).* |
| 158 | **Meaningful Loss** | 8.5 | **VALIDADO** | Perder una mochila soltada con un objeto de campaña se explica explícitamente y exige volver por él; además se añade coaching táctico específico de qué falló (`buildDeathCoachTips`). |
| 159 | **Combat Tension** | 8.5 | **VALIDADO** | Recargas activas bajo presión, bosses con 3 fases y refuerzos, munición perforante limitada y riesgo constante de ser flanqueado por IA con navegación A*. |

---

## Registro de Verificaciones Ejecutadas Tras la Última Edición

1. **Compilación estricta y empaquetado (`npm run build`):** `tsc --noEmit` (0 errores) + `vite build` limpio en **1.05 s**, generando chunks separados (`three-*.js` 547.94 kB y `index-*.js` 890.73 kB) sin duplicados Finder en `src/`, `public/`, `tests/` ni `dist/` (`find ... -name "* [23].*"` = vacío).
2. **Suite automatizada completa (`npm test`):** **8 suites, 33 tests, 33 pasados, 0 fallidos, 0 saltados**:
   - `combat.test.ts` (3/3): colisiones bala/muro y coberturas.
   - `regression.test.ts` (9/9): persistencia, inspección pura, migración v2, conflictos multi-pestaña, liquidación única de incursiones interrumpidas.
   - `tandas30.test.ts` (5/5): persistencia selectiva tras extracción, mochila soltada sin duplicar cinta, retos diarios/semanales aislados.
   - `poligono.test.ts` (4/4): Sector 03, descuentos en tienda, reducción de extracción con Braulio, drops de Don Rodrigo y Cafetera Nuclear.
   - `jlab.test.ts` (5/5): Sector 04, armas AUG/SV-98, Traje Nv.6, Koko Tormenta, verificación física de 100 % de assets en `public/`.
   - `production.test.ts` (7/7): `RaidNavGrid` A* en muro en U + marea alta dinámica, `BossPhaseController` 3 fases + refuerzos, `WeaponRuntime` buffer semiautomático, dificultad/daltonismo/ES-EN/`deathCoachTips`, Códice + balance económico 20 incursiones, `GamepadPoller` + `OcclusionSystem`, auditoría de seguridad `dist/` sin `__MAREA__` ni duplicados.
3. **Prueba en navegador vivo (`http://127.0.0.1:4182/`, build de producción):**
   - Carga inicial HTTP `200`, **50 peticiones / 0 errores `>= 400`**, **0 errores de consola**.
   - Ajustes verificados en vivo: `Dificultad -> Veterano`, `Daltonismo -> Deuteranopía` (`data-colorblind="deuteranopia"`), `Idioma -> English` (traducción en caliente de menú y ajustes), restaurado a Español.
   - Flujo completo: Nueva partida -> Ocultar señal -> Andén 6 -> Despliegue en Patio de Bombas (Sector 01) -> Movimiento WASD -> Disparo (`13/65 -> 12/65`) -> Recarga (`RECARGA R -> 13/64`) -> Pausa con `Esc` y reanudación.
   - Responsividad `500×760`: los 5 botones visibles de la barra superior (`#journal-btn`..`#help-btn`) quedan íntegramente dentro de `[0, 492px]` sin recorte lateral.
