/**
 * Synthesized Web Audio API sound effects with instant stopAll() teardown
 * when switching games, switching tabs, or leaving the screen.
 */

interface ActiveAudioNode {
  osc: OscillatorNode;
  gain: GainNode;
}

class SoundEffectsEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private activeNodes = new Set<ActiveAudioNode>();
  private scheduledTimers = new Set<number>();

  setEnabled(value: boolean) {
    this.enabled = Boolean(value);
    if (!this.enabled) {
      this.stopAll();
    }
  }

  /**
   * Immediately halts all active oscillators, clears pending multi-note timers,
   * and suspends the AudioContext so zero audio bleeds across tab/game switches.
   */
  stopAll() {
    if (typeof window !== 'undefined') {
      this.scheduledTimers.forEach((timerId) => window.clearTimeout(timerId));
    }
    this.scheduledTimers.clear();

    this.activeNodes.forEach((node) => {
      try {
        node.gain.gain.cancelScheduledValues(0);
        node.gain.gain.setValueAtTime(0, 0);
        node.osc.stop(0);
      } catch {
        // Ignore already-stopped nodes
      }
      try {
        node.osc.disconnect();
        node.gain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    });
    this.activeNodes.clear();

    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (typeof document !== 'undefined' && document.hidden) return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playToneNow(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    endFreq?: number
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);

      const entry: ActiveAudioNode = { osc, gain };
      this.activeNodes.add(entry);

      osc.onended = () => {
        this.activeNodes.delete(entry);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore cleanup errors
        }
      };

      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Ignore Web Audio errors gracefully
    }
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delaySec = 0,
    endFreq?: number
  ) {
    if (!this.enabled || typeof window === 'undefined') return;
    if (delaySec <= 0) {
      this.playToneNow(freq, durationSec, type, volume, endFreq);
      return;
    }

    const timerId = window.setTimeout(() => {
      this.scheduledTimers.delete(timerId);
      this.playToneNow(freq, durationSec, type, volume, endFreq);
    }, Math.round(delaySec * 1000));

    this.scheduledTimers.add(timerId);
  }

  click() {
    this.tone(520, 0.045, 'triangle', 0.05, 0, 380);
  }

  tick() {
    this.tone(760, 0.03, 'sine', 0.035);
  }

  launch() {
    this.tone(240, 0.22, 'triangle', 0.06, 0, 520);
  }

  gem(stepIndex = 1) {
    const base = 523.25 * Math.pow(1.06, Math.min(stepIndex - 1, 14));
    this.tone(base, 0.14, 'sine', 0.08);
    this.tone(base * 1.25, 0.16, 'triangle', 0.05, 0.04);
  }

  mine() {
    this.tone(180, 0.28, 'sawtooth', 0.09, 0, 48);
    this.tone(110, 0.34, 'triangle', 0.08, 0.03, 38);
  }

  cashOut() {
    this.tone(523.25, 0.12, 'triangle', 0.08, 0);
    this.tone(659.25, 0.12, 'triangle', 0.08, 0.07);
    this.tone(783.99, 0.2, 'sine', 0.09, 0.14);
  }

  crash() {
    this.tone(260, 0.26, 'sawtooth', 0.08, 0, 62);
    this.tone(140, 0.28, 'triangle', 0.07, 0.04, 42);
  }

  diceRoll() {
    this.tone(420, 0.04, 'triangle', 0.05, 0);
    this.tone(540, 0.04, 'triangle', 0.05, 0.05);
    this.tone(480, 0.04, 'triangle', 0.05, 0.1);
  }

  redeem() {
    this.tone(587.33, 0.12, 'sine', 0.08, 0);
    this.tone(739.99, 0.12, 'sine', 0.08, 0.08);
    this.tone(880.0, 0.22, 'triangle', 0.09, 0.16);
  }
}

export const soundFx = new SoundEffectsEngine();
