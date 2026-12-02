import Phaser from 'phaser';
import {
  AIM,
  PHYSICS,
  PLAYERS,
  SHOT,
  STRIKER_MARBLE,
  TABLE,
  TARGET_MARBLE,
  VIEW,
} from '../../config/gameConfig';
import { BRAND } from '../../config/brand';
import { LAYOUT_ORDER, LAYOUTS, type LayoutId } from '../../config/layouts';
import { launchVelocity } from '../../core/shot';
import type { ShotCommand } from '../../core/types';
import { add, type Vec2 } from '../../core/vec2';
import { AimModel } from '../../input/AimModel';
import { PointerInput } from '../../input/PointerInput';
import { MatterPhysicsWorld } from '../../simulation/MatterPhysicsWorld';
import type { PhysicsWorld } from '../../simulation/PhysicsWorld';
import { TEX } from '../textures';
import { Viewport } from '../Viewport';
import { AimGuideView } from '../views/AimGuideView';
import { MarbleView } from '../views/MarbleView';
import { drawTable } from '../views/TableView';

const STRIKER_ID = 'striker';
const TEXT_STYLE: Phaser.Types.GameObjects.Text.TextStyle = {
  fontFamily: 'system-ui, "Segoe UI", Roboto, sans-serif',
  fontSize: '20px',
  color: '#fff8ec',
  stroke: '#2a1a0c',
  strokeThickness: 4,
  resolution: Math.min(window.devicePixelRatio || 1, 2),
};

/**
 * Milestone 1 sandbox: one striker, seven target marbles and real physics.
 * Turns, scoring and match flow arrive in Milestones 2–3 and will live in
 * core/, with this scene only wiring input, physics and views together.
 */
export class GameScene extends Phaser.Scene {
  private viewport!: Viewport;
  private world!: PhysicsWorld;
  private aim!: AimModel;
  private aimView!: AimGuideView;
  private pointerInput!: PointerInput;
  private readonly views = new Map<string, MarbleView>();
  private layoutId: LayoutId = 'classic';
  private shotsFired = 0;
  private statusText!: Phaser.GameObjects.Text;

  constructor() {
    super('Game');
  }

  create(): void {
    this.viewport = new Viewport(VIEW.designWidth, VIEW.designHeight, VIEW.widthCm, VIEW.heightCm);
    this.world = new MatterPhysicsWorld({ bounds: TABLE.courtyard, tuning: PHYSICS });
    this.aim = new AimModel(AIM);

    drawTable(this, this.viewport, TABLE);
    this.aimView = new AimGuideView(this, this.viewport, STRIKER_MARBLE.radius);
    this.pointerInput = new PointerInput(this, this.viewport, {
      down: (p) => this.onPointerDown(p),
      move: (p) => this.aim.update(p),
      up: () => this.onPointerUp(),
    });

    this.createHud();
    this.bindKeys();
    this.resetLayout(this.layoutId);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.pointerInput.destroy();
      this.world.destroy();
    });
  }

  override update(_time: number, deltaMs: number): void {
    this.world.advance(deltaMs);
    const dtSec = deltaMs / 1000;
    for (const snapshot of this.world.getMarbles()) {
      this.views.get(snapshot.id)?.sync(snapshot, dtSec);
    }
    this.aimView.render(this.aim.state);
    this.updateStatus();
  }

  // --- Input ----------------------------------------------------------------

  private onPointerDown(point: Vec2): void {
    // One shot at a time: ignore presses until every marble has stopped.
    if (!this.world.isAtRest()) return;
    const striker = this.world.getMarble(STRIKER_ID);
    if (striker) this.aim.begin(striker.position, point);
  }

  private onPointerUp(): void {
    const result = this.aim.release();
    const striker = this.world.getMarble(STRIKER_ID);
    if (!result || !striker || !this.world.isAtRest()) return;
    const shot: ShotCommand = {
      marbleId: STRIKER_ID,
      origin: striker.position,
      direction: result.direction,
      power: result.power,
    };
    this.world.launchMarble(shot.marbleId, launchVelocity(shot, SHOT));
    this.shotsFired++;
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on('keydown-R', () => this.resetLayout(this.layoutId));
    keyboard.on('keydown-ONE', () => this.resetLayout(LAYOUT_ORDER[0]));
    keyboard.on('keydown-TWO', () => this.resetLayout(LAYOUT_ORDER[1]));
    keyboard.on('keydown-THREE', () => this.resetLayout(LAYOUT_ORDER[2]));
    keyboard.on('keydown-ESC', () => this.aim.cancel());
    keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
  }

  // --- Setup ----------------------------------------------------------------

  private resetLayout(id: LayoutId): void {
    this.layoutId = id;
    this.aim.cancel();
    this.world.clear();
    for (const view of this.views.values()) view.destroy();
    this.views.clear();
    this.shotsFired = 0;

    LAYOUTS[id].positions.forEach((offset, i) => {
      const marbleId = `target-${i}`;
      this.spawnMarble(marbleId, add(TABLE.gaddhaCenter, offset), TARGET_MARBLE, TEX.target(i));
    });
    const strikerStart = add(TABLE.gaddhaCenter, { x: 0, z: TABLE.shootingRingRadius });
    this.spawnMarble(STRIKER_ID, strikerStart, STRIKER_MARBLE, TEX.striker(PLAYERS[0].id));
  }

  private spawnMarble(
    id: string,
    position: Vec2,
    spec: { radius: number; mass: number },
    texture: string,
  ): void {
    this.world.addMarble({ id, position, radius: spec.radius, mass: spec.mass });
    const view = new MarbleView(this, this.viewport, texture, spec.radius);
    view.sync({ id, position, velocity: { x: 0, z: 0 }, speed: 0 }, 0);
    this.views.set(id, view);
  }

  // --- HUD (temporary; replaced by the HTML overlay UI in Milestone 5) -------

  private createHud(): void {
    this.add
      .text(24, 18, BRAND.title.toUpperCase(), { ...TEXT_STYLE, fontSize: '28px', fontStyle: 'bold' })
      .setDepth(10);
    this.add
      .text(24, 54, `${BRAND.subtitle}  ·  Milestone 1 sandbox`, {
        ...TEXT_STYLE,
        fontSize: '16px',
        color: '#f3d9a4',
      })
      .setDepth(10);
    this.statusText = this.add
      .text(VIEW.designWidth - 24, 18, '', { ...TEXT_STYLE, align: 'right' })
      .setOrigin(1, 0)
      .setDepth(10);
    this.add
      .text(
        VIEW.designWidth / 2,
        VIEW.designHeight - 16,
        'Drag back from the striker and release to flick  ·  R reset  ·  1 / 2 / 3 layouts  ·  F fullscreen',
        { ...TEXT_STYLE, fontSize: '16px' },
      )
      .setOrigin(0.5, 1)
      .setDepth(10);
  }

  private updateStatus(): void {
    const aim = this.aim.state;
    let state = this.world.isAtRest() ? 'Ready' : 'Rolling…';
    if (aim.active) state = `Power ${Math.round(aim.power * 100)}%`;
    this.statusText.setText(`${LAYOUTS[this.layoutId].name} layout\nShots: ${this.shotsFired}\n${state}`);
  }
}
