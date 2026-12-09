export type CallSoundKind = 'connecting' | 'ringing' | 'disconnected';

type AudioContextConstructor = new () => AudioContext;

let audioContext: AudioContext | null = null;
let activeSound: CallSoundKind | null = null;
let repeatTimer: number | null = null;
let playbackGeneration = 0;
const activeOscillators = new Set<OscillatorNode>();

function getAudioContext(): AudioContext | null {
  if (audioContext) return audioContext;
  if (typeof window === 'undefined') return null;
  const constructor = window.AudioContext
    ?? (window as typeof window & { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext;
  if (!constructor) return null;
  try {
    audioContext = new constructor();
  } catch {
    audioContext = null;
  }
  return audioContext;
}

function scheduleTone(context: AudioContext, frequency: number, delay: number, duration: number, volume = 0.045) {
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  activeOscillators.add(oscillator);
  oscillator.onended = () => {
    activeOscillators.delete(oscillator);
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function clearRepeatTimer() {
  if (repeatTimer !== null) {
    window.clearInterval(repeatTimer);
    repeatTimer = null;
  }
}

function stopOscillators() {
  activeOscillators.forEach((oscillator) => {
    try { oscillator.stop(); } catch { /* Already stopped. */ }
    oscillator.disconnect();
  });
  activeOscillators.clear();
}

export function stopCallSound() {
  playbackGeneration += 1;
  activeSound = null;
  clearRepeatTimer();
  stopOscillators();
}

export async function unlockCallSound() {
  const context = getAudioContext();
  if (!context || context.state === 'running') return;
  try { await context.resume(); } catch { /* A later call action can retry. */ }
}

export async function startCallSound(kind: Exclude<CallSoundKind, 'disconnected'>) {
  if (activeSound === kind) return;
  stopCallSound();
  const generation = playbackGeneration;
  const context = getAudioContext();
  if (!context) return;
  try {
    await context.resume();
  } catch {
    return;
  }
  if (generation !== playbackGeneration) return;
  activeSound = kind;

  const playPattern = () => {
    if (kind === 'ringing') {
      scheduleTone(context, 520, 0, 0.32, 0.04);
      scheduleTone(context, 520, 0.42, 0.32, 0.04);
    } else {
      scheduleTone(context, 660, 0, 0.12, 0.03);
    }
  };

  playPattern();
  repeatTimer = window.setInterval(playPattern, kind === 'ringing' ? 3_000 : 1_400);
}

export async function playDisconnectedSound() {
  stopCallSound();
  const generation = playbackGeneration;
  const context = getAudioContext();
  if (!context) return;
  try {
    await context.resume();
  } catch {
    return;
  }
  if (generation !== playbackGeneration) return;
  scheduleTone(context, 520, 0, 0.16, 0.04);
  scheduleTone(context, 360, 0.2, 0.22, 0.04);
}
