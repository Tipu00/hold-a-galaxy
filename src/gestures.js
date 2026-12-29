// Turns MediaPipe's 21 hand landmarks into a small set of gestures.
// Pure functions, so they can be tested without a camera.

const TIPS = [8, 12, 16, 20];
const KNUCKLES = [6, 10, 14, 18];

export function classify(lm, aspect = 1) {
  // Landmarks are normalised per axis, so correct x before measuring.
  const dist = (a, b) => Math.hypot((lm[a].x - lm[b].x) * aspect, lm[a].y - lm[b].y);
  const palm = dist(0, 9) || 1e-6;
  const up = TIPS.map((tip, i) => dist(tip, 0) > dist(KNUCKLES[i], 0) * 1.12);
  const count = up.filter(Boolean).length;

  if (count === 0) return 'grab';
  if (dist(4, 8) / palm < 0.35) return 'grab';
  if (up[0] && up[1] && !up[2] && !up[3]) return 'peace';
  if (count === 4) return 'open';
  return 'none';
}

export function centre(lm, gesture) {
  // A pinch acts from the fingertips, everything else from the palm.
  const ids = gesture === 'grab' ? [4, 8, 9] : [0, 5, 9, 17];
  const sum = ids.reduce((s, i) => ({ x: s.x + lm[i].x, y: s.y + lm[i].y }), { x: 0, y: 0 });
  return { x: sum.x / ids.length, y: sum.y / ids.length };
}

// A gesture must hold for a few frames before it counts, which hides jitter.
export class Steady {
  constructor(frames = 3) { this.frames = frames; this.value = 'none'; this.next = 'none'; this.seen = 0; }
  push(g) {
    if (g === this.value) { this.seen = 0; this.next = g; return this.value; }
    this.seen = g === this.next ? this.seen + 1 : 1;
    this.next = g;
    if (this.seen >= this.frames) { this.value = g; this.seen = 0; }
    return this.value;
  }
}
