// Heuristics for single unders. All timestamps use the same monotonic clock.
const pairWindow = 180;
const minInterval = 210;
const maxGap = 1500;

export class Streak {
  count = 0;
  best = 0;
  total = 0;

  private jump = -Infinity;
  private impact = -Infinity;
  private lastJump = -Infinity;
  private lastImpact = -Infinity;
  private cadence = 0;

  camera(ms: number) {
    if (!Number.isFinite(ms) || ms - this.lastJump < minInterval) return;
    this.jump = ms;
    this.match();
  }

  sound(ms: number) {
    if (!Number.isFinite(ms) || ms - this.lastImpact < minInterval) return;
    this.impact = ms;
    this.match();
  }

  private get gap() {
    return this.cadence
      ? Math.min(maxGap, Math.max(480, this.cadence * 1.8))
      : maxGap;
  }

  private match() {
    if (Math.abs(this.jump - this.impact) > pairWindow) return;
    // Measure rhythm on the camera clock so changes in audio lag don't
    // artificially shorten or lengthen the interval between jumps.
    const interval = this.jump - this.lastJump;
    if (interval > this.gap) {
      this.count = 0;
      this.cadence = 0;
    } else {
      this.cadence = this.cadence
        ? this.cadence * 0.75 + interval * 0.25
        : interval;
    }
    this.lastJump = this.jump;
    this.lastImpact = this.impact;
    this.jump = this.impact = -Infinity;
    this.total++;
    this.count++;
    this.best = Math.max(this.best, this.count);
  }

  tick(ms: number) {
    // Leave time for the final matching sound before closing a streak.
    if (this.count && ms - this.lastJump > this.gap + pairWindow) {
      this.count = 0;
      this.cadence = 0;
    }
  }

  interrupt() {
    this.jump = this.impact = this.lastJump = this.lastImpact = -Infinity;
    this.count = this.cadence = 0;
  }
}
