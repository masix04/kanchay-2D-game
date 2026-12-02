import Phaser from 'phaser';
import type { SoundPort } from './audio/SoundPort';
import { BRAND } from './config/brand';
import { OUTER_GROUND } from './presentation/art/courtyardPainter';
import { renderScale, screenSize } from './presentation/display';
import type { GameUiPort } from './presentation/GameUiPort';
import { BootScene } from './presentation/scenes/BootScene';
import { GameScene } from './presentation/scenes/GameScene';

/**
 * Starts the game engine. Loaded separately from main.ts, after the start
 * screen has been painted, because Phaser is by far the biggest download.
 *
 * The canvas always fills the window and is drawn at device resolution (up to
 * 2×) for sharp graphics; Phaser's zoom maps canvas pixels back to CSS pixels.
 * The game scene frames its camera for whatever size and shape results.
 */
export function startGame(ui: GameUiPort, sound: SoundPort): Phaser.Game {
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
    // Sound is our own Web Audio engine (src/audio); Phaser's would open a second, unused audio context.
    audio: { noAudio: true },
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
  return game;
}
