/* Dhikr Farm — Tiny Web Audio synthesized cozy sound effects (zero audio files) */
(function (global) {
  let ctx = null;

  function ensureCtx() {
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctor();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type = "sine", gainPeak = 0.08, delay = 0) {
    const audio = ensureCtx();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playWaterTap(enabled = true) {
    if (!enabled) return;
    // Soft organic wooden drop
    playTone(520 + Math.random() * 60, 0.12, "sine", 0.07, 0);
    playTone(780 + Math.random() * 50, 0.09, "triangle", 0.035, 0.03);
  }

  function playPlantSeed(enabled = true) {
    if (!enabled) return;
    playTone(392, 0.14, "triangle", 0.06, 0);
    playTone(523.25, 0.16, "sine", 0.06, 0.07);
  }

  function playMilestone(enabled = true) {
    if (!enabled) return;
    // Gentle pentatonic arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, 0.35, "sine", 0.065, idx * 0.075);
    });
  }

  global.DhikrFarmSound = {
    playWaterTap,
    playPlantSeed,
    playMilestone
  };
})(window);
