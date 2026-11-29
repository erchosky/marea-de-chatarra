import type {
  ColorblindMode,
  DifficultyId,
  GameSettings,
  KeyActionId,
  KeyBindings,
  LocaleId,
  QualityPreset,
} from '../game/types';

export const SETTINGS_STORAGE_KEY = 'marea_chatarra_settings_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  interact: 'KeyE',
  reload: 'KeyR',
  dash: 'Space',
  crouch: 'KeyC',
  map: 'KeyM',
  inventory: 'Tab',
  journal: 'KeyJ',
  melee: 'KeyV',
  grenade: 'KeyG',
  ap_ammo: 'KeyB',
  flashlight: 'KeyL',
  mark_crate: 'KeyX',
};

export const KEY_ACTION_LABELS: Record<KeyActionId, string> = {
  interact: 'Interactuar / Mangar / Dar la chapa',
  reload: 'Recargar (zona verde = flow táctico)',
  dash: 'Dash cobarde (esquiva balas)',
  crouch: 'Agacharse como rata en cobertura',
  map: 'Mapa de la gestoría',
  inventory: 'Saca / Caja Segura anti-Hacienda',
  journal: 'Libreta de marrones y códice',
  melee: 'Navajazo de rotonda',
  grenade: 'Piña de taller (mantener)',
  ap_ammo: 'Cambiar munición (STD / AP / INC / HP)',
  flashlight: 'Linterna chivata',
  mark_crate: 'Chivar cajón en el mapa',
};

export function formatKeyCodeLabel(code: string): string {
  if (code === 'Space') return 'Espacio';
  if (code === 'Tab') return 'Tab';
  if (code === 'Escape') return 'Esc';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function prefersReducedMotion(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

export function createDefaultSettings(): GameSettings {
  return {
    masterVolume: 0.85,
    sfxVolume: 0.9,
    musicVolume: 0.55,
    quality: typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 'low' : 'high',
    reducedCameraMotion: prefersReducedMotion(),
    uiScale: 1,
    renderScale: 1,
    mapMode: 'toggle',
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
    hudlessMode: false,
    subtitlesEnabled: true,
    difficulty: 'estandar',
    autoPauseOnBlur: true,
    colorblindMarkers: true,
    colorblindMode: 'none',
    locale: 'es',
  };
}

function validColorblindMode(v: unknown, fallback: ColorblindMode): ColorblindMode {
  if (v === 'none' || v === 'deuteranopia' || v === 'protanopia' || v === 'tritanopia') return v;
  return fallback;
}

function validLocale(v: unknown, fallback: LocaleId): LocaleId {
  if (v === 'es' || v === 'en') return v;
  return fallback;
}

function validDifficulty(v: unknown, fallback: DifficultyId): DifficultyId {
  if (v === 'explorador' || v === 'estandar' || v === 'veterano' || v === 'furia') return v;
  return fallback;
}

function clamp01(v: unknown, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

function validQuality(v: unknown, fallback: QualityPreset): QualityPreset {
  if (v === 'low' || v === 'medium' || v === 'high') return v;
  return fallback;
}

/**
 * Keys the engine reads directly (movement, sprint, hard-wired shortcuts). Rebinding an action onto one of
 * them used to make both fire at once (e.g. dash on W triggered on every step) or shadow the fixed shortcut.
 * KeyX is not listed: it is the default for «mark_crate» and the quack only plays when no crate is focused.
 */
export const RESERVED_KEY_CODES: Readonly<Record<string, string>> = {
  KeyW: 'Moverse',
  KeyA: 'Moverse',
  KeyS: 'Moverse',
  KeyD: 'Moverse',
  ArrowUp: 'Moverse',
  ArrowDown: 'Moverse',
  ArrowLeft: 'Moverse',
  ArrowRight: 'Moverse',
  ShiftLeft: 'Esprintar',
  ShiftRight: 'Esprintar',
  ControlLeft: 'Agacharse (mantener)',
  ControlRight: 'Agacharse (mantener)',
  Escape: 'Pausa',
  Enter: 'Confirmar',
  F2: 'Modo sin HUD',
  KeyF: 'Prismáticos / Recoger todo',
  KeyH: 'Ayuda',
  KeyI: 'Inventario',
  KeyK: 'Soltar mochila',
  KeyO: 'Consultar objetivo',
  KeyQ: 'Alternar arma',
  KeyT: 'Señuelo',
  KeyY: 'Escalera portátil',
  Digit1: 'Arma 1',
  Digit2: 'Arma 2',
  Digit3: 'Objeto rápido 3',
  Digit4: 'Objeto rápido 4',
  Digit5: 'Objeto rápido 5',
  Digit6: 'Inyector',
};

export function getReservedKeyAction(code: string): string | null {
  return Object.prototype.hasOwnProperty.call(RESERVED_KEY_CODES, code) ? RESERVED_KEY_CODES[code] : null;
}

function sanitizeKeyBindings(raw: unknown): KeyBindings {
  const out: KeyBindings = { ...DEFAULT_KEY_BINDINGS };
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_KEY_BINDINGS) as KeyActionId[]) {
    const code = r[key];
    if (typeof code === 'string' && code.length > 0 && code.length <= 24 && !getReservedKeyAction(code)) {
      out[key] = code;
    }
  }
  return out;
}

export function detectKeyBindingConflict(
  bindings: KeyBindings,
  action: KeyActionId,
  newCode: string
): KeyActionId | null {
  for (const k of Object.keys(bindings) as KeyActionId[]) {
    if (k !== action && bindings[k] === newCode) return k;
  }
  return null;
}

export function loadSettings(storage: StorageLike | null = getDefaultStorage()): GameSettings {
  const def = createDefaultSettings();
  if (!storage) return def;
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    if (!parsed || typeof parsed !== 'object') return def;
    const uiScale =
      parsed.uiScale === 1 || parsed.uiScale === 1.15 || parsed.uiScale === 1.25
        ? parsed.uiScale
        : def.uiScale;
    const renderScale =
      parsed.renderScale === 0.65 || parsed.renderScale === 0.85 || parsed.renderScale === 1
        ? parsed.renderScale
        : def.renderScale;
    return {
      masterVolume: clamp01(parsed.masterVolume, def.masterVolume),
      sfxVolume: clamp01(parsed.sfxVolume, def.sfxVolume),
      musicVolume: clamp01(parsed.musicVolume, def.musicVolume),
      quality: validQuality(parsed.quality, def.quality),
      reducedCameraMotion:
        typeof parsed.reducedCameraMotion === 'boolean'
          ? parsed.reducedCameraMotion
          : def.reducedCameraMotion,
      uiScale,
      renderScale,
      mapMode: parsed.mapMode === 'hold' ? 'hold' : 'toggle',
      keyBindings: sanitizeKeyBindings(parsed.keyBindings),
      hudlessMode: typeof parsed.hudlessMode === 'boolean' ? parsed.hudlessMode : false,
      subtitlesEnabled: typeof parsed.subtitlesEnabled === 'boolean' ? parsed.subtitlesEnabled : true,
      difficulty: validDifficulty(parsed.difficulty, def.difficulty ?? 'estandar'),
      autoPauseOnBlur: typeof parsed.autoPauseOnBlur === 'boolean' ? parsed.autoPauseOnBlur : true,
      colorblindMarkers: typeof parsed.colorblindMarkers === 'boolean' ? parsed.colorblindMarkers : true,
      colorblindMode: validColorblindMode(parsed.colorblindMode, def.colorblindMode ?? 'none'),
      locale: validLocale(parsed.locale, def.locale ?? 'es'),
    };
  } catch {
    return def;
  }
}

export function saveSettings(
  settings: GameSettings,
  storage: StorageLike | null = getDefaultStorage()
): { ok: boolean; error?: string } {
  if (!storage) return { ok: false, error: 'Almacenamiento no disponible' };
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'No se pudieron guardar los ajustes',
    };
  }
}
