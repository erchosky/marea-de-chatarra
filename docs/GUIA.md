# Escape from Duckov: guía del código descompilado

Guía para orientarse en el código y los recursos extraídos del juego (versión instalada por Steam, app 3167020, macOS).
Todas las rutas son relativas a esta carpeta.

## 1. Qué hay en cada carpeta

| Carpeta | Contenido |
|---|---|
| `Decompilado/TeamSoda.Duckov.Core/` | **El juego en sí.** ~1.100 archivos, 125.000 líneas. Aquí está casi todo. |
| `Decompilado/ItemStatsSystem/` | Sistema de objetos, inventarios, estadísticas y modificadores. |
| `Decompilado/Assembly-CSharp/` | Poco del juego: sobre todo ejemplos de plugins (ECM2, VLB…). |
| `Decompilado/TeamSoda.Duckov.Utilities/`, `SodaLocalization/`, `TeamSoda.MiniLocalizor/` | Utilidades y sistema de traducción. |
| `Decompilado/Librerias/` | 55 librerías de terceros descompiladas (A* Pathfinding, NodeCanvas, FMOD, EasySave3, Animancer, DOTween, Steamworks…). |
| `Assets/Assets/` | Recursos extraídos con AssetRipper: `Texture2D` (4.341 PNG), `Mesh` (3.866 GLB), `PrefabHierarchyObject` (3.107 prefabs como GLB), `SceneHierarchyObject` (63 escenas como GLB, 5,3 GB), `Sprite`, `Font`, `Shader`, `TerrainData`… |
| `Assets/Audio_FMOD/` | Los 568 sonidos y músicas del juego en WAV (extraídos de `Master.bank`). |
| `Assets/Assets/Resources/<idioma>/*.bytes` | Tablas de textos en CSV (`english`, `japanese`, `chinesesimplified`, `chinesetraditional`). |
| `Assets/Scripts/`, `Assets/Assemblies/` | Copia del código que generó AssetRipper (duplica `Decompilado/`; se puede borrar). |
| `ProyectoUnity/ExportedProject/` | **Proyecto Unity completo** (3,3 GB): prefabs con todos sus datos (`Assets/GameObject/*.prefab`, texto YAML), ScriptableObjects (`Assets/MonoBehaviour/*.asset`: misiones, enemigos, recetas, botín…), animaciones, materiales y escenas. Se puede abrir con Unity 2022.3 (no lo he probado). |
| `ProyectoUnity_Fuente/` | **Proyecto Unity con el código fuente del juego.** Igual que `ProyectoUnity/`, pero los 5 ensamblados del juego son código C# (`Assets/Scripts/<Ensamblado>/`, con su `.asmdef`) en vez de DLL, y todas las escenas, prefabs y assets apuntan a esos scripts. Ver sección 15. |
| `Objetos_Duckov.xlsx` | **Tabla de los 1.573 objetos**: ID, nombre en español, precio, peso y estadísticas. Hojas por categoría y una leyenda. |
| `Objetos_Duckov.json` | Los mismos datos en JSON, con todo en bruto. |
| `Enemigos_y_Recetas.xlsx` | **147 enemigos** (vida, experiencia, armas, protección, IA, resistencias, dinero), su equipo detallado, **269 recetas** (estación, ingredientes, desbloqueo, valor) y 494 objetos desmontables. |
| `Enemigos_y_Recetas.json` | Los mismos datos en JSON. |
| `Misiones_Mapas_Tiendas.xlsx` | **315 misiones** (quién las da, qué piden, recompensas, misiones previas y siguientes), **enemigos por mapa** (cuántos de cada tipo salen de media en cada mapa) y **12 tiendas** con sus 717 artículos (precio, stock, probabilidad y cómo se desbloquean). |
| `Misiones_Mapas_Tiendas.json` | Los mismos datos en JSON, incluidos los 858 generadores de enemigos uno a uno. |
| `Botin_y_Habilidades.xlsx` | **Botín**: los 5.630 contenedores de los 20 mapas agrupados por tipo, y una tabla de dónde encontrar cada objeto (unidades esperadas por mapa). **Habilidades**: 163 habilidades en 9 árboles con nivel, coste, tiempo, requisitos y efectos. |
| `Botin_y_Habilidades.json` | Los mismos datos en JSON. |
| `Edificios_y_Efectos.xlsx` | **27 edificios del refugio** (coste, requisitos de edificios y misiones, qué desbloquean) y **116 efectos (buffs)** (duración, niveles, qué hacen, qué objetos los aplican y cuáles los curan). |
| `Edificios_y_Efectos.json` | Los mismos datos en JSON. |
| `.herramientas/` | AssetRipper 2.0.0 y los scripts que generan la tabla (`scripts/`). Se puede borrar. |

Los `.glb` se abren en Blender (Archivo → Importar → glTF) o en cualquier visor glTF.

## 2. Arquitectura general

- **[GameManager](Decompilado/TeamSoda.Duckov.Core/GameManager.cs)**: un singleton que no se destruye entre escenas y que agrupa los gestores globales (audio, entrada, pausa, `SceneLoader`, `ModManager`, logros, dificultad). Si no existe, lo crea a partir del prefab `Resources/GameManager`.
- **[LevelManager](Decompilado/TeamSoda.Duckov.Core/LevelManager.cs)**: gestiona el nivel cargado: personaje principal, inicialización y eventos `OnEvacuated` y `OnMainCharacterDead`. Su propiedad `LevelManager.Rule` da acceso a la dificultad activa.
- **[SceneLoader](Decompilado/TeamSoda.Duckov.Core/SceneLoader.cs)** y `Duckov.Scenes/MultiSceneCore`: cada mapa se compone de varias escenas aditivas (`Level_X_Main` más sub-escenas `Level_X_1`, `_Cave`…).
- **[CharacterMainControl](Decompilado/TeamSoda.Duckov.Core/CharacterMainControl.cs)**: es el personaje, tanto el jugador como los enemigos, y es la clase más grande del juego (2.749 líneas). Con `CharacterMainControl.Main` se obtiene el jugador.
- **Acciones del personaje**: las clases `CA_*` (`CA_Attack`, `CA_Reload`, `CA_Dash`, `CA_UseItem`, `CA_Interact`…).
- **UI**: está en `Duckov.UI` (93 archivos, la mayor área del código).

### Mapas (escenas)

`MainMenu`, `Prologue_*`, `Level_Guide_*` (tutorial), `Base` / `Base_SceneV2` (refugio), `Level_GroundZero_*`, `Level_HiddenWarehouse_*`, `Level_Farm_*` (+ `JLab_Facility`), `Level_JLab_*`, `Level_Desert_*` (+ `Boss`), `Level_SnowMilitaryBase_*` (+ `ColdStorage`), `Level_SnowFactory`, `Level_StormZone_*` (B0–B4), `Level_StormPast_*`, `Level_Zombie_*`, `Level_ChallengeSnow_*`, `Level_SurivalChallenge_*`, `Level_DemoChallenge_*` y las escenas `Ending` / `Cutscene_Ending`.

## 3. Bucle de juego: la incursión

[RaidUtilities](Decompilado/TeamSoda.Duckov.Core/RaidUtilities.cs) guarda un `RaidInfo` con estos datos: ID, si el jugador murió, tiempo y experiencia ganada.

- `NewRaid()`: se llama al entrar en un mapa.
- `NotifyEnd()`: se llama al evacuar (`LevelManager.NotifyEvacuated`).
- `NotifyDead()`: se llama al morir. El cadáver con su equipo se guarda en `Item/LastDeadCharacter` para poder recuperarlo después.

## 4. Combate

### Fórmula de daño ([Health.Hurt](Decompilado/TeamSoda.Duckov.Core/Health.cs:308))

1. El golpe se ignora si el objetivo es invencible, ya está muerto o se está cargando la escena.
2. **Sangrado**: se tira `bleedChance`. Con *AdvancedDebuffMode* (dificultad), un golpe al jugador tiene un 20 % × bleedChance de causar **hueso roto** y un 12 % × bleedChance de causar **herida**. En el refugio no hay sangrado avanzado.
3. **Crítico = disparo a la cabeza**: si hay crítico, la armadura que se usa es la del **casco** (`HeadArmor`); si no, la del chaleco (`BodyArmor`).
4. Si el objetivo es el jugador, el daño se multiplica por `DamageFactor_ToPlayer` (depende de la dificultad).
5. Daño = `daño × (crítico ? critDamageFactor : 1)`.
6. **Armadura**: `multiplicador = 2 / (max(0, armadura − perforación) + 2)`.
   - Ejemplo: con armadura 4 y perforación 1 queda `2/5 = 0,4`, así que solo pasa el 40 % del daño.
   - En las incursiones, cada golpe resta `armorBreak` a la durabilidad del casco o del chaleco.
7. **Elementos**: el daño se reparte por elementos (físico por defecto) y cada parte se multiplica por la resistencia del objetivo a ese elemento. Cada parte hace como mínimo 1 punto.
8. Si la vida llega a 0 fuera de un mapa de incursión, se queda en 1 (no se puede morir en el refugio). Al matar a un enemigo, el jugador gana la estadística `Exp` del enemigo.

Entre IA, el daño se escala además por `aiCombatFactor` del atacante / defensor.

### Armas de fuego ([ItemAgent_Gun](Decompilado/TeamSoda.Duckov.Core/ItemAgent_Gun.cs), [Projectile](Decompilado/TeamSoda.Duckov.Core/Projectile.cs))

- **Daño por perdigón** = `Damage × multiplicador de la bala × multiplicador del personaje / ShotCount`.
- **Disparos del jugador**: el crítico **no es aleatorio**. Es 100 % si apuntas a la cabeza de un enemigo (`InputManager.AimingEnemyHead`) y 0 % si no. Los enemigos sí usan `CritRate` como probabilidad.
- **Caída por distancia**: a partir de la mitad del alcance (`BulletDistance / 2`), el daño se multiplica por `DmgOverDistance` (0,5 si no está definido).
- **Estadísticas del arma**: `ShootSpeed`, `Capacity`, `ReloadTime`, `Damage`, `CritRate`, `CritDamageFactor`, `ArmorPiercing`, `ArmorBreak`, `BulletSpeed`, `BulletDistance`, `Penetrate`, `ShotCount`, `ShotAngle`, `BurstCount`, `ADSTime`, `DefaultScatter`/`MaxScatter`/`ScatterGrow`/`ScatterRecover`, `RecoilVMin/VMax/HMin/HMax`, `SoundRange`…

### Estadísticas del personaje

`MaxWeight`, `InventoryCapacity`, `WalkSpeed`, `RunSpeed`, `Stamina`, `StaminaDrainRate`, `MaxEnergy`, `MaxWater`, `Armor`, `GunDamageMultiplier`, `GunCritRateGain`, `GunCritDamageGain`, `GunScatterMultiplier`, `RecoilControl`, `ReloadSpeedGain`, `MeleeDamageMultiplier`, `ViewAngle`, `ViewDistance`, `HearingAbility`, `NightVisionAbility`, `ColdProtection`, `HeatProtection`, `StormProtection`, `GasMask`, `PetCapcity`…

## 5. Objetos y estadísticas ([ItemStatsSystem](Decompilado/ItemStatsSystem/ItemStatsSystem/))

- **[Item](Decompilado/ItemStatsSystem/ItemStatsSystem/Item.cs)**: cada objeto tiene `TypeID` (su ID numérico), valor, calidad, peso, durabilidad y estadísticas (`StatCollection`). También tiene ranuras para accesorios (`SlotCollection`), modificadores, inventario propio (mochilas) y efectos.
- **[Stat.Recalculate](Decompilado/ItemStatsSystem/ItemStatsSystem/Stat.cs:106)**: los modificadores se ordenan por `Order` y se aplican así:
  - `Add` suma.
  - Los `PercentageAdd` del mismo `Order` se **suman entre sí** y se aplican juntos (`× (1 + suma)`).
  - Cada `PercentageMultiply` multiplica por separado (`× (1 + valor)`).
- **Datos de las armas**: los accesorios cambian sus estadísticas mediante modificadores; la configuración está en [ItemSetting_Gun](Decompilado/TeamSoda.Duckov.Core/ItemSetting_Gun.cs).

## 6. Economía ([EconomyManager](Decompilado/TeamSoda.Duckov.Core/Duckov.Economy/EconomyManager.cs))

- **Dos tipos de dinero**:
  - `Money` es el saldo de la **cuenta bancaria** (cajero / `ATMPanel`).
  - `Cash` es el dinero en efectivo: es el **objeto con ID 451** que llevas en el inventario.
- **Pagos**: `Pay(Cost)` comprueba que tienes suficiente, cobra el dinero y luego consume los objetos del coste.
- **Otros sistemas**: tiendas en `StockShop`, mercado negro en `Duckov.BlackMarkets` y minero de bitcoin en `Duckov.Bitcoins`.

## 7. IA

- **Árboles de comportamiento**: [AICharacterController](Decompilado/TeamSoda.Duckov.Core/AICharacterController.cs) usa **NodeCanvas**, con 4 árboles: `patrolTree`, `alertTree`, `combatTree` y `combat_Attack_Tree`.
- **Acciones disponibles**: están en `NodeCanvas.Tasks.Actions` (`SearchEnemyAround`, `TraceTarget`, `Shoot`, `Dash`, `UseDrug`, `TryToReloadIfEmpty`, `PickupSearchedItem`…).
- **Rutas**: la navegación usa A* Pathfinding. Los grafos precalculados de cada mapa están en `Assets/Assets/TextAsset/*PathChche.bytes`.
- **Tipos de enemigo**: los define [CharacterRandomPreset](Decompilado/TeamSoda.Duckov.Core/CharacterRandomPreset.cs). Los nombres internos aparecen en las partidas guardadas: `Cname_Scav`, `Cname_ScavRage`, `Cname_Usec`, `Cname_Wolf`, `Cname_Boss_Sniper`, `Cname_UltraMan`…

## 8. Dificultad ([Duckov.Rules](Decompilado/TeamSoda.Duckov.Core/Duckov.Rules/Ruleset.cs))

- **Niveles**: `RuleIndex` define Standard (0), Custom (1), Easy (11), ExtraEasy (12), StandardChallenge (13), Hard (21), ExtraHard (22) y Rage (23).
- **Parámetros de cada nivel**:
  - `damageFactor_ToPlayer`, `enemyHealthFactor`, `recoilMultiplier`
  - `enemyReactionTimeFactor`, `enemyAttackTimeFactor`, `enemyAttackTimeSpaceFactor`
  - `fogOfWar`, `advancedDebuffMode`, `spawnDeadBody`, `saveDeadbodyCount`

## 9. Misiones (`Duckov.Quests`)

- **Estructura**: una `Quest` tiene `Task`s y `Reward`s, y puede exigir `Condition`s previas.
- **Tipos de tarea**: matar X (`QuestTask_KillCount`), entregar objetos (`SubmitItems`), entregar dinero, llegar a un sitio, evacuar, construir, usar un objeto, desbloquear una habilidad y puntuaciones en los minijuegos.
- **Minijuegos**: están en `Duckov.MiniGames.*`: GoldMiner, BubblePoppers, SnakeForces, MouseDodger y un FPS de ejemplo.

## 10. Partidas guardadas ([SavesSystem](Decompilado/TeamSoda.Duckov.Core/Saves/SavesSystem.cs))

- **Ubicación**: `~/Library/Application Support/TeamSoda/Duckov/Saves/`
- **Formato**: archivos `Save_<n>.sav` en **JSON sin cifrar** (EasySave3), editables con cualquier editor de texto. Cada valor tiene la forma `{"__type": ..., "value": ...}`.
- **Copias de seguridad**: `.bac`, `.bac.01`… (hasta 10).
- **Ajustes globales**: `Global.json` (logros, permiso para cargar mods) y `Options.ES3`.
- **Claves principales**:
  - Personaje: `Item/MainCharacterItemData` (equipo), `MainCharacterHealth`, `EXP_Value`
  - Economía e inventario: `EconomyData` (dinero en la cuenta), `Inventory/PlayerStorage` (almacén), `Inventory/Inventory_Safe` (caja segura)
  - Progreso: `QuestData`, `PerkTree_*`, `BuildingData`, `Crafting/UnlockedFormulaIDs`, `MasterKeys`
  - Incursiones y estadísticas: `RaidInfo`, `Count/Kills/Cname_*`

> Haz copia antes de editar nada. Si el JSON queda mal formado, el juego intentará restaurar un backup.

## 11. Mods ([Duckov.Modding](Decompilado/TeamSoda.Duckov.Core/Duckov.Modding/ModManager.cs))

El juego tiene soporte oficial de mods, incluido el Steam Workshop:

- **Carpeta**: `Duckov.app/Contents/Mods/<MiMod>/` (es `Application.dataPath/Mods`).
- **`info.ini`**: tiene líneas `clave=valor`. `name` es obligatorio; `displayName`, `description`, `version` y `publishedFileId` son opcionales.
- **La DLL**: debe llamarse `<name>.dll`.
- **La clase principal**: tiene que llamarse exactamente `<name>.ModBehaviour` (namespace = name) y heredar de `Duckov.Modding.ModBehaviour`. Para engancharte, sobrescribe `OnAfterSetup()` y `OnBeforeDeactivate()`.
- **Opcional**: un `preview.png` en la misma carpeta.
- **Permiso**: hay que activar la opción de permitir mods en el juego (`AllowLoadingMod` en `Global.json`; en tu partida ya está a `true`).

Para compilar un mod, referencia las DLL de `Duckov.app/Contents/Resources/Data/Managed/` (TeamSoda.Duckov.Core, ItemStatsSystem, UnityEngine.*). El código descompilado sirve de documentación de la API.

## 12. Modo de depuración oculto ([CheatMode](Decompilado/TeamSoda.Duckov.Core/Duckov/CheatMode.cs), [CheatingManager](Decompilado/TeamSoda.Duckov.Core/CheatingManager.cs))

Se activa si existe un archivo llamado **`WWSSADADBA`** (sin extensión) en `~/Documents`.

> ⚠️ Al activarse, la partida queda marcada para siempre con `"Cheated": true`. Comprobado: `CheatingManager` está en el prefab `LevelManager`, que se carga en todos los niveles, así que funciona en la versión publicada.

| Tecla | Efecto |
|---|---|
| Ctrl izq. + `=` | Invencibilidad on/off |
| Alt izq. + `E` | Añadir experiencia |
| Num `*`, luego dígitos del teclado numérico, luego Num `+` | Escribir un ID de objeto y crearlo |
| Num `-` | Crear el objeto sobre el que está el ratón |
| Ctrl izq. + botón "atrás" del ratón | Teletransporte |
| Alt izq. + `S` | Abrir la pantalla de dormir |
| `/` | Crear vehículo de prueba |

## 13. Textos y traducciones

Las traducciones completas del juego, **incluido el español**, están en `Duckov.app/Contents/Resources/Data/StreamingAssets/Localization/<Idioma>.csv` (también copiadas en `ProyectoUnity/ExportedProject/Assets/StreamingAssets/Localization/`). Son 10 idiomas: español, inglés, francés, alemán, portugués, ruso, japonés, coreano y chino simplificado y tradicional. El formato es `clave,texto,versión,hoja`, con los caracteres especiales escapados con `\` (por ejemplo `\ ` es un espacio). La clave de un objeto es `Item_<Nombre>` y la de su descripción, `Item_<Nombre>_Desc`.

Además, `Assets/Assets/Resources/english/*.bytes` tiene una tabla antigua y parcial en CSV con el formato `clave,inglés,chino`:

- `Items.bytes`: nombres y descripciones de los objetos.
- `Quests.bytes`: misiones.
- `Characters.bytes`: personajes.
- `Dialogues.bytes`: diálogos.
- `Perks.bytes`: habilidades.
- `UIText.bytes`: textos de la interfaz.

Se abren con Excel o Numbers.

## 14. Limitaciones

- **El código no recompila tal cual**: se puede leer y buscar en él, pero recompilarlo para sustituir el juego no es práctico. Para modificar el juego, usa el sistema de mods (sección 11).
- **Datos de objetos**: ya están en `Objetos_Duckov.xlsx`. Los efectos de los buffs de consumibles e inyectores no están desglosados en columnas; solo aparecen en la descripción.
- **Enemigos y recetas**: ya están en `Enemigos_y_Recetas.xlsx`. Las columnas de valor de las recetas son fórmulas que se calculan al abrir el archivo.
- **Misiones, enemigos por mapa y tiendas**: ya están en `Misiones_Mapas_Tiendas.xlsx`. Los enemigos por mapa son una estimación, porque algunos generadores dependen de la hora, el clima o de entrar en una zona. 127 artículos de tienda están bloqueados y no aparece en los datos cómo se desbloquean.
- **Botín y habilidades**: ya están en `Botin_y_Habilidades.xlsx`. Las cantidades de botín son medias por partida, en dificultad normal, y no incluyen lo que sueltan los enemigos.
- **Edificios y efectos**: ya están en `Edificios_y_Efectos.xlsx`. Con esto, todos los datos de juego principales están en tablas; solo falta asociar cada sonido a su evento.
- **Recursos que fallaron**: unas 55 texturas internas de Unity no se exportaron (marcas de agua, fuentes del editor); no afectan al contenido del juego.

## 15. Proyecto Unity con código fuente (`ProyectoUnity_Fuente/`)

Copia del proyecto exportado en la que el código del juego ya no está como DLL, sino como fuente C# editable:

| Ensamblado | Carpeta | Depende de |
|---|---|---|
| TeamSoda.MiniLocalizor | `Assets/Scripts/TeamSoda.MiniLocalizor/` | — |
| SodaLocalization | `Assets/Scripts/SodaLocalization/` | MiniLocalizor |
| TeamSoda.Duckov.Utilities | `Assets/Scripts/TeamSoda.Duckov.Utilities/` | SodaLocalization |
| ItemStatsSystem | `Assets/Scripts/ItemStatsSystem/` | Utilities, SodaLocalization |
| TeamSoda.Duckov.Core | `Assets/Scripts/TeamSoda.Duckov.Core/` | los tres anteriores |

- **Versión de C#:** el código está descompilado en **C# 9**, la versión máxima que acepta Unity 2022.3. Por eso no es igual que `Decompilado/`, que usa C# 14. Para editar el proyecto, usa este.
- **Corrección a mano:** hubo que corregir una sola cosa (una variable con el nombre repetido en `ItemTreeExtensions.cs`).
- **Referencias reescritas:** 53.576 referencias a scripts en 3.617 escenas, prefabs y assets ahora apuntan a los `.cs`. No queda ninguna sin resolver ni ninguna a las DLL antiguas.
- **Comprobado con .NET:** los 5 ensamblados y `Assembly-CSharp` compilan con **0 errores** contra las DLL del proyecto y los módulos del motor. Los ensamblados compilados tienen exactamente los mismos tipos que las DLL originales (1.298 en Core).
- **No comprobado en Unity:** Unity no está instalado en este Mac. Para abrirlo hace falta **Unity 2022.3.62f2**. Problemas previsibles:
  - Los shaders exportados son esqueletos, así que muchos materiales se verán rosas o planos.
  - Los paquetes de Unity ya están como paquetes oficiales (ver abajo); Unity los descargará la primera vez que abras el proyecto (hace falta Internet).
- **Regenerarlo:** `.herramientas/scripts/instalar_fuente_unity.py` (tras volver a descompilar con `ilspycmd -p -lv CSharp9_0`). El proyecto de comprobación está en `.herramientas/compilacion/`.

### Paquetes oficiales de Unity (`Packages/manifest.json`)

Las 39 DLL de paquetes de Unity que había en `Assets/Plugins` se han sustituido por los paquetes oficiales. Las 24.903 referencias de escenas, prefabs y assets ahora apuntan a los scripts de esos paquetes, con los identificadores sacados de su código oficial. En `Plugins` quedan 63 DLL, todas de terceros (DOTween, Odin, FMOD, NodeCanvas…).

Cómo se determinó cada versión: se compara la DLL del juego con el código de cada versión publicada (nombres de tipos, miembros y textos). Script: `.herramientas/scripts/huella_paquetes.py`.

| Paquete | Versión | Cómo se determinó |
|---|---|---|
| Universal RP, RP Core, Shader Graph | 14.0.12 | Viene con el editor 2022.3.62 (confirmado en el repositorio de gráficos de Unity) |
| ugui | 1.0.0 | Viene con el editor |
| Addressables | 1.22.3 | **Exacta**: huella y `StreamingAssets/aa/settings.json` |
| Input System | 1.14.0 | **Exacta**: huella y versión del ensamblado |
| Splines | 2.8.0 | **Exacta** por huella |
| Visual Scripting | 1.9.11 | **Exacta** por huella |
| Burst | 1.8.23 | 1.8.22 o 1.8.23 (no tiene el aviso añadido en la 1.8.24) |
| Newtonsoft JSON | 3.2.2 | 3.2.1 o 3.2.2 (misma compilación 13.0.2+cf0a246) |
| Collections | 2.4.3 | Rango 2.4.0–2.4.3 |
| Mathematics | 1.3.3 | Rango 1.3.2–1.3.3 |
| TextMeshPro | 3.0.9 | Rango 3.0.5–3.0.9 |
| Timeline | 1.8.5 | Rango 1.8.1–1.8.5 |
| Cinemachine | 2.10.7 | Rango 2.10.2–2.10.7 |
| 2D Tilemap Extras | 3.1.3 | Rango 3.1.0–3.1.3 |
| Scriptable Build Pipeline | 2.2.4 | Rango 2.1.0–2.2.4 |
| ProBuilder | 5.2.4 | Rango 5.1.1–5.2.4 |
| Polybrush | 1.2.1 | Rango 1.1.3–1.2.1 |
| Memory Profiler | 1.1.6 | Rango 1.0.0–1.1.6 |
| Profiling Core | 1.0.3 | Rango 1.0.0–1.0.3 |
| Recorder | 4.0.3 | El juego solo incluye una parte mínima: no se puede distinguir |
| Terrain Tools | 5.0.6 | El juego solo incluye una parte mínima: no se puede distinguir |

- **Rangos:** las versiones del rango son idénticas en todo lo que se puede comparar (solo cambian correcciones internas). Se ha elegido la más reciente del rango. Las comprobaciones se apoyan entre sí: donde el juego declara la versión (Addressables, Input System), el método dio exactamente esa.
- **Umbra Soft Shadows:** la DLL de URP del juego llevaba dentro este asset de la Asset Store (Kronnect). Sus 10 tipos se han extraído a `Assets/Umbra/Runtime/` con un `Umbra.asmref` que los vuelve a meter en el ensamblado de URP, igual que en el proyecto original. Este código no se ha podido compilar aquí, porque necesita URP como código fuente y eso solo lo tiene el editor de Unity.
- **`System.Runtime.CompilerServices.Unsafe.dll`:** sigue en `Plugins`, porque no la aporta ningún paquete.
- **Verificado:** no queda ninguna referencia a las DLL quitadas, y todo el código del juego compila con 0 errores.
- **Sin verificar:** no se ha abierto en Unity.
- **Copia del estado anterior:** `.herramientas/respaldo_ProyectoUnity_Fuente/` (clon APFS, apenas ocupa espacio). Script de la migración: `.herramientas/scripts/paquetes_unity.py`.

