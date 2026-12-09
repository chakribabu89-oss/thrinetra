import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class FakeGain {
  gain = {
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
  connect = vi.fn();
  disconnect = vi.fn();
}

class FakeOscillator {
  type = 'sine';
  frequency = { setValueAtTime: vi.fn() };
  onended: (() => void) | null = null;
  connect = vi.fn();
  disconnect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  constructor() { FakeAudioContext.instances.push(this); }
  currentTime = 0;
  state = 'suspended';
  destination = {};
  oscillators: FakeOscillator[] = [];
  resume = vi.fn(async () => { this.state = 'running'; });
  createOscillator() {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }
  createGain() { return new FakeGain(); }
}

describe('call sound playback', () => {
  beforeEach(() => {
    vi.resetModules();
    FakeAudioContext.instances = [];
    vi.stubGlobal('window', {
      AudioContext: FakeAudioContext,
      setInterval: vi.fn(() => 1),
      clearInterval: vi.fn(),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('plays a repeating two-beat ringback tone and stops it cleanly', async () => {
    const { startCallSound, stopCallSound } = await import('./callSounds');
    await startCallSound('ringing');
    const context = FakeAudioContext.instances[0]!;
    expect(context.resume).toHaveBeenCalledOnce();
    expect(context.oscillators).toHaveLength(2);
    expect(window.setInterval).toHaveBeenCalledOnce();

    stopCallSound();
    expect(window.clearInterval).toHaveBeenCalledOnce();
    expect(context.oscillators.every((oscillator) => oscillator.stop.mock.calls.length >= 1)).toBe(true);
  });

  it('keeps one repeating timer when the same call sound is requested again', async () => {
    const { startCallSound, stopCallSound } = await import('./callSounds');
    await startCallSound('connecting');
    await startCallSound('connecting');
    expect(window.setInterval).toHaveBeenCalledOnce();
    expect(FakeAudioContext.instances[0]!.oscillators).toHaveLength(1);

    const repeat = vi.mocked(window.setInterval).mock.calls[0]![0] as () => void;
    repeat();
    expect(FakeAudioContext.instances[0]!.oscillators).toHaveLength(2);

    stopCallSound();
    expect(window.clearInterval).toHaveBeenCalledOnce();
  });

  it('plays a distinct two-tone disconnect sound', async () => {
    const { playDisconnectedSound } = await import('./callSounds');
    await playDisconnectedSound();
    const context = FakeAudioContext.instances[0]!;
    expect(context.oscillators).toHaveLength(2);
    expect(context.oscillators[0]!.frequency.setValueAtTime).toHaveBeenCalledWith(520, 0);
    expect(context.oscillators[1]!.frequency.setValueAtTime).toHaveBeenCalledWith(360, 0.2);
  });
});
