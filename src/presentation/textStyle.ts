import type Phaser from 'phaser';

/** Base style for in-canvas text (temporary HUD; Milestone 5 moves the UI to an HTML overlay). */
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
