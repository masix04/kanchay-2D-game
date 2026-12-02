import type Phaser from 'phaser';

/** Base style for the little text drawn in the game world (score popups); the HUD itself is HTML. */
export const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'system-ui, "Segoe UI", Roboto, sans-serif',
  fontSize: '20px',
  color: '#fff8ec',
  stroke: '#2a1a0c',
  strokeThickness: 4,
  resolution: Math.min(window.devicePixelRatio || 1, 2),
};

/** 0xRRGGBB → '#rrggbb' */
export const cssColor = (color: number): string => '#' + color.toString(16).padStart(6, '0');
