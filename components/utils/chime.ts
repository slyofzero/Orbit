/** A routine reminder: three notes, so it doesn't sound like the Pomodoro's two. */
export const REMINDER_NOTES = [784, 988, 1175];

/** A smart nudge (components/app/Nudges.tsx): two notes going down, softer in mood than a reminder. */
export const NUDGE_NOTES = [880, 587];

/** Focus / Pomodoro timer cues (components/planner/Pomodoro.tsx). */
export const POMO_START_NOTES = [523, 659];
export const POMO_END_NOTES = [660, 880];
export const POMO_DONE_NOTES = [523, 659, 784, 1047];
/** First away warning (5 min away from a running focus timer). */
export const AWAY_WARN_NOTES = [659, 659, 880];

/** Soft notes, one after another (Hz). Browsers can block sound before the page has been clicked; then it's silent. */
export function chime(notes: readonly number[] = [660, 880]) {
  try {
    const a = new AudioContext();
    notes.forEach((f, i) => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.frequency.value = f;
      o.connect(g);
      g.connect(a.destination);
      const t = a.currentTime + i * 0.2;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.start(t);
      o.stop(t + 0.65);
    });
    window.setTimeout(() => void a.close(), notes.length * 200 + 1100);
  } catch {
    // no sound
  }
}

/** Louder, repeated alarm for when a running focus timer is about to auto-pause (6:50 away). */
export function bigAlarm() {
  try {
    const a = new AudioContext();
    const pattern = [880, 1175, 880, 1175, 880, 1175, 880, 1175];
    pattern.forEach((f, i) => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      o.connect(g);
      g.connect(a.destination);
      const t = a.currentTime + i * 0.28;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.28, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      o.start(t);
      o.stop(t + 0.26);
    });
    window.setTimeout(() => void a.close(), pattern.length * 280 + 600);
  } catch {
    // no sound
  }
}
