class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainPeak: number = 0.08,
    delaySec: number = 0,
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  public playMove() {
    const jitter = 0.94 + Math.random() * 0.12;
    this.tone(240 * jitter, 175 * jitter, 0.025, 'triangle', 0.035);
  }

  public playRotate() {
    const jitter = 0.96 + Math.random() * 0.08;
    this.tone(330 * jitter, 460 * jitter, 0.04, 'sine', 0.05);
  }

  public playHold() {
    this.tone(300, 420, 0.045, 'sine', 0.05, 0);
    this.tone(420, 520, 0.055, 'sine', 0.04, 0.04);
  }

  public playHardDrop() {
    this.tone(150, 52, 0.095, 'triangle', 0.12);
    this.tone(95, 44, 0.07, 'sine', 0.09, 0.005);
  }

  public playLock() {
    this.tone(175, 115, 0.045, 'triangle', 0.05);
  }

  public playClear(lines: number) {
    const notes =
      lines >= 4
        ? [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
        : lines === 3
          ? [440, 554.37, 659.25]
          : lines === 2
            ? [440, 587.33]
            : [440, 523.25];

    notes.forEach((freq, i) => {
      this.tone(freq, freq * 1.01, 0.14, 'triangle', lines >= 4 ? 0.09 : 0.07, i * 0.045);
    });
  }

  public playLevelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.tone(freq, freq, 0.12, 'sine', 0.06, i * 0.06);
    });
  }

  public playGameOver() {
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((freq, i) => {
      this.tone(freq, freq * 0.96, 0.22, 'triangle', 0.08, i * 0.12);
    });
  }
}

export const soundEngine = new SoundEngine();
