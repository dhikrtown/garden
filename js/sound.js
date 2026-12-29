/* Dhikr Farm — Tiny Web Audio synthesized cozy sound effects & Haptic Touch */
(function (global) {
  let ctx = null;
  let iosSwitchLabel = null;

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

  function isIosDevice() {
    if (typeof navigator === "undefined") return false;
    const ua = navigator.userAgent || "";
    return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function ensureIosHapticSwitch() {
    if (iosSwitchLabel || typeof document === "undefined" || !document.body) return iosSwitchLabel;
    const id = "dhikr-ios-haptic-switch";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.id = id;
    input.setAttribute("switch", "");
    input.setAttribute("aria-hidden", "true");
    input.tabIndex = -1;
    // Must stay inside the rendered viewport (not off-screen -9999px or display:none) for iOS 17.4+ WebKit Taptic Engine
    input.style.cssText =
      "position:fixed;top:0;left:0;width:1px;height:1px;margin:0;padding:0;opacity:0.001;pointer-events:none;z-index:-1;";
    const label = document.createElement("label");
    label.htmlFor = id;
    label.setAttribute("aria-hidden", "true");
    label.style.cssText =
      "position:fixed;top:0;left:0;width:1px;height:1px;margin:0;padding:0;opacity:0.001;pointer-events:none;z-index:-1;";
    document.body.appendChild(input);
    document.body.appendChild(label);
    iosSwitchLabel = label;
    return iosSwitchLabel;
  }

  // Eagerly mount the hidden iOS switch on load so WebKit lays it out BEFORE the very first user tap
  if (typeof document !== "undefined" && isIosDevice()) {
    if (document.body) {
      ensureIosHapticSwitch();
    } else {
      document.addEventListener("DOMContentLoaded", ensureIosHapticSwitch, { once: true });
    }
  }

  function haptic(kind = "tap", enabled = true) {
    if (!enabled) return;
    const patterns = {
      light: 8,
      tap: 14,
      success: [14, 34, 18],
      milestone: [18, 42, 28],
      alarm: [90, 70, 90, 70, 140]
    };
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(patterns[kind] || 12);
        return;
      }
      // iOS 17.4+ Safari / WebKit native Taptic Engine trigger via rendered <input switch> inside a user gesture
      if (isIosDevice()) {
        const lbl = ensureIosHapticSwitch();
        if (lbl) lbl.click();
      }
    } catch (_) {}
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

  function playSalahAlarm(enabled = true) {
    if (!enabled) return;
    // Peaceful warm prayer chime (D-F#-A-D gentle cadence)
    const notes = [440, 554.37, 659.25, 880, 659.25, 880];
    notes.forEach((n, idx) => {
      playTone(n, 0.48, "sine", 0.085, idx * 0.18);
    });
  }

  global.DhikrFarmSound = {
    playWaterTap,
    playPlantSeed,
    playMilestone,
    playSalahAlarm,
    haptic
  };
})(window);
