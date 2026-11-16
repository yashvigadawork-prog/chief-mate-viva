// Keeps exactly one live connection active. Every connection attempt gets a number; anything from an older attempt is ignored.
// A failing socket fires BOTH "error" and "close". Without this, each started its own reconnect and two examiners talked at once.
export class ConnGuard {
  private gen = 0; private dropped = -1;
  next() { return ++this.gen; }                 // start a new attempt; every older one becomes stale
  live(g: number) { return g === this.gen; }    // is this event from the current attempt?
  firstDrop(g: number) { if (g !== this.gen || this.dropped === g) return false; this.dropped = g; return true; } // error + close of one attempt count once
}
