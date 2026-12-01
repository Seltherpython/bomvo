/** Hidden 3D labels must not intercept clicks or keyboard focus. */
export function setLabelInteractivity(button: HTMLButtonElement, opacity: number): void {
  const visible = opacity > 0.05;
  button.style.pointerEvents = visible ? 'auto' : 'none';
  button.tabIndex = visible ? 0 : -1;
  if (visible) button.removeAttribute('aria-hidden');
  else button.setAttribute('aria-hidden', 'true');
}
