/** Short synthesised cues, so there are no audio files to license. Silent until someone touches the screen. */
let audio: AudioContext | null = null;
export const unlock = () => void (audio ??= new AudioContext()).resume();

export function cue(name: "pulse" | "wall" | "slow" | "takedown" | "leak" | "start" | "end") {
  if (!audio || audio.state !== "running") return;
  const notes: Record<typeof name, [number, number, OscillatorType][]> = {
    pulse: [[520, 0.08, "square"]], wall: [[180, 0.18, "sawtooth"]], slow: [[330, 0.25, "sine"]],
    takedown: [[880, 0.05, "square"], [1320, 0.07, "square"]], leak: [[110, 0.35, "sawtooth"]],
    start: [[440, 0.12, "square"], [660, 0.12, "square"], [880, 0.2, "square"]], end: [[660, 0.15, "triangle"], [990, 0.3, "triangle"]],
  };
  let at = audio.currentTime;
  for (const [hz, seconds, type] of notes[name]) {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.07, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(gain).connect(audio.destination);
    osc.start(at);
    osc.stop(at + seconds);
    at += seconds * 0.8;
  }
}
