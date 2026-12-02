import Phaser from 'phaser';
import './style.css';
import { BRAND } from './config/brand';
import { VIEW } from './config/gameConfig';
import { BootScene } from './presentation/scenes/BootScene';
import { GameScene } from './presentation/scenes/GameScene';

document.title = `${BRAND.title} — ${BRAND.subtitle}`;

new Phaser.Game({
  title: BRAND.title,
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW.designWidth,
  height: VIEW.designHeight,
  backgroundColor: '#2a1d12',
  banner: false,
  disableContextMenu: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: {
    antialias: true,
  },
  // Physics is handled by our own engine-agnostic simulation layer, not Phaser's plugins.
  scene: [BootScene, GameScene],
});
