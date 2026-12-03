import Phaser from 'phaser';
import type { Vec2 } from '../core/vec2';
import type { Viewport } from '../presentation/Viewport';

export interface PointerHandlers {
  down(point: Vec2): void;
  move(point: Vec2): void;
  up(point: Vec2): void;
  /** The mouse moved with no button held (never called for touch). */
  hover?(point: Vec2): void;
}

/**
 * Turns Phaser mouse/touch pointer events into ground-plane positions.
 * Phaser already unifies mouse and touch, so one adapter covers both. Only the
 * first finger down is tracked, so a stray second touch cannot disturb a shot.
 */
export class PointerInput {
  private activePointerId: number | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly viewport: Viewport,
    private readonly handlers: PointerHandlers,
  ) {
    const input = scene.input;
    input.on(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    input.on(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    input.on(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
  }

  destroy(): void {
    const input = this.scene.input;
    input.off(Phaser.Input.Events.POINTER_DOWN, this.onDown, this);
    input.off(Phaser.Input.Events.POINTER_MOVE, this.onMove, this);
    input.off(Phaser.Input.Events.POINTER_UP, this.onUp, this);
    input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onUp, this);
  }

  /** Screen → design pixels through the camera (which zooms per screen size), then → centimetres. */
  private toWorld(pointer: Phaser.Input.Pointer): Vec2 {
    const p = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return this.viewport.toWorld(p.x, p.y);
  }

  private onDown(pointer: Phaser.Input.Pointer): void {
    if (this.activePointerId !== null) return;
    this.activePointerId = pointer.id;
    this.handlers.down(this.toWorld(pointer));
  }

  private onMove(pointer: Phaser.Input.Pointer): void {
    if (this.activePointerId === null && !pointer.wasTouch && !pointer.isDown) {
      this.handlers.hover?.(this.toWorld(pointer));
      return;
    }
    if (pointer.id !== this.activePointerId) return;
    this.handlers.move(this.toWorld(pointer));
  }

  private onUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.activePointerId) return;
    this.activePointerId = null;
    this.handlers.up(this.toWorld(pointer));
  }
}
