/** A routine reminder: three notes, so it doesn't sound like the Pomodoro's two. */
export const REMINDER_NOTES = [784, 988, 1175];

/** A smart nudge (components/app/Nudges.tsx): two notes going down, softer in mood than a reminder. */
export const NUDGE_NOTES = [880, 587];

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
