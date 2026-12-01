/** Sounds are synthesised in code; there are no audio files. */
let context: AudioContext | null = null;
let enabled = true;

export function toggleSound(): boolean {
  enabled = !enabled;
  return enabled;
}

export function playMove(): void {
  if (!enabled) return;
  context ??= new AudioContext();
  const start = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "triangle";
  oscillator.frequency.setValueAtTime(220, start);
  oscillator.frequency.exponentialRampToValueAtTime(90, start + 0.08);
  gain.gain.setValueAtTime(0.25, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + 0.1);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + 0.1);
}
