// Starfall Frontier: synthesised sound, no audio files. A quiet thruster hum
// while the engine burns, and short blips for scans, mining, docking, alarms
// and the victory fanfare. Everything is built from oscillators, so the game
// stays offline and self-contained.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let hum = null;
  let humGain = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, seconds, type, volume, when = 0) {
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  return {
    unlock() {
      const ac = ensure();
      if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    },
    isMuted() {
      return muted;
    },
    setMuted(value) {
      muted = value;
      if (humGain) humGain.gain.value = 0;
    },
    /** The engine hum follows thrust: on while burning, off otherwise. */
    drive(thrusting) {
      if (muted || !thrusting) {
        if (humGain) humGain.gain.value = 0;
        return;
      }
      const ac = ensure();
      if (!ac) return;
      if (!hum) {
        hum = ac.createOscillator();
        hum.type = 'sawtooth';
        hum.frequency.value = 55;
        humGain = ac.createGain();
        humGain.gain.value = 0;
        hum.connect(humGain);
        humGain.connect(ac.destination);
        hum.start();
      }
      humGain.gain.setTargetAtTime(0.035, ac.currentTime, 0.05);
    },
    scan() {
      tone(880, 0.25, 'sine', 0.12);
      tone(1320, 0.3, 'sine', 0.08, 0.08);
    },
    mine() {
      tone(520, 0.08, 'square', 0.05);
    },
    dock() {
      tone(392, 0.15, 'sine', 0.1);
      tone(523, 0.2, 'sine', 0.1, 0.1);
    },
    hit() {
      tone(140, 0.2, 'sawtooth', 0.12);
    },
    flare() {
      tone(220, 0.4, 'sawtooth', 0.1);
      tone(180, 0.5, 'sawtooth', 0.08, 0.15);
    },
    trade() {
      tone(660, 0.12, 'sine', 0.09);
      tone(990, 0.15, 'sine', 0.07, 0.07);
    },
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'sine', 0.11, i * 0.13));
    },
  };
}
