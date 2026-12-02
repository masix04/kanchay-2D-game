import Phaser from 'phaser';
import { BRAND } from '../../config/brand';
import type { PlayerId, PlayerProfile } from '../../core/types';
import { cssColor, TEXT_STYLE } from '../textStyle';

const CARD_W = 236;
const CARD_H = 70;
const MARGIN = 20;
const DEPTH = 10;

interface PlayerCard {
  readonly player: PlayerProfile;
  readonly x: number;
  readonly y: number;
  readonly frame: Phaser.GameObjects.Graphics;
  readonly name: Phaser.GameObjects.Text;
  readonly tag: Phaser.GameObjects.Text;
  readonly score: Phaser.GameObjects.Text;
}

export interface GameOverText {
  readonly title: string;
  readonly color: number;
  readonly scoreLine: string;
  readonly reason: string;
  /** Call to action, e.g. who breaks in the next match. */
  readonly prompt: string;
}

/**
 * Temporary in-canvas HUD: score cards, match status, hints, turn banners and
 * the game-over panel. Milestone 5 replaces it with an HTML overlay; the scene
 * only talks to it through these methods, so the swap stays local.
 */
export class HudView {
  private readonly cards: PlayerCard[];
  private readonly status: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private banner?: Phaser.GameObjects.Container;
  private gameOver?: Phaser.GameObjects.Container;
  private activeId: PlayerId | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    players: readonly PlayerProfile[],
  ) {
    const { width, height } = scene.scale.gameSize;
    this.cards = players.map((player, i) =>
      this.createCard(player, i === 0 ? MARGIN : width - MARGIN - CARD_W, MARGIN, i === 0),
    );

    scene.add
      .text(width / 2, 12, BRAND.title.toUpperCase(), { ...TEXT_STYLE, fontSize: '20px', fontStyle: 'bold' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH);
    this.status = scene.add
      .text(width / 2, 40, '', { ...TEXT_STYLE, fontSize: '16px', color: '#f3d9a4' })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH);
    this.hint = scene.add
      .text(width / 2, height - 12, '', { ...TEXT_STYLE, fontSize: '16px', align: 'center' })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH);
    scene.add
      .text(width - MARGIN, height - 12, 'R new match · 1 2 3 layouts · F fullscreen', {
        ...TEXT_STYLE,
        fontSize: '13px',
        color: '#e8d5b5',
        strokeThickness: 3,
      })
      .setOrigin(1, 1)
      .setDepth(DEPTH)
      .setAlpha(0.8);
    scene.add
      .text(MARGIN, height - 12, `${BRAND.subtitle} · Milestone 3 prototype`, {
        ...TEXT_STYLE,
        fontSize: '13px',
        color: '#e8d5b5',
        strokeThickness: 3,
      })
      .setOrigin(0, 1)
      .setDepth(DEPTH)
      .setAlpha(0.8);
  }

  setScores(scores: Readonly<Record<PlayerId, number>>, animate: boolean): void {
    for (const card of this.cards) {
      const next = String(scores[card.player.id] ?? 0);
      if (card.score.text === next) continue;
      card.score.setText(next);
      if (animate) {
        this.scene.tweens.add({ targets: card.score, scale: { from: 1.6, to: 1 }, duration: 420, ease: 'Back.easeOut' });
      }
    }
  }

  /** Highlights whose turn it is; null when nobody is shooting (match over). */
  setActive(playerId: PlayerId | null): void {
    this.activeId = playerId;
    for (const card of this.cards) this.drawCard(card);
  }

  setStatus(text: string): void {
    this.status.setText(text);
  }

  setHint(text: string): void {
    this.hint.setText(text);
  }

  /** A large message across the middle that fades out by itself. */
  showBanner(text: string, color: number, holdMs = 700): void {
    this.banner?.destroy();
    const { width, height } = this.scene.scale.gameSize;
    const label = this.scene.add
      .text(0, 0, text, { ...TEXT_STYLE, fontSize: '40px', fontStyle: 'bold', strokeThickness: 7 })
      .setOrigin(0.5);
    const stripW = Math.max(420, label.width + 120);
    const strip = this.scene.add
      .rectangle(0, 0, stripW, 74, 0x1d130b, 0.62)
      .setStrokeStyle(3, color, 0.9);
    // Above the marble cluster, so score popups around the gaddha stay visible.
    const banner = this.scene.add.container(width / 2, height * 0.27, [strip, label]).setDepth(30);
    this.banner = banner;
    banner.setAlpha(0).setScale(0.85);
    this.scene.tweens.chain({
      targets: banner,
      tweens: [
        { alpha: 1, scale: 1, duration: 200, ease: 'Back.easeOut' },
        { alpha: 0, duration: 320, delay: holdMs, ease: 'Quad.easeIn' },
      ],
      onComplete: () => banner.destroy(),
    });
  }

  showGameOver(text: GameOverText): void {
    this.hideGameOver();
    this.banner?.destroy();
    const { width, height } = this.scene.scale.gameSize;
    const panelW = 560;
    const panelH = 250;
    const bg = this.scene.add.graphics();
    bg.fillStyle(0x1d130b, 0.9).fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 18);
    bg.lineStyle(4, text.color, 1).strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 18);
    const title = this.scene.add
      .text(0, -78, text.title, { ...TEXT_STYLE, fontSize: '46px', fontStyle: 'bold', color: cssColor(text.color), strokeThickness: 6 })
      .setOrigin(0.5);
    const score = this.scene.add
      .text(0, -16, text.scoreLine, { ...TEXT_STYLE, fontSize: '30px', fontStyle: 'bold' })
      .setOrigin(0.5);
    const reason = this.scene.add
      .text(0, 34, text.reason, { ...TEXT_STYLE, fontSize: '18px', color: '#f3d9a4' })
      .setOrigin(0.5);
    const prompt = this.scene.add
      .text(0, 82, text.prompt, { ...TEXT_STYLE, fontSize: '18px' })
      .setOrigin(0.5);
    this.scene.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });

    const panel = this.scene.add.container(width / 2, height / 2, [bg, title, score, reason, prompt]).setDepth(40);
    panel.setAlpha(0).setScale(0.9);
    this.scene.tweens.add({ targets: panel, alpha: 1, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.gameOver = panel;
  }

  hideGameOver(): void {
    if (!this.gameOver) return;
    this.scene.tweens.killTweensOf(this.gameOver.list);
    this.gameOver.destroy();
    this.gameOver = undefined;
  }

  // ---------------------------------------------------------------------------

  private createCard(player: PlayerProfile, x: number, y: number, leftSide: boolean): PlayerCard {
    const frame = this.scene.add.graphics().setDepth(DEPTH);
    const nameX = leftSide ? x + 48 : x + CARD_W - 48;
    const name = this.scene.add
      .text(nameX, y + 12, player.name, { ...TEXT_STYLE, fontSize: '22px', fontStyle: 'bold' })
      .setOrigin(leftSide ? 0 : 1, 0)
      .setDepth(DEPTH);
    const tag = this.scene.add
      .text(nameX, y + 42, '', { ...TEXT_STYLE, fontSize: '13px', fontStyle: 'bold', strokeThickness: 3 })
      .setOrigin(leftSide ? 0 : 1, 0)
      .setDepth(DEPTH);
    const scoreX = leftSide ? x + CARD_W - 22 : x + 22;
    const score = this.scene.add
      .text(scoreX, y + CARD_H / 2, '0', { ...TEXT_STYLE, fontSize: '40px', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(DEPTH);
    const card: PlayerCard = { player, x, y, frame, name, tag, score };
    this.drawCard(card);
    return card;
  }

  private drawCard(card: PlayerCard): void {
    const active = card.player.id === this.activeId;
    const { frame, x, y, player } = card;
    const leftSide = card.name.originX === 0;
    frame.clear();
    frame.fillStyle(0x1d130b, active ? 0.82 : 0.55).fillRoundedRect(x, y, CARD_W, CARD_H, 12);
    frame.lineStyle(active ? 4 : 2, active ? player.color : 0x000000, active ? 1 : 0.3);
    frame.strokeRoundedRect(x, y, CARD_W, CARD_H, 12);
    // Striker-coloured marble badge.
    const badgeX = leftSide ? x + 26 : x + CARD_W - 26;
    frame.fillStyle(player.color, 1).fillCircle(badgeX, y + CARD_H / 2, 13);
    frame.fillStyle(0xffffff, 0.55).fillCircle(badgeX - 4, y + CARD_H / 2 - 5, 4);

    card.tag.setText(active ? 'TO SHOOT' : '').setColor(cssColor(player.color));
    for (const t of [card.name, card.score]) t.setAlpha(active || this.activeId === null ? 1 : 0.6);
  }
}
