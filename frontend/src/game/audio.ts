/* Suoni sintetizzati con WebAudio (nessun file audio). */
let ac: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = false;

export function setMuted(m: boolean): void { muted = m; }
export function isMuted(): boolean { return muted; }

export function ensureAudio(): void {
  if (!ac) {
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ac = new Ctor();
    } catch { ac = null; }
  }
  if (ac && ac.state === 'suspended') void ac.resume();
}

function tone(f: number, d: number, type: OscillatorType = 'sine', v = 0.1, f2?: number, delay = 0): void {
  if (muted || !ac) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + d + 0.03);
}

function noise(d: number, v = 0.1, freq = 2000, delay = 0): void {
  if (muted || !ac) return;
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const a = noiseBuf.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  }
  const t = ac.currentTime + delay;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t); s.stop(t + d + 0.03);
}

export const sfx = {
  select() { tone(520, 0.09, 'triangle', 0.09, 820); },
  unscrew() { for (let i = 0; i < 5; i++) noise(0.05, 0.07, 3200 - i * 150, i * 0.045); tone(260, 0.22, 'triangle', 0.04, 420); },
  place() { tone(200, 0.14, 'sine', 0.16, 95, 0.02); noise(0.06, 0.06, 1500, 0.02); },
  fall() { noise(0.55, 0.1, 500); tone(320, 0.5, 'sawtooth', 0.035, 70); },
  thud() { tone(120, 0.18, 'sine', 0.12, 60); },
  error() { tone(150, 0.2, 'square', 0.06, 95); },
  hole() { tone(380, 0.1, 'triangle', 0.1, 600); tone(600, 0.12, 'triangle', 0.08, 900, 0.08); },
  hint() { tone(660, 0.1, 'sine', 0.09); tone(880, 0.14, 'sine', 0.09, undefined, 0.1); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, 'triangle', 0.11, undefined, i * 0.11)); }
};

export function vib(ms: number): void {
  try { if (!muted && navigator.vibrate) navigator.vibrate(ms); } catch { /* non supportato */ }
}
