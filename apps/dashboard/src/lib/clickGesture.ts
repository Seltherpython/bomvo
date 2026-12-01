/** Tracks a pointer gesture by its furthest excursion, not just its end point. */
export class ClickGesture {
  private pointers = new Set<number>();
  private start: { x: number; y: number } | null = null;
  private rejected = false;
  private readonly tolerance = 6;

  down(id: number, x: number, y: number, button: number) {
    if (this.pointers.size === 0) {
      this.start = { x, y };
      this.rejected = button !== 0;
    } else {
      this.rejected = true; // A multi-touch gesture is never a click.
    }
    this.pointers.add(id);
  }

  move(id: number, x: number, y: number) {
    if (!this.pointers.has(id) || !this.start) return;
    if (Math.hypot(x - this.start.x, y - this.start.y) > this.tolerance) this.rejected = true;
  }

  up(id: number, x: number, y: number, cancelled = false) {
    if (!this.pointers.has(id)) return;
    this.move(id, x, y);
    if (cancelled) this.rejected = true;
    this.pointers.delete(id);
  }

  /** Consume the click following a gesture. A fresh pointer down resets it. */
  consume(): boolean {
    const allowed = this.start !== null && !this.rejected && this.pointers.size === 0;
    this.start = null;
    this.rejected = false;
    return allowed;
  }
}
