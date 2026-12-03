import './style.css';
import './ui/ui.css';
import { SoundEngine } from './audio/SoundEngine';
import { BRAND } from './config/brand';
import { GameUi } from './ui/GameUi';
import { DEFAULT_SETTINGS } from './ui/settings';
import { Splash } from './ui/splash';

document.title = `${BRAND.title} — ${BRAND.subtitle}`;

const uiRoot = document.getElementById('ui');
if (!uiRoot) throw new Error('Missing #ui element');
// All sound is synthesised in code; the UI applies the saved settings and unlocks audio on the first tap.
const sound = new SoundEngine(DEFAULT_SETTINGS);
const ui = new GameUi(uiRoot, sound);

/**
 * The splash screen (painted by index.html) covers the start screen while the
 * game engine loads, then waits for a tap. That tap starts the sound, so the
 * first thing players hear is a marble dropping into the gaddha.
 */
const splash = Splash.mount({
  onStart: () => {
    sound.unlock();
    sound.play('clack', { strength: 0.6 });
    sound.play('gaddha', { delay: 0.14 });
    ui.focusScreen();
  },
});
splash?.stage('code');
ui.onReady(() => splash?.stage('ready'));

/**
 * The game engine (Phaser, the biggest download by far) loads separately.
 * Waiting one frame lets the browser paint first.
 */
requestAnimationFrame(() => {
  setTimeout(() => {
    import('./game')
      .then(({ startGame }) => {
        splash?.stage('engine');
        startGame(ui, sound);
      })
      .catch(() => {
        ui.showLoadError();
        splash?.fail();
      });
  }, 0);
});
