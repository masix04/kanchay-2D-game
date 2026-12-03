import { BRAND } from '../config/brand';
import { COMPUTER_NAME, OPPONENT_NAMES, OPPONENT_ORDER, type OpponentId } from '../config/computer';
import { PLAYERS } from '../config/gameConfig';
import { GROUND_ORDER, GROUNDS, type GroundId } from '../config/grounds';
import { LAYOUT_ORDER, LAYOUTS, type LayoutId } from '../config/layouts';
import { STRIKER_ORDER, STRIKERS, type StrikerTypeId } from '../config/strikers';
import { DEFAULT_RULES } from '../core/MatchRules';
import type { PlayerId, PlayerProfile } from '../core/types';
import { CAMERA_MODES, type CameraMode, type Insets } from '../presentation/framing';
import type { GameControls, GameOverText, GameUiPort, HintItem, StatusText } from '../presentation/GameUiPort';
import type { SoundSettings } from '../audio/SoundEngine';
import type { SoundCue } from '../audio/SoundPort';
import { designPicker } from './designPicker';
import { el, hex } from './dom';
import { cameraIcon, gaddhaIcon, helpIcon, HINT_ICONS, menuIcon, pullIcon, slideIcon, spotIcon } from './icons';
import { layoutPreview } from './layoutPreview';
import { browserStorage, loadSettings, MAX_NAME_LENGTH, normalizeNames, saveSettings, type Settings } from './settings';

type ScreenId = 'start' | 'pause' | 'howto' | 'controls' | 'gameover';

const CAMERA_LABELS: Record<CameraMode, string> = { auto: 'Auto', whole: 'Whole yard', close: 'Close-up' };

interface PlayerCard {
  readonly root: HTMLElement;
  readonly name: HTMLElement;
  readonly score: HTMLElement;
}

/**
 * The HTML user interface over the game canvas: HUD, banners, menus and
 * screen-reader announcements. Crisp at any pixel density, laid out with CSS
 * for landscape, portrait and short landscape phones, and fully usable by
 * touch, mouse and keyboard.
 */
export class GameUi implements GameUiPort {
  private controls: GameControls | null = null;
  private settings: Settings = loadSettings(browserStorage());

  private readonly hud: HTMLElement;
  private readonly freeArea: HTMLElement;
  private readonly cards = new Map<PlayerId, PlayerCard>();
  private readonly cardSlots: HTMLElement[];
  private readonly statusMain: HTMLElement;
  private readonly statusDetail: HTMLElement;
  private readonly hint: HTMLElement;
  /** Shows "Loading…" until the game is ready, so the start screen can appear at once. */
  private readonly playButton = el(
    'button',
    { type: 'submit', class: 'btn primary', 'data-autofocus': true, disabled: true, 'aria-busy': 'true' },
    'Loading…',
  );
  private readonly menuButton: HTMLButtonElement;
  private readonly cameraButton: HTMLButtonElement;
  private readonly banner: HTMLElement;
  private readonly live: HTMLElement;
  private bannerTimer = 0;
  private soundButton: HTMLButtonElement | null = null;
  private vibrationButton: HTMLButtonElement | null = null;
  private volumeSlider: HTMLInputElement | null = null;

  private readonly screens: Record<ScreenId, HTMLElement>;
  private current: ScreenId | null = null;
  /** Where "Back" on the how-to-play screen returns to. */
  private howtoReturn: ScreenId = 'start';
  /** Where Escape on the match setup screen returns to (none on first launch). */
  private startReturn: ScreenId | null = null;
  /** Where the controls guide returns to (null: straight back to the game). */
  private controlsReturn: ScreenId | null = null;
  /** Called once, when the game engine is ready (the splash screen waits for it). */
  private readyListeners: (() => void)[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly sound: SoundControls = NO_SOUND,
  ) {
    this.freeArea = el('div', { class: 'hud-free', 'aria-hidden': 'true' });
    this.cardSlots = [el('section', { class: 'card slot-1' }), el('section', { class: 'card slot-2' })];
    this.statusMain = el('span', { class: 'status-main' });
    this.statusDetail = el('span', { class: 'status-detail' });
    // Every HUD button shows its keyboard shortcut on devices with a keyboard.
    this.menuButton = iconButton('menu-btn', 'Open menu', menuIcon(), 'Esc', () => this.openMenu());
    this.cameraButton = iconButton('camera-btn', '', cameraIcon(), 'C', () => this.cycleCameraView());
    const helpButton = iconButton('help-btn', 'Controls guide', helpIcon(), 'H', () => this.openHelp());
    helpButton.title = 'Controls (H)';
    this.updateCameraButton();
    this.hint = el('div', { class: 'hint is-empty' });
    this.hud = el(
      'div',
      { class: 'hud is-hidden' },
      this.freeArea,
      ...this.cardSlots,
      el(
        'div',
        { class: 'center' },
        this.menuButton,
        el('div', { class: 'status' }, this.statusMain, this.statusDetail),
        el('div', { class: 'tools' }, this.cameraButton, helpButton),
      ),
      this.hint,
    );
    this.banner = el('div', { class: 'banner', 'aria-hidden': 'true' });
    this.live = el('div', { class: 'sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });

    this.screens = {
      start: this.buildStartScreen(),
      pause: this.buildPauseScreen(),
      howto: this.buildHowToScreen(),
      controls: this.buildControlsScreen(),
      gameover: el('div'),
    };
    this.root.append(this.hud, this.banner, this.live, ...Object.values(this.screens));
    // The start screen is plain HTML: show it straight away while the game loads behind it.
    this.show('start');
    document.addEventListener('keydown', (e) => this.onKeyDown(e));
    // Browsers only start audio from a gesture: unlock it on the first tap, click or key.
    const unlock = () => this.sound.unlock();
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) {
      document.addEventListener(type, unlock, { capture: true, passive: true });
    }
    // A soft tick for every menu button.
    this.root.addEventListener('click', (e) => {
      if ((e.target as Element | null)?.closest('button')) this.sound.play('ui');
    });
    this.sound.apply(this.settings);
  }

  // --- GameUiPort: called by the scene ---------------------------------------

  sceneReady(controls: GameControls): void {
    this.controls = controls;
    controls.setCameraMode(this.settings.cameraMode);
    controls.setCoach(!this.settings.coachSeen);
    controls.startMatch(this.settings);
    if (this.current) controls.setPaused(true); // a screen is already open over the game
    this.playButton.disabled = false;
    this.playButton.removeAttribute('aria-busy');
    this.playButton.textContent = 'Play';
    if (this.current === 'start') this.playButton.focus({ preventScroll: true });
    const listeners = this.readyListeners;
    this.readyListeners = [];
    for (const listener of listeners) listener();
  }

  /** Runs `listener` once the game engine is ready to play. */
  onReady(listener: () => void): void {
    if (this.controls) listener();
    else this.readyListeners.push(listener);
  }

  /** Puts keyboard focus back on the open screen (after the splash screen has gone). */
  focusScreen(): void {
    if (this.current) this.screens[this.current].querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
  }

  /** The game engine could not be downloaded (e.g. the connection dropped): offer a reload. */
  showLoadError(): void {
    this.playButton.disabled = false;
    this.playButton.removeAttribute('aria-busy');
    this.playButton.type = 'button';
    this.playButton.textContent = 'Reload';
    this.playButton.addEventListener('click', () => window.location.reload(), { once: true });
    this.announce('The game could not load. Check your connection and reload.');
  }

  setPlayers(players: readonly PlayerProfile[]): void {
    this.cards.clear();
    players.forEach((player, i) => {
      const slot = this.cardSlots[i];
      const name = el('span', { class: 'name' }, player.name);
      const score = el('span', { class: 'score', 'aria-label': `${player.name}'s score` }, '0');
      slot.replaceChildren(
        el('span', { class: 'dot', 'aria-hidden': 'true' }),
        el('div', { class: 'who' }, name, el('span', { class: 'tag' }, 'To shoot')),
        score,
      );
      slot.style.setProperty('--pc', hex(player.color));
      this.cards.set(player.id, { root: slot, name, score });
    });
  }

  setScores(scores: Readonly<Record<PlayerId, number>>, animate: boolean): void {
    for (const [id, card] of this.cards) {
      const next = String(scores[id] ?? 0);
      if (card.score.textContent === next) continue;
      card.score.textContent = next;
      if (animate) restartAnimation(card.score, 'bump');
    }
  }

  setActive(playerId: PlayerId | null): void {
    for (const [id, card] of this.cards) {
      card.root.classList.toggle('is-active', id === playerId);
      card.root.classList.toggle('is-waiting', playerId !== null && id !== playerId);
    }
  }

  setStatus(status: StatusText): void {
    this.statusMain.textContent = status.main;
    this.statusDetail.textContent = status.detail;
  }

  setHint(items: readonly HintItem[]): void {
    this.hint.replaceChildren(
      ...items.map((item) =>
        el(
          'span',
          { class: 'hint-item' },
          HINT_ICONS[item.icon](),
          el('span', {}, item.text),
          ...(item.keys ?? []).map((key) => el('kbd', { class: 'key' }, key)),
        ),
      ),
    );
    this.hint.classList.toggle('is-empty', items.length === 0);
  }

  coachDone(): void {
    if (this.settings.coachSeen) return;
    this.settings = { ...this.settings, coachSeen: true };
    saveSettings(browserStorage(), this.settings);
  }

  openHelp(): void {
    if (!this.controls || this.current === 'controls') return;
    this.controlsReturn = this.current;
    this.show('controls');
  }

  showBanner(text: string, color: number, holdMs = 700): void {
    window.clearTimeout(this.bannerTimer);
    this.banner.textContent = text;
    this.banner.style.setProperty('--bc', hex(color));
    restartAnimation(this.banner, 'show');
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('show'), 250 + holdMs);
    this.announce(text);
  }

  announce(text: string): void {
    // Clearing first makes screen readers repeat identical messages.
    this.live.textContent = '';
    window.setTimeout(() => (this.live.textContent = text), 30);
  }

  showGameOver(text: GameOverText): void {
    const screen = this.buildGameOverScreen(text);
    this.screens.gameover.replaceWith(screen);
    this.screens.gameover = screen;
    this.show('gameover');
    this.announce(`${text.title} ${text.scoreLine}. ${text.reason}.`);
  }

  hideGameOver(): void {
    if (this.current === 'gameover') this.hide();
  }

  openMenu(): void {
    if (this.current === null && this.controls) this.show('pause');
  }

  toggleSound(): void {
    this.updateSound({ soundOn: !this.settings.soundOn });
    this.showBanner(this.settings.soundOn ? 'Sound on' : 'Sound off', 0xf3d9a4, 450);
  }

  private updateSound(change: Partial<Pick<Settings, 'soundOn' | 'volume' | 'vibration'>>): void {
    this.settings = { ...this.settings, ...change };
    saveSettings(browserStorage(), this.settings);
    this.sound.apply(this.settings);
    this.refreshSoundControls();
  }

  cycleCameraView(): void {
    const next = CAMERA_MODES[(CAMERA_MODES.indexOf(this.settings.cameraMode) + 1) % CAMERA_MODES.length];
    this.settings = { ...this.settings, cameraMode: next };
    saveSettings(browserStorage(), this.settings);
    this.controls?.setCameraMode(next);
    this.updateCameraButton();
    this.showBanner(`View: ${CAMERA_LABELS[next]}`, 0xf3d9a4, 450);
  }

  private refreshSoundControls(): void {
    setToggle(this.soundButton, 'Sound', this.settings.soundOn);
    setToggle(this.vibrationButton, 'Vibration', this.settings.vibration);
    if (this.volumeSlider) {
      this.volumeSlider.value = String(Math.round(this.settings.volume * 100));
      this.volumeSlider.disabled = !this.settings.soundOn;
    }
  }

  private updateCameraButton(): void {
    const label = CAMERA_LABELS[this.settings.cameraMode];
    this.cameraButton.setAttribute('aria-label', `Camera view: ${label}. Switch view`);
    this.cameraButton.title = `View: ${label} (C)`;
    this.cameraButton.dataset.mode = this.settings.cameraMode;
  }

  reservedInsets(): Insets {
    const r = this.freeArea.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return { top: 0, right: 0, bottom: 0, left: 0 };
    return {
      top: r.top,
      left: r.left,
      right: window.innerWidth - r.right,
      bottom: window.innerHeight - r.bottom,
    };
  }

  // --- Screens ---------------------------------------------------------------

  private show(id: ScreenId): void {
    if (this.current) this.screens[this.current].classList.remove('is-open');
    this.current = id;
    const screen = this.screens[id];
    screen.classList.add('is-open');
    this.root.classList.add('screen-open');
    this.hud.classList.toggle('is-hidden', id === 'start');
    this.controls?.setPaused(id !== 'gameover');
    this.sound.setPaused(id !== 'gameover');
    if (id === 'pause') this.refreshSoundControls();
    // Move focus into the screen for keyboard and screen-reader users.
    window.requestAnimationFrame(() => screen.querySelector<HTMLElement>('[data-autofocus]')?.focus());
  }

  private hide(): void {
    if (!this.current) return;
    this.screens[this.current].classList.remove('is-open');
    this.current = null;
    this.root.classList.remove('screen-open');
    this.hud.classList.remove('is-hidden');
    this.controls?.setPaused(false);
    this.sound.setPaused(false);
    this.controls?.refreshFraming();
  }

  private resume(): void {
    this.hide();
    this.menuButton.focus({ preventScroll: true });
  }

  /** Leaves the controls guide: back to the screen it was opened from, or to the game. */
  private closeHelp(): void {
    if (this.controlsReturn) this.show(this.controlsReturn);
    else this.resume();
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.key !== 'Escape') return;
    if (this.current === 'pause') this.resume();
    else if (this.current === 'controls') this.closeHelp();
    else if (this.current === 'howto') this.show(this.howtoReturn);
    else if (this.current === 'start' && this.startReturn) this.show(this.startReturn);
  }

  private buildStartScreen(): HTMLElement {
    const nameInputs = PLAYERS.map((_, i) =>
      el('input', {
        type: 'text',
        id: `player-${i + 1}`,
        value: this.settings.names[i],
        maxlength: MAX_NAME_LENGTH,
        autocomplete: 'off',
        autocapitalize: 'words',
        spellcheck: 'false',
        enterkeyhint: 'go',
      }),
    );
    const strikerSelects = PLAYERS.map((_, i) =>
      el(
        'select',
        { class: 'striker-select', 'aria-label': `Player ${i + 1}'s striker` },
        ...STRIKER_ORDER.map((id) =>
          el(
            'option',
            { value: id, selected: id === this.settings.strikers[i], title: STRIKERS[id].description },
            `${STRIKERS[id].name} striker`,
          ),
        ),
      ),
    );
    const playerLabels = PLAYERS.map((_, i) =>
      el('label', { for: `player-${i + 1}` }, i === 0 ? 'Player 1 · breaks first' : 'Player 2'),
    );
    const designPickers = PLAYERS.map((player, i) => designPicker(i, hex(player.color), this.settings.designs[i]));
    const playerRows = PLAYERS.map((player, i) =>
      el(
        'div',
        { class: 'player-row', style: `--pc:${hex(player.color)}` },
        designPickers[i].button,
        playerLabels[i],
        nameInputs[i],
        strikerSelects[i],
        designPickers[i].panel,
      ),
    );
    const fineprint = el('p', { class: 'fineprint' });

    /** A row of round buttons where exactly one is chosen. */
    const choices = <T extends string>(name: string, ids: readonly T[], chosen: T, label: (id: T) => string) =>
      el(
        'div',
        { class: 'choices' },
        ...ids.map((id) =>
          el(
            'label',
            { class: 'choice', for: `${name}-${id}` },
            el('input', { type: 'radio', name, value: id, id: `${name}-${id}`, checked: id === chosen }),
            el('span', {}, label(id)),
          ),
        ),
      );
    const opponents = choices('opponent', OPPONENT_ORDER, this.settings.opponent, (id) => OPPONENT_NAMES[id]);
    const grounds = choices('ground', GROUND_ORDER, this.settings.groundId, (id) => GROUNDS[id].name);

    // Against the computer, player 2 is not typed in; the friend's name is kept for next time.
    let friendName = this.settings.names[1];
    const showOpponent = (opponent: OpponentId) => {
      const computer = opponent !== 'friend';
      const input = nameInputs[1];
      if (computer && !input.disabled) friendName = input.value;
      input.disabled = computer;
      input.value = computer ? COMPUTER_NAME : friendName;
      playerLabels[1].textContent = computer ? `Player 2 · ${OPPONENT_NAMES[opponent].toLowerCase()}` : 'Player 2';
      fineprint.textContent = computer
        ? 'You against the computer.'
        : 'Two players, one device. Pass it over after each turn.';
    };
    showOpponent(this.settings.opponent);
    opponents.addEventListener('change', (e) => showOpponent((e.target as HTMLInputElement).value as OpponentId));

    const layoutOptions = LAYOUT_ORDER.map((id) => {
      const layout = LAYOUTS[id];
      const input = el('input', {
        type: 'radio',
        name: 'layout',
        value: id,
        id: `layout-${id}`,
        checked: id === this.settings.layoutId,
      });
      return el(
        'label',
        { class: 'layout-option', for: `layout-${id}`, title: layout.description },
        input,
        layoutPreview(layout),
        el('span', { class: 'layout-name' }, layout.name),
      );
    });

    const howto = el('button', { type: 'button', class: 'btn secondary' }, 'How to play');
    howto.addEventListener('click', () => {
      this.howtoReturn = 'start';
      this.show('howto');
    });

    const form = el(
      'form',
      { class: 'panel start-panel', 'aria-labelledby': 'start-title' },
      el(
        'header',
        { class: 'brand' },
        el('h1', { id: 'start-title' }, BRAND.title),
        el('p', { class: 'subtitle' }, BRAND.subtitle),
      ),
      el('fieldset', {}, el('legend', {}, 'Play against'), opponents),
      el('fieldset', {}, el('legend', {}, 'Players'), ...playerRows),
      el('fieldset', {}, el('legend', {}, 'Marble layout'), el('div', { class: 'layout-options' }, ...layoutOptions)),
      el('fieldset', {}, el('legend', {}, 'On the ground'), grounds),
      el(
        'div',
        { class: 'actions' },
        this.playButton,
        howto,
      ),
      fineprint,
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.controls) return; // still loading
      const computer = nameInputs[1].disabled;
      const names = normalizeNames([nameInputs[0].value, computer ? friendName : nameInputs[1].value]);
      nameInputs[0].value = names[0];
      if (!computer) nameInputs[1].value = names[1];
      friendName = names[1];
      const checked = (name: string) => form.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value;
      this.settings = {
        ...this.settings,
        names,
        layoutId: (checked('layout') ?? this.settings.layoutId) as LayoutId,
        groundId: (checked('ground') ?? this.settings.groundId) as GroundId,
        opponent: (checked('opponent') ?? this.settings.opponent) as OpponentId,
        strikers: [strikerSelects[0].value as StrikerTypeId, strikerSelects[1].value as StrikerTypeId],
        designs: [designPickers[0].value(), designPickers[1].value()],
      };
      saveSettings(browserStorage(), this.settings);
      this.startReturn = null;
      this.controls?.startMatch(this.settings);
      this.hide();
    });
    return el('div', { class: 'screen start-screen', role: 'dialog', 'aria-modal': 'true' }, form);
  }

  private buildPauseScreen(): HTMLElement {
    const button = (label: string, action: () => void, extra: Record<string, string | boolean> = {}) => {
      const b = el('button', { type: 'button', class: 'btn', ...extra }, label);
      b.addEventListener('click', action);
      return b;
    };
    const fullscreen = button('Full screen', () => void toggleFullscreen());
    this.soundButton = button('', () => this.updateSound({ soundOn: !this.settings.soundOn }), {
      class: 'btn toggle',
      'aria-pressed': 'true',
    });
    this.vibrationButton = button('', () => this.updateSound({ vibration: !this.settings.vibration }), {
      class: 'btn toggle',
      'aria-pressed': 'true',
    });
    if (!canVibrate()) this.vibrationButton.hidden = true;
    this.volumeSlider = el('input', {
      type: 'range',
      min: 0,
      max: 100,
      step: 5,
      value: Math.round(this.settings.volume * 100),
      'aria-label': 'Volume',
    });
    this.volumeSlider.addEventListener('input', () =>
      this.updateSound({ volume: Number(this.volumeSlider?.value ?? 80) / 100 }),
    );
    const volumeRow = el('label', { class: 'volume-row' }, el('span', {}, 'Volume'), this.volumeSlider);
    this.refreshSoundControls();
    if (!document.fullscreenEnabled) fullscreen.hidden = true;
    document.addEventListener('fullscreenchange', () => {
      fullscreen.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    });

    return el(
      'div',
      { class: 'screen', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pause-title' },
      el(
        'div',
        { class: 'panel menu-panel' },
        el('h2', { id: 'pause-title' }, 'Paused'),
        el(
          'div',
          { class: 'menu-buttons' },
          button('Resume', () => this.resume(), { class: 'btn primary', 'data-autofocus': true }),
          button('Restart match', () => {
            this.controls?.restartMatch();
            this.hide();
          }),
          button('Match setup', () => {
            this.startReturn = 'pause';
            this.show('start');
          }),
          button('Controls', () => {
            this.controlsReturn = 'pause';
            this.show('controls');
          }),
          button('How to play', () => {
            this.howtoReturn = 'pause';
            this.show('howto');
          }),
          fullscreen,
          el('div', { class: 'sound-controls' }, this.soundButton, volumeRow, this.vibrationButton),
        ),
      ),
    );
  }

  private buildHowToScreen(): HTMLElement {
    const back = el('button', { type: 'button', class: 'btn primary', 'data-autofocus': true }, 'Got it');
    back.addEventListener('click', () => this.show(this.howtoReturn));
    const r = DEFAULT_RULES;
    const item = (title: string, text: string) => el('li', {}, el('strong', {}, title), ' ', text);
    return el(
      'div',
      { class: 'screen', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'howto-title' },
      el(
        'div',
        { class: 'panel howto-panel' },
        el('h2', { id: 'howto-title' }, 'How to play'),
        el(
          'ul',
          { class: 'howto' },
          item(
            'Shoot:',
            'press anywhere off the striker, drag back and let go. The striker flies the opposite way; drag further for a harder shot.',
          ),
          item(
            'Where you shoot from:',
            'to move your striker, press on the striker itself and drag it. Your first shot is from the chalk line: drag the striker along it (or use ← →). After that, every turn, you put your striker down close beside any marble: drag it round the marbles, or touch a marble to put it beside that one (or use ← → round it, ↑ ↓ for the next marble).',
          ),
          item(
            'Score:',
            `put a marble in the gaddha (the pit) for +${r.gaddhaPoints}. A marble knocked far away does not score; it stays where it stops.`,
          ),
          item(
            'Bonus shot:',
            'if you score, you shoot again, but from further off: put your striker down a hand-span from the marbles (between the two faint rings), not right beside one.',
          ),
          item(
            'Foul:',
            'if your striker falls into the gaddha, that shot scores nothing, the marbles go back, and your turn ends.',
          ),
          item('Win:', `first to ${r.winningScore} points, more than half of the marbles.`),
          item(
            'Otherwise:',
            `after ${r.sharedShots} turns (${r.sharedShots / 2} each) the higher score wins. If level, you get one last shot each from the line: sink a marble, or else the striker closest to the gaddha wins.`,
          ),
          item('Strikers:', STRIKER_ORDER.map((id) => `${STRIKERS[id].name}: ${STRIKERS[id].description.toLowerCase()}.`).join(' ')),
          item('Striker look:', 'press your striker on the start screen to pick how it looks. The look does not change how it plays.'),
          item('Turns:', 'players alternate turns, and take turns to break (shoot first) each match.'),
          item('Camera:', 'the camera button (or C) switches between Auto, Whole yard and Close-up views.'),
        ),
        el('div', { class: 'actions' }, back),
      ),
    );
  }

  /**
   * A picture guide to the controls: one row per action, each with its icon,
   * what to do with a finger or mouse, and its keyboard shortcut (shown only
   * on devices with a keyboard).
   */
  private buildControlsScreen(): HTMLElement {
    const done = el('button', { type: 'button', class: 'btn primary', 'data-autofocus': true }, 'Got it');
    done.addEventListener('click', () => this.closeHelp());
    const rules = el('button', { type: 'button', class: 'btn secondary' }, 'Full rules');
    rules.addEventListener('click', () => {
      this.howtoReturn = 'controls';
      this.show('howto');
    });
    const row = (picture: SVGSVGElement, title: string, text: string, keys: readonly string[] = []) =>
      el(
        'li',
        { class: 'control-row' },
        el('span', { class: 'control-icon' }, picture),
        el(
          'span',
          { class: 'control-text' },
          el('strong', {}, title),
          el('span', {}, text),
          keys.length > 0 ? el('span', { class: 'keys' }, ...keys.map((k) => el('kbd', { class: 'key' }, k))) : null,
        ),
      );
    const r = DEFAULT_RULES;
    return el(
      'div',
      { class: 'screen', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'controls-title' },
      el(
        'div',
        { class: 'panel controls-panel' },
        el('h2', { id: 'controls-title' }, 'Controls'),
        el(
          'ul',
          { class: 'controls-list' },
          row(
            pullIcon(),
            'Shoot',
            'Press anywhere off the striker, drag back and let go. The striker flies the other way; drag further for more power.',
          ),
          row(slideIcon(), 'Move your striker', 'Press on the striker itself and drag it. First shot: along the chalk line.', [
            '←',
            '→',
          ]),
          row(
            spotIcon(),
            'Move beside a marble',
            'After that: drag the striker round the marbles, or touch any marble to put it close beside that one.',
            ['←', '→', '↑', '↓'],
          ),
          row(
            gaddhaIcon(),
            'Score',
            `Put a marble in the gaddha: +${r.gaddhaPoints}, and shoot again from a hand-span away.`,
          ),
          row(cameraIcon(), 'Camera view', 'Switch between Auto, Whole yard and Close-up.', ['C']),
          row(menuIcon(), 'Menu', 'Pause, restart, or set up a new match. On a keyboard, R twice restarts.', ['Esc']),
        ),
        el(
          'p',
          { class: 'fineprint keyboard-only' },
          'Also: ',
          el('kbd', { class: 'key' }, 'R'),
          ' restart · ',
          el('kbd', { class: 'key' }, 'F'),
          ' full screen · ',
          el('kbd', { class: 'key' }, 'H'),
          ' this guide · ',
          el('kbd', { class: 'key' }, 'M'),
          ' sound on/off',
        ),
        el('div', { class: 'actions' }, done, rules),
      ),
    );
  }

  private buildGameOverScreen(text: GameOverText): HTMLElement {
    const again = el('button', { type: 'button', class: 'btn primary', 'data-autofocus': true }, 'Play again');
    again.addEventListener('click', () => {
      this.hide();
      this.controls?.playAgain();
    });
    const menu = el('button', { type: 'button', class: 'btn secondary' }, 'Match setup');
    menu.addEventListener('click', () => {
      this.startReturn = 'gameover';
      this.show('start');
    });
    return el(
      'div',
      { class: 'screen', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gameover-title' },
      el(
        'div',
        { class: 'panel gameover-panel', style: `--wc:${hex(text.color)}` },
        el('h2', { id: 'gameover-title' }, text.title),
        el('p', { class: 'score-line' }, text.scoreLine),
        el('p', { class: 'reason' }, text.reason),
        el('div', { class: 'actions' }, again, menu),
        el('p', { class: 'fineprint' }, `${text.nextBreaker} breaks next match.`),
      ),
    );
  }
}

function restartAnimation(node: HTMLElement, className: string): void {
  node.classList.remove(className);
  void node.offsetWidth; // force a reflow so the animation starts again
  node.classList.add(className);
}

async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    // Not allowed here (e.g. iPhone Safari); the button simply does nothing.
  }
}

/** A round HUD button with an icon and, on keyboard devices, its shortcut key. */
function iconButton(className: string, label: string, picture: SVGSVGElement, key: string, onClick: () => void) {
  const button = el(
    'button',
    { class: `icon-btn ${className}`, type: 'button', 'aria-label': label || undefined, 'aria-keyshortcuts': key },
    picture,
    el('kbd', { class: 'key-badge', 'aria-hidden': 'true' }, key),
  );
  button.addEventListener('click', onClick);
  return button;
}

/** Shows the current sound settings on the pause menu's controls. */
function setToggle(button: HTMLButtonElement | null, label: string, on: boolean): void {
  if (!button) return;
  button.textContent = `${label}: ${on ? 'On' : 'Off'}`;
  button.setAttribute('aria-pressed', String(on));
}

/** True where the browser can vibrate (Android; not iPhone Safari). */
function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** What the UI needs from the sound engine. */
export interface SoundControls {
  unlock(): void;
  apply(settings: SoundSettings): void;
  setPaused(paused: boolean): void;
  play(cue: SoundCue): void;
}

const NO_SOUND: SoundControls = { unlock: () => {}, apply: () => {}, setPaused: () => {}, play: () => {} };
