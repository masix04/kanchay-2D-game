import { STRIKER_DESIGN_ORDER, STRIKER_DESIGNS, type StrikerDesignId } from '../config/strikerDesigns';
import { paintMarblePreview, strikerStyle } from '../presentation/art/marblePainter';
import { el } from './dom';

/** A painted striker, `cssSize` pixels across, sharp on high-density screens. */
function strikerPicture(design: StrikerDesignId, playerColour: string, cssSize: number): HTMLCanvasElement {
  const canvas = el('canvas', { class: 'striker-picture', 'aria-hidden': 'true' });
  paint(canvas, design, playerColour, cssSize);
  return canvas;
}

function paint(canvas: HTMLCanvasElement, design: StrikerDesignId, playerColour: string, cssSize: number): void {
  const size = Math.round(cssSize * Math.min(2, Math.max(1, window.devicePixelRatio || 1)));
  canvas.width = size;
  canvas.height = size;
  canvas.style.width = `${cssSize}px`;
  canvas.style.height = `${cssSize}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, size, size);
  paintMarblePreview(ctx, size, strikerStyle(design, playerColour));
}

export interface DesignPicker {
  /** The round button showing the chosen striker; it opens and closes the panel. */
  readonly button: HTMLButtonElement;
  /** The row of designs to choose from (hidden until the button is pressed). */
  readonly panel: HTMLElement;
  readonly value: () => StrikerDesignId;
}

/**
 * The striker design choice for one player: a button showing their striker,
 * which opens a panel of painted designs. Choosing one closes the panel.
 */
export function designPicker(playerIndex: number, playerColour: string, chosen: StrikerDesignId): DesignPicker {
  let current = chosen;
  const who = `Player ${playerIndex + 1}`;
  const panelId = `designs-${playerIndex + 1}`;
  const picture = strikerPicture(current, playerColour, 30);
  const button = el('button', {
    type: 'button',
    class: 'design-button',
    'aria-expanded': 'false',
    'aria-controls': panelId,
    title: 'Change how your striker looks',
  });
  button.append(picture);
  const label = () => button.setAttribute('aria-label', `${who}'s striker look: ${STRIKER_DESIGNS[current].name}. Change`);
  label();

  const options = STRIKER_DESIGN_ORDER.map((id) =>
    el(
      'label',
      { class: 'design-option', for: `${panelId}-${id}` },
      el('input', { type: 'radio', name: panelId, value: id, id: `${panelId}-${id}`, checked: id === current }),
      strikerPicture(id, playerColour, 36),
      el('span', {}, STRIKER_DESIGNS[id].name),
    ),
  );
  const panel = el(
    'div',
    { class: 'design-options', id: panelId, role: 'radiogroup', 'aria-label': `${who}'s striker look`, hidden: true },
    ...options,
  );

  const setOpen = (open: boolean) => {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) panel.querySelector<HTMLInputElement>('input:checked')?.focus();
  };
  button.addEventListener('click', () => setOpen(panel.hidden));
  panel.addEventListener('change', (e) => {
    current = (e.target as HTMLInputElement).value as StrikerDesignId;
    paint(picture, current, playerColour, 30);
    label();
  });
  // A tap or click on a design chooses it and closes the panel; arrow keys only move the choice.
  let byPointer = false;
  panel.addEventListener('pointerdown', () => (byPointer = true));
  panel.addEventListener('click', (e) => {
    if (!(e.target instanceof HTMLInputElement) || !byPointer) return;
    byPointer = false;
    setOpen(false);
    button.focus();
  });
  panel.addEventListener('keydown', (e) => {
    byPointer = false;
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    setOpen(false);
    button.focus();
  });

  return { button, panel, value: () => current };
}
