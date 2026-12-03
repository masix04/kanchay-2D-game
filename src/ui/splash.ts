/**
 * The splash screen: the game's name, a ring of marbles round a gaddha, and a
 * loading line that a marble rolls along. index.html paints it before any
 * script loads; this class drives it while the game engine downloads, then
 * waits for a tap, click or key. That first gesture also starts the sound,
 * which browsers only allow after the player has touched the page.
 *
 * Plain DOM, no game engine, so Kanchay 3D can reuse it.
 */

/** How far loading has got. */
export type SplashStage = 'code' | 'engine' | 'ready';

/** Where the bar jumps to when a stage is reached, and how far it may creep while waiting for the next. */
const STAGES: Record<SplashStage, { readonly at: number; readonly creepTo: number; readonly text: string }> = {
  code: { at: 0.12, creepTo: 0.7, text: 'Rolling out the marbles…' },
  engine: { at: 0.75, creepTo: 0.95, text: 'Sweeping the courtyard…' },
  ready: { at: 1, creepTo: 1, text: 'Ready!' },
};

/** The splash stays at least this long after the page opens, so the title can be read. */
const MIN_SHOWN_MS = 1400;
/** Fraction of the remaining gap the bar closes per second while creeping. */
const CREEP_RATE = 0.5;

/** Moves `shown` towards `target`, closing a fixed share of the gap per second. Pure, for tests. */
export function easeProgress(shown: number, target: number, dtSeconds: number, rate: number): number {
  if (shown >= target) return shown;
  return target - (target - shown) * Math.exp(-rate * dtSeconds);
}

export interface SplashOptions {
  /** The player tapped to start: unlock sound, move focus to the next screen. */
  readonly onStart: () => void;
}

export class Splash {
  private readonly track: HTMLElement | null;
  private readonly status: HTMLElement | null;
  private readonly button: HTMLButtonElement | null;
  private floor = 0;
  private creepTo = 0.05;
  private shown = 0;
  private lastFrame = 0;
  private frame = 0;
  private ready = false;
  private failed = false;
  private gone = false;

  /** Finds the splash in the page; null when there is none (the page may leave it out). */
  static mount(options: SplashOptions): Splash | null {
    const root = document.getElementById('splash');
    return root ? new Splash(root, options) : null;
  }

  private constructor(
    private readonly root: HTMLElement,
    private readonly options: SplashOptions,
  ) {
    this.track = root.querySelector('.sp-track');
    this.status = root.querySelector('.sp-status');
    this.button = root.querySelector('.sp-start');
    root.addEventListener('click', this.onClick);
    // While the splash is up, keys go to it, not to the screens hidden behind it.
    window.addEventListener('keydown', this.onKey, { capture: true });
    this.frame = requestAnimationFrame(this.tick);
  }

  stage(stage: SplashStage): void {
    if (this.gone || this.failed) return;
    const { at, creepTo, text } = STAGES[stage];
    this.floor = Math.max(this.floor, at);
    this.creepTo = Math.max(this.creepTo, creepTo);
    this.shown = Math.max(this.shown, this.floor);
    if (this.status) this.status.textContent = text;
    this.draw();
    if (stage === 'ready') {
      // Wait out the minimum time (performance.now() counts from when the page opened).
      window.setTimeout(() => this.offerStart(), Math.max(0, MIN_SHOWN_MS - performance.now()));
    }
  }

  /** The game could not be downloaded: offer a reload instead of a start. */
  fail(): void {
    if (this.gone) return;
    this.failed = true;
    if (this.status) this.status.textContent = 'The game could not load. Check your connection and try again.';
    if (this.button) {
      this.button.textContent = 'Reload';
      this.button.hidden = false;
      this.button.focus({ preventScroll: true });
    }
  }

  private offerStart(): void {
    if (this.gone || this.failed) return;
    this.ready = true;
    this.root.classList.add('is-ready');
    if (this.button) {
      this.button.hidden = false;
      this.button.focus({ preventScroll: true });
    }
  }

  private readonly onClick = (): void => {
    if (this.failed) window.location.reload();
    else if (this.ready) this.leave();
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (this.gone) return;
    e.stopPropagation();
    if (e.key === 'Tab') {
      e.preventDefault(); // keep focus on the splash; nothing behind it is usable yet
      return;
    }
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key) || e.repeat) return;
    e.preventDefault();
    if (this.failed) window.location.reload();
    else if (this.ready) this.leave();
  };

  private leave(): void {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.frame);
    window.removeEventListener('keydown', this.onKey, { capture: true });
    this.root.classList.add('is-leaving');
    const remove = () => this.root.remove();
    this.root.addEventListener('animationend', (e) => e.target === this.root && remove());
    window.setTimeout(remove, 800); // in case the animation never runs (reduced motion, hidden tab)
    this.options.onStart();
  }

  private readonly tick = (now: number): void => {
    if (this.gone) return;
    const dt = this.lastFrame ? Math.min(0.1, (now - this.lastFrame) / 1000) : 0;
    this.lastFrame = now;
    this.shown = Math.max(this.floor, easeProgress(this.shown, this.creepTo, dt, CREEP_RATE));
    this.draw();
    if (this.shown < 1) this.frame = requestAnimationFrame(this.tick);
  };

  private draw(): void {
    if (!this.track) return;
    this.track.style.setProperty('--p', this.shown.toFixed(3));
    this.track.setAttribute('aria-valuenow', String(Math.round(this.shown * 100)));
  }
}
