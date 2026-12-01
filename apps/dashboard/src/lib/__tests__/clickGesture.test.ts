import { describe, expect, it } from 'vitest';
import { ClickGesture } from '../clickGesture';

describe('intentional scene clicks', () => {
  it('accepts a deliberate click with small natural movement', () => {
    const g = new ClickGesture();
    g.down(1, 100, 100, 0);
    g.move(1, 103, 102);
    g.up(1, 103, 102);
    expect(g.consume()).toBe(true);
    expect(g.consume()).toBe(false);
  });
  it('rejects a drag even if it ends where it started, then accepts the next click', () => {
    const g = new ClickGesture();
    g.down(1, 10, 10, 0);
    g.move(1, 80, 10);
    g.up(1, 10, 10);
    expect(g.consume()).toBe(false);
    g.down(1, 10, 10, 0);
    g.up(1, 10, 10);
    expect(g.consume()).toBe(true);
  });
  it('rejects pinch, cancellation, secondary buttons and clicks without a pointer down', () => {
    const g = new ClickGesture();
    g.down(1, 0, 0, 0); g.down(2, 10, 10, 0);
    g.up(2, 10, 10); g.up(1, 0, 0);
    expect(g.consume()).toBe(false);
    g.down(3, 0, 0, 0); g.up(3, 0, 0, true);
    expect(g.consume()).toBe(false);
    g.down(4, 0, 0, 2); g.up(4, 0, 0);
    expect(g.consume()).toBe(false);
    expect(g.consume()).toBe(false);
  });
  it('also detects a drag when the only movement is recorded on release', () => {
    const g = new ClickGesture();
    g.down(1, 0, 0, 0); g.up(1, 20, 0);
    expect(g.consume()).toBe(false);
  });
});
