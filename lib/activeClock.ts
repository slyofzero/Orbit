// The clock behind a question's `time_ms` (docs/STATS.md §2): plain wall-clock time from the moment the question
// is shown until it is answered or left. It never pauses by itself: not for an idle learner, another tab or another
// window. Pure: every method is handed the current time, so it is easy to test.
//
//   start(now)    the question appeared: the clock runs
//   stop(now)     the question was answered or left: the clock stops
//   elapsed(now)  milliseconds so far, summed over every start / stop

export class ActiveClock {
  private total = 0; // ms from finished stretches
  private from: number | null = null; // when the current stretch began; null = stopped

  get running(): boolean {
    return this.from !== null;
  }

  start(now: number): void {
    if (this.from === null) this.from = now;
  }

  stop(now: number): void {
    this.total = this.elapsed(now);
    this.from = null;
  }

  elapsed(now: number): number {
    return this.from === null ? this.total : this.total + Math.max(0, now - this.from);
  }
}
