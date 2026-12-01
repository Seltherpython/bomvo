import { describe, it, expect } from 'vitest';
import { setLabelInteractivity } from '../labelVisibility';

describe('island label hit testing', () => {
  it('prevents hidden or almost invisible labels from stealing clicks and keyboard focus', () => {
    const button = document.createElement('button');
    setLabelInteractivity(button, 0);
    expect(button.style.pointerEvents).toBe('none');
    expect(button.tabIndex).toBe(-1);
    expect(button.getAttribute('aria-hidden')).toBe('true');
    setLabelInteractivity(button, 0.05);
    expect(button.style.pointerEvents).toBe('none');
    setLabelInteractivity(button, 0.5);
    expect(button.style.pointerEvents).toBe('auto');
    expect(button.tabIndex).toBe(0);
    expect(button.hasAttribute('aria-hidden')).toBe(false);
    setLabelInteractivity(button, 0);
    expect(button.style.pointerEvents).toBe('none');
  });
});
