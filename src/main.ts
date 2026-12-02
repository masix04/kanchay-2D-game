import Phaser from 'phaser';
import './style.css';
import './ui/ui.css';
import { SoundEngine } from './audio/SoundEngine';
import { BRAND } from './config/brand';
import { OUTER_GROUND } from './presentation/art/courtyardPainter';
import { renderScale, screenSize } from './presentation/display';
import { BootScene } from './presentation/scenes/BootScene';
import { GameScene } from './presentation/scenes/GameScene';
import { GameUi } from './ui/GameUi';
import { DEFAULT_SETTINGS } from './ui/settings';

document.title = `${BRAND.title} — ${BRAND.subtitle}`;

const uiRoot = document.getElementById('ui');
if (!uiRoot) throw new Error('Missing #ui element');
// All sound is synthesised in code; the UI applies the saved settings and unlocks audio on the first tap.
const sound = new SoundEngine(DEFAULT_SETTINGS);
const ui = new GameUi(uiRoot, sound);

/**
 * The canvas always fills the window and is drawn at device resolution (up to
 * 2×) for sharp graphics; Phaser's zoom maps canvas pixels back to CSS pixels.
 * The game scene frames its camera for whatever size and shape results.
 */
const scale = renderScale();
const initial = screenSize();

const game = new Phaser.Game({
  title: BRAND.title,
  type: Phaser.AUTO,
  parent: 'game',
  width: Math.round(initial.width * scale),
  height: Math.round(initial.height * scale),
  backgroundColor: OUTER_GROUND,
  banner: false,
  disableContextMenu: true,
  scale: {
    mode: Phaser.Scale.NONE,
    zoom: 1 / scale,
  },
  render: {
    antialias: true,
  },
  // Physics is handled by our own engine-agnostic simulation layer, not Phaser's plugins.
  scene: [BootScene, new GameScene(ui, sound)],
});

let resizeQueued = false;
const fitToWindow = () => {
  if (resizeQueued) return;
  resizeQueued = true;
  // Wait a frame so the HUD's CSS layout has settled for the new size before the camera is framed.
  requestAnimationFrame(() => {
    resizeQueued = false;
    const { width, height } = screenSize();
    game.scale.resize(Math.round(width * scale), Math.round(height * scale));
  });
};
window.addEventListener('resize', fitToWindow);
window.addEventListener('orientationchange', fitToWindow);
