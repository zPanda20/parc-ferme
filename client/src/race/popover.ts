/** A button that opens and closes a panel. Escape closes it too, and so does a press anywhere else. */
export function popover(root: HTMLElement, button: HTMLElement, panel: HTMLElement): { close(): void } {
  const show = (open: boolean) => {
    panel.hidden = !open;
    button.classList.toggle('on', open);
    button.setAttribute('aria-expanded', String(open));
  };
  show(false);
  button.addEventListener('click', () => show(panel.hidden !== false));
  panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    show(false);
    button.focus();
  });
  // On a phone the panel can cover its own button.
  root.addEventListener('pointerdown', ({ target }) => {
    const inside = target instanceof Node && (panel.contains(target) || button.contains(target));
    if (!panel.hidden && !inside) show(false);
  });
  return { close: () => show(false) };
}
