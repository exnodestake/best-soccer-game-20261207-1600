/* Derby at Dusk — synthesized sound.
   No audio files: whistle, kick, crowd cheer and goal horn are all built
   with the Web Audio API. The context is created lazily on the first user
   gesture so the game can start silently and still play sound later. */

export function createAudio() {
  const audio = { ctx: null, muted: false, master: null };

  function ensure() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return true;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.5;
      audio.master.connect(audio.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (!ensure() || audio.muted) return;
    const t0 = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g); g.connect(audio.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq) {
    if (!ensure() || audio.muted) return;
    const t0 = audio.ctx.currentTime;
    const len = Math.floor(audio.ctx.sampleRate * dur);
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.ctx.createBufferSource();
    src.buffer = buf;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = audio.ctx.createGain();
    g.gain.value = vol;
    src.connect(filter); filter.connect(g); g.connect(audio.master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { audio.muted = !audio.muted; return audio.muted; },
    get muted() { return audio.muted; },
    kick() { tone(120, 0.09, 'sine', 0.5); noise(0.06, 0.25, 900); },
    whistle(long) {
      tone(2350, long ? 0.55 : 0.22, 'square', 0.12);
      tone(2350, long ? 0.55 : 0.22, 'square', 0.12, long ? 0.6 : 0.26);
      if (long) tone(2350, 0.7, 'square', 0.12, 1.25);
    },
    cheer() {
      noise(1.4, 0.5, 1100);
      noise(1.1, 0.35, 700);
      tone(523, 0.5, 'sawtooth', 0.06);
      tone(659, 0.5, 'sawtooth', 0.06, 0.08);
      tone(784, 0.6, 'sawtooth', 0.06, 0.16);
    },
    click() { tone(660, 0.05, 'sine', 0.15); },
  };
}
