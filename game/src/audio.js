// LANTERN SKIES audio: one clear job — a tiny synthesized engine, wind and
// chime kit. No audio files, nothing loads from the network.
export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 62;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const noise = ctx.createBufferSource();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      noise.buffer = buf; noise.loop = true;
      const windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 700;
      windGain = ctx.createGain(); windGain.gain.value = 0;
      noise.connect(windFilter).connect(windGain).connect(ctx.destination);
      noise.start();
    } catch { ctx = null; }
  }
  function tone(freq, dur, type = 'sine', gain = 0.16, when = 0) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    const t0 = ctx.currentTime + when;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  return {
    unlock: ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; if (windGain) windGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    update(throttle, speedKt, flying) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(52 + throttle * 74, t, 0.08);
      engineGain.gain.setTargetAtTime(flying ? 0.028 + throttle * 0.05 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speedKt / 1600) : 0, t, 0.15);
    },
    ring() { tone(880, 0.35); tone(1318, 0.5, 'sine', 0.13, 0.09); },
    lantern() { tone(1174, 0.3, 'triangle', 0.14); },
    photo() { tone(1568, 0.12, 'square', 0.07); tone(2093, 0.3, 'sine', 0.12, 0.1); },
    landed() { tone(392, 0.4, 'triangle', 0.16); tone(587, 0.55, 'triangle', 0.14, 0.12); },
    complete() { [659, 880, 1108, 1318].forEach((f, i) => tone(f, 0.55, 'triangle', 0.16, i * 0.13)); },
    crash() { tone(98, 0.9, 'sawtooth', 0.22); tone(65, 1.1, 'triangle', 0.2, 0.05); },
    click() { tone(740, 0.08, 'triangle', 0.08); },
    stall() { tone(1180, 0.14, 'square', 0.045); },
  };
}
