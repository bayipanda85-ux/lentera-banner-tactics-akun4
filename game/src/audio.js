// Lentera Banner — synthesized WebAudio: soft plucked-lute arpeggio loop plus
// little combat sounds. No audio files, everything is oscillators.

let audioCtx = null;
let muted = false;
let musicTimer = null;
let step = 0;

// A gentle pentatonic pattern (D major-ish), plucked triangle waves.
const SCALE = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99];
const PATTERN = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 3, 2];

function ensure() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, dur, type = 'triangle', gain = 0.08, slideTo = null, delay = 0) {
  if (muted || !ensure()) return;
  const t = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audioCtx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.06, freq = 900) {
  if (muted || !ensure()) return;
  const t = audioCtx.currentTime;
  const len = Math.floor(audioCtx.sampleRate * dur);
  const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource(); src.buffer = buffer;
  const filter = audioCtx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = audioCtx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(audioCtx.destination);
  src.start(t);
}

export function startMusic() {
  if (musicTimer || !ensure()) return;
  musicTimer = setInterval(() => {
    if (muted) return;
    const note = SCALE[PATTERN[step % PATTERN.length]];
    tone(note, 0.55, 'triangle', 0.028);
    if (step % 8 === 0) tone(note / 2, 1.6, 'sine', 0.035);
    if (step % 16 === 8) tone(SCALE[4] / 2, 1.6, 'sine', 0.03);
    step++;
  }, 340);
}

export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

export const sfx = {
  select: () => tone(660, 0.09, 'sine', 0.05),
  move: () => { tone(392, 0.1, 'sine', 0.04); tone(523, 0.12, 'sine', 0.04, null, 0.07); },
  sword: () => { noise(0.14, 0.09, 2400); tone(1180, 0.16, 'square', 0.025, 420); },
  bow: () => { noise(0.1, 0.06, 1600); tone(880, 0.22, 'sine', 0.05, 330); },
  fire: () => { noise(0.4, 0.1, 500); tone(196, 0.4, 'sawtooth', 0.04, 65); },
  heal: () => { tone(523, 0.3, 'sine', 0.06); tone(784, 0.4, 'sine', 0.06, null, 0.12); },
  miss: () => tone(740, 0.18, 'sine', 0.045, 980),
  hurt: () => tone(220, 0.16, 'square', 0.05, 140),
  death: () => { tone(392, 0.5, 'triangle', 0.07, 98); noise(0.3, 0.05, 400); },
  levelup: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.07, null, i * 0.1)),
  turn: () => { tone(440, 0.14, 'triangle', 0.06); tone(587, 0.2, 'triangle', 0.06, null, 0.1); },
  victory: () => [392, 523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.45, 'triangle', 0.08, null, i * 0.16)),
  defeat: () => [440, 415, 392, 330].forEach((f, i) => tone(f, 0.55, 'triangle', 0.07, null, i * 0.24)),
  click: () => tone(880, 0.05, 'sine', 0.035),
  error: () => tone(185, 0.16, 'square', 0.04),
};
