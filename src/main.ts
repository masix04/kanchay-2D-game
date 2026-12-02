import './style.css';
import './ui/ui.css';
import { SoundEngine } from './audio/SoundEngine';
import { BRAND } from './config/brand';
import { GameUi } from './ui/GameUi';
import { DEFAULT_SETTINGS } from './ui/settings';

document.title = `${BRAND.title} — ${BRAND.subtitle}`;

const uiRoot = document.getElementById('ui');
if (!uiRoot) throw new Error('Missing #ui element');
// All sound is synthesised in code; the UI applies the saved settings and unlocks audio on the first tap.
const sound = new SoundEngine(DEFAULT_SETTINGS);
const ui = new GameUi(uiRoot, sound);

/**
 * The start screen is plain HTML and appears at once; the game engine (Phaser,
 * the biggest download by far) loads behind it while players type their names.
 * Waiting one frame lets the browser paint the start screen first.
 */
requestAnimationFrame(() => {
  setTimeout(() => {
    import('./game')
      .then(({ startGame }) => startGame(ui, sound))
      .catch(() => ui.showLoadError());
  }, 0);
});
