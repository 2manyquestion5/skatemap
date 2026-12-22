// Two small tunes, for when the phone is in your pocket and you cannot see it.

let audio = null;

// Phones only allow sound after a tap, so this is called when you start a ride.
export function allowSound() {
  try {
    audio ??= new AudioContext();
    audio.resume().catch(() => {});
  } catch { audio = null; }                       // no sound here; the app works without it
}

const TUNES = { lost: [660, 440, 0, 660, 440, 0, 660, 440], back: [440, 660] };

export function play(name) {
  navigator.vibrate?.(name === "lost" ? [300, 120, 300, 120, 300] : 120);
  if (!audio) return;
  TUNES[name].forEach((pitch, k) => {
    if (!pitch) return;
    const start = audio.currentTime + k * 0.18, tone = audio.createOscillator(), volume = audio.createGain();
    tone.type = "triangle";
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.5, start);
    volume.gain.exponentialRampToValueAtTime(0.01, start + 0.17);
    tone.connect(volume).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.18);
  });
}
