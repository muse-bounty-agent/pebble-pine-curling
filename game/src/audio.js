// Synthesised rink sound: stone rumble, granite clack, brush scrub and a
// small lodge-bell chime for a scored end. No audio files, no network.

let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function noiseBurst(seconds, filterFreq, gainPeak, type = 'lowpass') {
  if (muted || !ensure()) return;
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, rate * seconds, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainPeak, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
}

export function clack(power) {
  noiseBurst(0.09, 2600, Math.min(0.5, 0.12 + power / 420), 'bandpass');
}

export function brushScrub() {
  noiseBurst(0.16, 5200, 0.05, 'highpass');
}

export function release() {
  noiseBurst(0.35, 420, 0.12);
}

export function chime(good) {
  if (muted || !ensure()) return;
  const notes = good ? [659.25, 783.99, 1046.5] : [392, 329.63];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const at = ctx.currentTime + i * 0.13;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.16, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.6);
  });
}
