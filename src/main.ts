import './style.css';
import './compatibility.css';
import { AssetLibrary } from './core/assets';
import { DuckovAudio } from './core/audio';
import { createGameDatabase } from './data/catalog';
import { DuckovEngine } from './game/engine';
import { HudController } from './ui/hud';

let activeEngine: DuckovEngine | null = null;

async function bootstrap(): Promise<void> {
  const hud = new HudController();
  const audio = new DuckovAudio();
  const assets = new AssetLibrary();
  let booting = false;

  const tryBoot = async (): Promise<void> => {
    if (booting) return;
    booting = true;
    try {
      hud.setLoading(10, 'Inicializando catálogo de Puerto Junco…');
      const db = createGameDatabase();

      // Polish #51: Allow testing WebGL failure safely via ?test_webgl_fail=1
      const params = new URLSearchParams(window.location.search);
      if (params.get('test_webgl_fail') === '1' && !window.sessionStorage.getItem('marea_webgl_retry_ok')) {
        window.sessionStorage.setItem('marea_webgl_retry_ok', '1');
        throw new Error('No se pudo inicializar el contexto WebGL 3D (simulación de prueba).');
      }

      const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
      if (!canvas) {
        throw new Error('No se encontró el lienzo 3D (#game-canvas).');
      }
      const context = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'default' });
      if (!context) {
        throw new Error('El navegador no pudo abrir WebGL 2. Comprueba que la aceleración gráfica esté disponible y vuelve a intentarlo.');
      }

      await assets.preloadCore((pct, label) => hud.setLoading(pct, label));

      hud.setLoading(95, 'Preparando Andén 6 y La Aduana de Bajamar…');
      activeEngine?.dispose();
      activeEngine = new DuckovEngine(canvas, db, assets, audio, hud, context);
      activeEngine.start();

      hud.setLoading(100, '¡Listo!');
      hud.hideLoading();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'El navegador no pudo inicializar WebGL para la escena 3D.';
      console.error('Error iniciando Marea de Chatarra:', err);
      hud.showFatalError(msg);
    } finally {
      booting = false;
    }
  };

  hud.onRetryBoot = () => {
    void tryBoot();
  };
  hud.onReturnToMenuFromError = () => {
    hud.hideLoading();
    void tryBoot();
  };

  await tryBoot();
}

void bootstrap();
