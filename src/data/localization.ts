import type { LocaleId } from '../game/types';

export type TranslationKey =
  | 'menu.continue'
  | 'menu.newGame'
  | 'menu.settings'
  | 'menu.controls'
  | 'pause.title'
  | 'pause.resume'
  | 'pause.settings'
  | 'pause.menu'
  | 'pause.abandon'
  | 'pause.map'
  | 'pause.base'
  | 'settings.title'
  | 'settings.tab.game'
  | 'settings.tab.audio'
  | 'settings.tab.display'
  | 'settings.tab.access'
  | 'settings.tab.keys'
  | 'settings.tab.save'
  | 'settings.difficulty'
  | 'settings.colorblind'
  | 'settings.language'
  | 'settings.autoPause'
  | 'settings.close'
  | 'hud.deploy'
  | 'hud.journal'
  | 'hud.inventory'
  | 'hud.pause'
  | 'hud.help'
  | 'raid.extracted'
  | 'raid.dead'
  | 'raid.abandoned'
  | 'raid.interrupted'
  | 'raid.coachTitle'
  | 'raid.difficultyLabel'
  | 'raid.retry'
  | 'raid.backToBunker';

const DICT: Record<LocaleId, Record<TranslationKey, string>> = {
  es: {
    'menu.continue': 'Continuar partida',
    'menu.newGame': 'Nueva partida',
    'menu.settings': 'Ajustes',
    'menu.controls': 'Controles',
    'pause.title': 'Pausa',
    'pause.resume': 'Reanudar',
    'pause.settings': 'Ajustes',
    'pause.menu': 'Volver al menú principal',
    'pause.abandon': 'Abandonar incursión',
    'pause.map': 'Mapa',
    'pause.base': 'Servicios del Andén',
    'settings.title': 'Ajustes',
    'settings.tab.game': 'Partida',
    'settings.tab.audio': 'Audio',
    'settings.tab.display': 'Gráficos',
    'settings.tab.access': 'Accesibilidad',
    'settings.tab.keys': 'Teclas',
    'settings.tab.save': 'Guardado',
    'settings.difficulty': 'Dificultad de incursión',
    'settings.colorblind': 'Paleta para daltonismo',
    'settings.language': 'Idioma de interfaz',
    'settings.autoPause': 'Pausar al cambiar de ventana',
    'settings.close': 'Cerrar (Esc)',
    'hud.deploy': 'Despliegue',
    'hud.journal': 'Diario',
    'hud.inventory': 'Mochila',
    'hud.pause': 'Pausa',
    'hud.help': 'Ayuda',
    'raid.extracted': 'BOTÍN EN CASA · ¡CHÚPATE ESA, SALMUERA!',
    'raid.dead': 'FIAMBRE SIN FINIQUITO',
    'raid.abandoned': 'BOMBA DE HUMO APLICADA',
    'raid.interrupted': 'TIRASTE DEL CABLE (VENTILADOR)',
    'raid.coachTitle': 'Regañina táctica de Mara & Teo tras cagarla',
    'raid.difficultyLabel': 'Nivel de putada',
    'raid.retry': 'Volver a tentar a la suerte',
    'raid.backToBunker': 'Volver al Andén 6',
  },
  en: {
    'menu.continue': 'Continue run',
    'menu.newGame': 'New campaign',
    'menu.settings': 'Settings',
    'menu.controls': 'Controls',
    'pause.title': 'Paused',
    'pause.resume': 'Resume',
    'pause.settings': 'Settings',
    'pause.menu': 'Return to Menu',
    'pause.abandon': 'Abandon raid',
    'pause.map': 'Map',
    'pause.base': 'Platform services',
    'settings.title': 'Settings',
    'settings.tab.game': 'Game',
    'settings.tab.audio': 'Audio',
    'settings.tab.display': 'Display',
    'settings.tab.access': 'Accessibility',
    'settings.tab.keys': 'Key bindings',
    'settings.tab.save': 'Save data',
    'settings.difficulty': 'Raid difficulty',
    'settings.colorblind': 'Colorblind palette',
    'settings.language': 'Interface language',
    'settings.autoPause': 'Auto-pause active raids when window loses focus',
    'settings.close': 'Close (Esc)',
    'hud.deploy': 'Deploy',
    'hud.journal': 'Journal',
    'hud.inventory': 'Bag',
    'hud.pause': 'Pause',
    'hud.help': 'Help',
    'raid.extracted': 'EXTRACTION COMPLETE',
    'raid.dead': 'MIA IN SECTOR',
    'raid.abandoned': 'RAID ABANDONED',
    'raid.interrupted': 'RAID INTERRUPTED',
    'raid.coachTitle': 'Tactical debrief for your next run',
    'raid.difficultyLabel': 'Difficulty',
    'raid.retry': 'Deploy again',
    'raid.backToBunker': 'Return to Platform 6',
  },
};

export function t(locale: LocaleId | undefined, key: TranslationKey): string {
  const loc = locale === 'en' ? 'en' : 'es';
  return DICT[loc][key] ?? DICT.es[key];
}

export function applyLocaleToDocument(locale: LocaleId | undefined): void {
  if (typeof document === 'undefined') return;
  const loc = locale === 'en' ? 'en' : 'es';
  document.documentElement.lang = loc;
  const nodes = document.querySelectorAll<HTMLElement>('[data-i18n]');
  for (const el of nodes) {
    const key = el.dataset.i18n as TranslationKey | undefined;
    if (!key) continue;
    if (key in DICT[loc]) {
      el.textContent = DICT[loc][key];
    }
  }
}
