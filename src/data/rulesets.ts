import type {
  ChallengeModifierId,
  DoorConfigId,
  PlaystyleTitle,
  PreDeployRumor,
  RaidRuleset,
  RaidStats,
  SectorId,
  TimeOfDayId,
} from '../game/types';

export const RULESET_VERSION = 1;

export interface ModifierMeta {
  id: ChallengeModifierId;
  bit: number;
  name: string;
  shortTag: string;
  description: string;
}

export const CHALLENGE_MODIFIERS: Record<ChallengeModifierId, ModifierMeta> = {
  melee_only: {
    id: 'melee_only',
    bit: 1,
    name: 'Solo navaja de rotonda',
    shortTag: 'CUCHILLO',
    description: 'Armas de fuego decomisadas por Hacienda. Tu cuchillo [V] mete +55 % y esquivas como un loco.',
  },
  altered_routes: {
    id: 'altered_routes',
    bit: 2,
    name: 'Obras del Ayuntamiento',
    shortTag: 'RUTAS',
    description: 'Accesos secundarios cortados sin avisar y alcantarillas inundadas desde el minuto uno.',
  },
  night_watch: {
    id: 'night_watch',
    bit: 4,
    name: 'Turno de las 03:17',
    shortTag: 'NOCHE',
    description: 'Oscuridad cerrada para evadir al fisco, con patrullas nerviosas alumbrando con linternas.',
  },
  glass_cannon: {
    id: 'glass_cannon',
    bit: 8,
    name: 'Cristalito con Mala Leche',
    shortTag: 'FRÁGIL',
    description: '-35 % salud máxima (como dormir dos horas), pero +40 % de daño en todo lo que dispares o rajes.',
  },
};

export interface DoorConfigMeta {
  id: DoorConfigId;
  name: string;
  summary: string;
  precedenceNote: string;
}

export const DOOR_CONFIG_META: Record<DoorConfigId, DoorConfigMeta> = {
  A: {
    id: 'A',
    name: 'Configuración A · Turno Vago',
    summary: 'Muelle de carga abierto, pasarela despejada y anexo con el famoso PIN cutre (4719).',
    precedenceNote: 'La escalera exterior abierta en campaña se queda abierta por huevos.',
  },
  B: {
    id: 'B',
    name: 'Configuración B · Huelga de Grúa',
    summary: 'Contenedores atravesados en el muelle porque el gruista se fue al bar; anexo abierto de par en par.',
    precedenceNote: 'La escalera exterior abierta en campaña sigue funcionando igual.',
  },
  C: {
    id: 'C',
    name: 'Configuración C · Inspección de Trabajo',
    summary: 'El patio está blindado por miedo a una inspección: te toca nadar, romper ventana o usar escalera.',
    precedenceNote: 'La escalera exterior permanente abierta en campaña prevalece siempre sobre esta chapuza.',
  },
};

export interface TimeOfDayMeta {
  id: TimeOfDayId;
  name: string;
  lightLabel: string;
  shiftScheduleLabel: string;
  firstMinuteNote: string;
  ambientHex: number;
  sunHex: number;
  sunIntensity: number;
  fogHex: number;
  fogNear: number;
  fogFar: number;
  shiftTimeSec: number;
}

export const TIME_OF_DAY_META: Record<TimeOfDayId, TimeOfDayMeta> = {
  dawn: {
    id: 'dawn',
    name: 'Alba con Resaca (06:15)',
    lightLabel: 'Sol molesto y niebla de puerto sucio',
    shiftScheduleLabel: 'Los guardias salen del bar a los 35 s',
    firstMinuteNote: 'Minuto 1: luz fría de lunes y relevo de resaca por el canal al segundo 35.',
    ambientHex: 0x6f8fa8,
    sunHex: 0xffe4bd,
    sunIntensity: 1.55,
    fogHex: 0x162430,
    fogNear: 36,
    fogFar: 98,
    shiftTimeSec: 35,
  },
  dusk: {
    id: 'dusk',
    name: 'Hora Feliz en el Dique (19:40)',
    lightLabel: 'Luz ámbar dramática y sombras largas',
    shiftScheduleLabel: 'Cambio de turno con prisas a los 48 s',
    firstMinuteNote: 'Minuto 1: atardecer bonito para un tiroteo feo; relevo al segundo 48.',
    ambientHex: 0x8f7460,
    sunHex: 0xffa85c,
    sunIntensity: 1.45,
    fogHex: 0x201c22,
    fogNear: 34,
    fogFar: 92,
    shiftTimeSec: 48,
  },
  night: {
    id: 'night',
    name: 'Madrugada 02:30 (Sin Alumbrado)',
    lightLabel: 'El Ayuntamiento apagó las farolas para ahorrar',
    shiftScheduleLabel: 'Patrullas asustadas con linterna al segundo 28',
    firstMinuteNote: 'Minuto 1: no ves un pimiento sin linterna [L]; guardias paranoicos al segundo 28.',
    ambientHex: 0x25354c,
    sunHex: 0x7cb6ff,
    sunIntensity: 0.72,
    fogHex: 0x09111b,
    fogNear: 20,
    fogFar: 62,
    shiftTimeSec: 28,
  },
};

export function hashString32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic Mulberry32 PRNG strictly separated from cosmetic effects. */
export function createDeterministicRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getGameDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getGameWeekKey(now = new Date()): string {
  const tmp = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function createCampaignRuleset(
  sectorId: SectorId,
  doorConfig: DoorConfigId = 'A',
  timeOfDay: TimeOfDayId = 'dawn',
  timedEvacuation = false,
  seedOverride?: number
): RaidRuleset {
  const seed = seedOverride ?? (Date.now() & 0xfffff);
  const rs: RaidRuleset = {
    mode: 'campaign',
    sectorId,
    doorConfig,
    timeOfDay,
    modifiers: timeOfDay === 'night' ? ['night_watch'] : [],
    seed,
    seedLabel: `Campaña · Puertas ${doorConfig}`,
    rulesVersion: RULESET_VERSION,
    timedEvacuation,
  };
  rs.code = encodeChallengeCode(rs);
  return rs;
}

export function createDailySeedRuleset(dateKey = getGameDateKey()): RaidRuleset {
  const seed = hashString32(`DAILY:${dateKey}:v${RULESET_VERSION}`) % 999983;
  const rng = createDeterministicRng(seed);
  const doors: DoorConfigId[] = ['A', 'B', 'C'];
  const times: TimeOfDayId[] = ['dawn', 'dusk', 'night'];
  const doorConfig = doors[Math.floor(rng() * doors.length)];
  const timeOfDay = times[Math.floor(rng() * times.length)];
  const mods: ChallengeModifierId[] = timeOfDay === 'night' ? ['night_watch'] : [];
  const rs: RaidRuleset = {
    mode: 'daily',
    sectorId: 'aduana_bajamar',
    doorConfig,
    timeOfDay,
    modifiers: mods,
    seed,
    seedLabel: `Semilla diaria ${dateKey} (v${RULESET_VERSION})`,
    rulesVersion: RULESET_VERSION,
    timedEvacuation: true,
  };
  rs.code = encodeChallengeCode(rs);
  return rs;
}

export function createWeeklyChallengeRuleset(weekKey = getGameWeekKey()): RaidRuleset {
  const seed = hashString32(`WEEKLY:${weekKey}:v${RULESET_VERSION}`) % 999983;
  const rng = createDeterministicRng(seed);
  const presets: Array<{
    name: string;
    doorConfig: DoorConfigId;
    timeOfDay: TimeOfDayId;
    modifiers: ChallengeModifierId[];
  }> = [
    {
      name: 'Navaja y Marea',
      doorConfig: 'B',
      timeOfDay: 'dusk',
      modifiers: ['melee_only', 'altered_routes'],
    },
    {
      name: 'Ronda sin Linterna',
      doorConfig: 'C',
      timeOfDay: 'night',
      modifiers: ['night_watch', 'glass_cannon'],
    },
    {
      name: 'Corte Rápido en Bajamar',
      doorConfig: 'A',
      timeOfDay: 'night',
      modifiers: ['melee_only', 'night_watch'],
    },
  ];
  const pick = presets[Math.floor(rng() * presets.length)];
  const rs: RaidRuleset = {
    mode: 'weekly',
    sectorId: 'aduana_bajamar',
    doorConfig: pick.doorConfig,
    timeOfDay: pick.timeOfDay,
    modifiers: [...pick.modifiers],
    seed,
    seedLabel: `Reto semanal ${weekKey} · ${pick.name}`,
    rulesVersion: RULESET_VERSION,
    timedEvacuation: true,
  };
  rs.code = encodeChallengeCode(rs);
  return rs;
}

function modifierListToMask(mods: ChallengeModifierId[]): number {
  let mask = 0;
  for (const m of mods) {
    const def = CHALLENGE_MODIFIERS[m];
    if (def) mask |= def.bit;
  }
  return mask;
}

function maskToModifierList(mask: number): ChallengeModifierId[] {
  const out: ChallengeModifierId[] = [];
  for (const meta of Object.values(CHALLENGE_MODIFIERS)) {
    if ((mask & meta.bit) !== 0) out.push(meta.id);
  }
  return out;
}

function checksum4(payload: string): string {
  const h = hashString32(`CHK:${payload}`);
  return (h % 1679616).toString(36).toUpperCase().padStart(4, '0');
}

/**
 * Idea 29: Versioned Challenge Code format:
 * MDC{ver}-{SEC}-{DOOR}{TOD}-{MASK}-{SEED36}-{CHK4}
 * Example: MDC1-BJ-BN-05-4K9A-7Q2M
 */
export function encodeChallengeCode(ruleset: RaidRuleset): string {
  const sec =
    ruleset.sectorId === 'jlab_tormenta'
      ? 'JL'
      : ruleset.sectorId === 'poligono_sal'
        ? 'PS'
        : ruleset.sectorId === 'aduana_bajamar'
          ? 'BJ'
          : 'ZC';
  const tod = ruleset.timeOfDay === 'dawn' ? 'D' : ruleset.timeOfDay === 'dusk' ? 'K' : 'N';
  const mask = modifierListToMask(ruleset.modifiers).toString(16).toUpperCase().padStart(2, '0');
  const seed36 = (Math.max(1, Math.floor(ruleset.seed)) % 1679616).toString(36).toUpperCase().padStart(4, '0');
  const body = `MDC${ruleset.rulesVersion}-${sec}-${ruleset.doorConfig}${tod}-${mask}-${seed36}`;
  return `${body}-${checksum4(body)}`;
}

export type DecodeChallengeCodeResult =
  | { ok: true; ruleset: RaidRuleset; previewLines: string[] }
  | { ok: false; reason: 'incomplete' | 'invalid_format' | 'incompatible_version' | 'bad_checksum'; message: string };

export function decodeChallengeCode(rawInput: string): DecodeChallengeCodeResult {
  const clean = rawInput.trim().toUpperCase().replace(/\s+/g, '');
  if (!clean || clean.length < 12) {
    return {
      ok: false,
      reason: 'incomplete',
      message: 'Código incompleto. Formato esperado: MDC1-BJ-AD-00-1A2B-XXXX.',
    };
  }
  const parts = clean.split('-');
  if (parts.length !== 6 || !parts[0].startsWith('MDC')) {
    return {
      ok: false,
      reason: 'invalid_format',
      message: 'Formato no reconocido. Debe empezar por MDC1- y tener 6 bloques separados por guiones.',
    };
  }
  const ver = Number.parseInt(parts[0].slice(3), 10);
  if (!Number.isFinite(ver)) {
    return { ok: false, reason: 'invalid_format', message: 'Versión de reglas ilegible en el prefijo MDC.' };
  }
  if (ver !== RULESET_VERSION) {
    return {
      ok: false,
      reason: 'incompatible_version',
      message: `Versión de reglas incompatible (código v${ver}, este juego usa v${RULESET_VERSION}).`,
    };
  }
  const [prefix, secStr, doorTod, maskHex, seed36, chk] = parts;
  const body = `${prefix}-${secStr}-${doorTod}-${maskHex}-${seed36}`;
  if (checksum4(body) !== chk) {
    return {
      ok: false,
      reason: 'bad_checksum',
      message: 'El código tiene un dígito alterado o la suma de control no coincide.',
    };
  }
  const sectorId: SectorId | null =
    secStr === 'JL'
      ? 'jlab_tormenta'
      : secStr === 'PS'
        ? 'poligono_sal'
        : secStr === 'BJ'
          ? 'aduana_bajamar'
          : secStr === 'ZC'
            ? 'zona_cero'
            : null;
  if (!sectorId) {
    return { ok: false, reason: 'invalid_format', message: `Sector desconocido "${secStr}" (usa ZC, BJ, PS o JL).` };
  }
  if (doorTod.length !== 2) {
    return { ok: false, reason: 'invalid_format', message: 'Bloque de puertas/hora inválido.' };
  }
  const doorChar = doorTod[0] as DoorConfigId;
  const todChar = doorTod[1];
  if (doorChar !== 'A' && doorChar !== 'B' && doorChar !== 'C') {
    return { ok: false, reason: 'invalid_format', message: `Configuración de puertas "${doorChar}" no válida (A/B/C).` };
  }
  const timeOfDay: TimeOfDayId | null = todChar === 'D' ? 'dawn' : todChar === 'K' ? 'dusk' : todChar === 'N' ? 'night' : null;
  if (!timeOfDay) {
    return { ok: false, reason: 'invalid_format', message: `Franja horaria "${todChar}" no válida (D/K/N).` };
  }
  const mask = Number.parseInt(maskHex, 16);
  const seed = Number.parseInt(seed36, 36);
  if (!Number.isFinite(mask) || !Number.isFinite(seed)) {
    return { ok: false, reason: 'invalid_format', message: 'Semilla o modificadores inválidos.' };
  }
  const modifiers = maskToModifierList(mask);
  const ruleset: RaidRuleset = {
    mode: 'custom_code',
    sectorId,
    doorConfig: doorChar,
    timeOfDay,
    modifiers,
    seed,
    seedLabel: `Código ${clean}`,
    rulesVersion: ver,
    code: clean,
    timedEvacuation: true,
  };
  const modNames = modifiers.length > 0 ? modifiers.map((m) => CHALLENGE_MODIFIERS[m].name).join(', ') : 'Sin modificadores raros';
  return {
    ok: true,
    ruleset,
    previewLines: [
      `Sector: ${
        sectorId === 'jlab_tormenta'
          ? 'Laboratorio J · Núcleo de Tormenta'
          : sectorId === 'poligono_sal'
            ? 'El Polígono de la Sal · Gestoría'
            : sectorId === 'aduana_bajamar'
              ? 'La Aduana de Bajamar'
              : 'Patio de Bombas · Zona Cero'
      }`,
      `Puertas: ${DOOR_CONFIG_META[doorChar].name}`,
      `Hora: ${TIME_OF_DAY_META[timeOfDay].name}`,
      `Reglas: ${modNames}`,
      `Semilla: #${seed} · Reglas v${ver} · Contrarreloj activo (no altera la campaña)`,
    ],
  };
}

export function getRulesetRecordKey(ruleset: RaidRuleset): string {
  const mods = [...ruleset.modifiers].sort().join('+') || 'std';
  return `${ruleset.sectorId}|${ruleset.mode}|${ruleset.doorConfig}|${ruleset.timeOfDay}|${mods}|v${ruleset.rulesVersion}`;
}

/** Idea 10: Pre-deploy rumors with source, confidence, and world explanation when false. */
const RUMOR_POOL: Array<Omit<PreDeployRumor, 'isTrue'>> = [
  {
    id: 'rumor_annex_open',
    source: 'Los Baliceros',
    confidence: 'media',
    text: 'Los Baliceros juran que el guardia de turno dejó la puerta del anexo este abierta porque salió corriendo al baño tras comerse un kebab sospechoso.',
    effectKind: 'annex_open',
    falseExplanation: 'Nota clavada en el marco: «Falsa alarma, shur. Ya volvió del baño, se lavó poco las manos y volvió a echar el cerrojo a las 04:00.»',
  },
  {
    id: 'rumor_calm_patrol',
    source: 'Frecuencia de Chatarra',
    confidence: 'dudosa',
    text: 'Un chivatazo de bar dice que la patrulla del muelle ha bajado la guardia porque están viendo el partido pirata en el móvil.',
    effectKind: 'calm_patrol',
    falseExplanation: 'Post-it en la garita: «Se cayó RojaDirecta en el minuto 12. Turno cabreado y disparando al doble de ganas.»',
  },
  {
    id: 'rumor_low_tide',
    source: 'Medidor de Teo',
    confidence: 'alta',
    text: 'Teo jura por su abuela (y tres bridas del todo a cien) que la marea baja aguantará medio minuto extra hoy.',
    effectKind: 'low_tide_window',
    falseExplanation: 'Cartel empapado en el canal: «Válvula atascada con toallitas húmedas. La pleamar entró antes que las profecías de cuñado de Teo.»',
  },
  {
    id: 'rumor_salcoin_stash',
    source: 'Foro Clandestino (+prv)',
    confidence: 'media',
    text: 'Se rumorea que Don Rodrigo escondió dinero negro en la taquilla de Gestoría para comprarse otro Opel Corsa de repuesto.',
    effectKind: 'stash_bonus',
    falseExplanation: 'Nota del moderador en el rack: «Hilo cerrado y premio confiscado por hablar mal del coche oficial del jefe.»',
  },
];

export function rollPreDeployRumor(seed: number, forceTruth?: boolean): PreDeployRumor {
  const rng = createDeterministicRng(seed ^ 0x51a7);
  const pick = RUMOR_POOL[Math.floor(rng() * RUMOR_POOL.length)];
  const truthThreshold = pick.confidence === 'alta' ? 0.72 : pick.confidence === 'media' ? 0.55 : 0.42;
  const isTrue = typeof forceTruth === 'boolean' ? forceTruth : rng() < truthThreshold;
  return { ...pick, isTrue };
}

/** Idea 28: Verifiable playstyle titles with explicit data-backed reasons. */
export function evaluatePlaystyleTitles(
  stats: RaidStats,
  outcome: 'extracted' | 'dead' | 'abandoned' | 'interrupted',
  hadDroppedBackpackAtEnd: boolean
): PlaystyleTitle[] {
  const out: PlaystyleTitle[] = [];

  if (outcome === 'extracted' && !stats.alarmTriggered && (stats.spottedCount ?? 0) === 0 && (stats.damageTaken ?? 0) === 0) {
    out.push({
      id: 'fantasma',
      label: 'Rata Ninja Nivel Dios',
      reason: 'Extracción sin alarmas, sin que te vieran el pico y con 0 de daño. Ni Hacienda te encuentra.',
    });
  } else if (outcome === 'extracted' && !stats.alarmTriggered && (stats.damageTaken ?? 0) <= 15) {
    out.push({
      id: 'sombra_seca',
      label: 'Escaqueo Profesional',
      reason: `Salida discreta sin timbres y encajando apenas ${Math.round(stats.damageTaken ?? 0)} de pupa.`,
    });
  }

  if (outcome === 'extracted' && (stats.backpackWeightAtExtract ?? 0) >= 3.5) {
    out.push({
      id: 'mula',
      label: 'Síndrome de Diógenes Táctico',
      reason: `Extracción cargando ${(stats.backpackWeightAtExtract ?? 0).toFixed(2)} kg de chatarra (umbral ≥ 3,5 kg).`,
    });
  }

  if ((stats.droppedBackpackCount ?? 0) > 0 && outcome === 'extracted' && !hadDroppedBackpackAtEnd) {
    out.push({
      id: 'corredor_ligero',
      label: 'Suelta-Lastre Listillo',
      reason: 'Tiraste la mochila para correr como cobarde y volviste a por ella antes de escapar.',
    });
  } else if (hadDroppedBackpackAtEnd && outcome === 'extracted') {
    out.push({
      id: 'sin_equipaje',
      label: 'El Becario que Huye',
      reason: 'Saliste por piernas dejando la mochila abandonada en el barro como un divorcio feo.',
    });
  }

  if (stats.swamCanal) {
    out.push({
      id: 'anfibio',
      label: 'Pato en Aguas Fecales',
      reason: 'Cruzaste a nado el canal de aguas turbias con el arma guardada. Luego toca ducha con lejía.',
    });
  }

  if (stats.decoyUsed || (stats.binocMarks ?? 0) >= 2) {
    out.push({
      id: 'observador',
      label: 'Vieja del Visillo Armada',
      reason: `Cotilleo táctico verificado (${stats.binocMarks ?? 0} marcas${stats.decoyUsed ? ' + señuelo troll' : ''}).`,
    });
  }

  if ((stats.meleeKills ?? 0) >= 2) {
    out.push({
      id: 'afilador',
      label: 'Carnicero de Rotonda',
      reason: `${stats.meleeKills} bajas a navajazo limpio en la misma incursión. Muy sano todo.`,
    });
  }

  if (stats.poligonoBossKilled) {
    out.push({
      id: 'baneo_moderador',
      label: 'Cierra-Foros',
      reason: 'Mandaste al hoyo a Don Rodrigo y confiscaste su derecho a banear hilos.',
    });
  } else if ((stats.minersDestroyed ?? 0) >= 2) {
    out.push({
      id: 'corte_salcoin',
      label: 'Pincha-Burbujas',
      reason: 'Reventaste los dos racks de Salcoin dejando llorando a treinta criptobros.',
    });
  }

  if (outcome === 'extracted' && stats.elapsedSec <= 95) {
    out.push({
      id: 'relampago',
      label: 'Eyaculación Precoz Táctica',
      reason: `Entrar, mangar y pirar en ${Math.round(stats.elapsedSec)} s. Récord de escaqueo.`,
    });
  }

  if (outcome === 'dead') {
    out.push({
      id: 'baja_burocratica',
      label: 'Fiambre Sin Convenio',
      reason: `Palmaste en ${Math.round(stats.elapsedSec)} s (${stats.kills} bajas). RR. HH. ya reutilizó tu taquilla.`,
    });
  } else if (outcome === 'abandoned') {
    out.push({
      id: 'retirada_prudente',
      label: 'Bomba de Humo',
      reason: `Abortaste a los ${Math.round(stats.elapsedSec)} s para salvar lo de la Caja Segura y tu dignidad restante.`,
    });
  }

  if (out.length === 0) {
    out.push({
      id: 'operador_constante',
      label: 'Currito del Plomo',
      reason: `${stats.kills} bajas y ${stats.containersOpened} cajas rebuscadas en ${Math.round(stats.elapsedSec)} s.`,
    });
  }

  return out.slice(0, 3);
}
