let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  if (sharedAudioContext.state === 'suspended') {
    sharedAudioContext.resume().catch(() => {});
  }
  return sharedAudioContext;
}

function playTone(frequency: number, durationMs: number, startOffsetSec = 0, type: OscillatorType = 'sine', volume = 0.22) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.02);
}

export function vibrate(pattern: number | number[] = 100) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignorar si el navegador bloquea vibración
    }
  }
}

/** Beep agudo limpio al registrar una ENTRADA (+1 Stock) */
export function playEntradaFeedback() {
  playTone(1046.5, 110, 0, 'sine', 0.24);
  playTone(1318.5, 130, 0.09, 'sine', 0.2);
  vibrate(100);
}

/** Sonido tipo caja registradora al registrar una VENTA (-1 Stock) */
export function playVentaFeedback() {
  playTone(880, 90, 0, 'triangle', 0.22);
  playTone(1174.66, 95, 0.08, 'triangle', 0.22);
  playTone(1567.98, 160, 0.16, 'sine', 0.24);
  vibrate([80, 40, 80]);
}

/** Sonido informativo al detectar código nuevo por registrar */
export function playNuevoCodigoFeedback() {
  playTone(659.25, 120, 0, 'sine', 0.2);
  playTone(880, 140, 0.11, 'sine', 0.2);
  vibrate(100);
}

/** Tono grave de alerta (ej. sin stock o error) */
export function playErrorFeedback() {
  playTone(260, 170, 0, 'sawtooth', 0.14);
  playTone(210, 210, 0.14, 'sawtooth', 0.14);
  vibrate([120, 60, 120]);
}
