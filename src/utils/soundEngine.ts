export type AmbientSoundId =
  | 'none'
  | 'rain'
  | 'wind'
  | 'ocean'
  | 'stream'
  | 'fireplace'
  | 'brown_noise';

export interface AmbientSoundOption {
  id: Exclude<AmbientSoundId, 'none'>;
  name: string;
  subtitle: string;
}

export const AMBIENT_SOUNDS: AmbientSoundOption[] = [
  { id: 'rain', name: 'مطر هادئ', subtitle: 'زخات مطر متوازنة لحجب الضوضاء' },
  { id: 'wind', name: 'رياح ناعمة', subtitle: 'نسيم جبلي هادئ بتموج بطيء' },
  { id: 'ocean', name: 'أمواج البحر', subtitle: 'مد وجزر إيقاعي مريح للأعصاب' },
  { id: 'stream', name: 'جدول الغابة', subtitle: 'خرير ماء صافٍ وحفيف أوراق' },
  { id: 'fireplace', name: 'مدفأة دافئة', subtitle: 'دفء صوتي مع فرقعة خشب خفيفة' },
  { id: 'brown_noise', name: 'ضوضاء عميقة', subtitle: 'تردد منخفض مثالي لحل التمارين' },
];

class StudySoundEngine {
  private ctx: AudioContext | null = null;
  private activeSoundId: AmbientSoundId = 'none';
  private masterAmbientGain: GainNode | null = null;
  private activeStopFns: Array<() => void> = [];
  private activeIntervals: number[] = [];
  private volume = 0.45;
  private activeAlertTimers: number[] = [];

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  unlock(): void {
    try {
      this.ensureContext();
    } catch {
      // Ignore if AudioContext unavailable
    }
  }

  setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.ctx && this.masterAmbientGain) {
      this.masterAmbientGain.gain.setTargetAtTime(this.volume * 0.55, this.ctx.currentTime, 0.08);
    }
  }

  getActiveSound(): AmbientSoundId {
    return this.activeSoundId;
  }

  stopAmbient(): void {
    this.activeIntervals.forEach((id) => window.clearInterval(id));
    this.activeIntervals = [];
    this.activeStopFns.forEach((fn) => {
      try {
        fn();
      } catch {
        // Ignore cleanup errors
      }
    });
    this.activeStopFns = [];
    this.masterAmbientGain = null;
    this.activeSoundId = 'none';
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown' | 'white', seconds = 4): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'white') {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    if (type === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.4;
      }
      return buffer;
    }

    // Pink noise (Paul Kellet's refined filter)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  playAmbient(soundId: AmbientSoundId): void {
    this.stopAmbient();
    if (soundId === 'none') return;

    const ctx = this.ensureContext();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, ctx.currentTime);
    master.gain.setTargetAtTime(this.volume * 0.55, ctx.currentTime, 0.35);
    master.connect(ctx.destination);

    this.masterAmbientGain = master;
    this.activeSoundId = soundId;

    const addLoopSource = (bufferType: 'pink' | 'brown' | 'white') => {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, bufferType, 5);
      src.loop = true;
      src.start();
      this.activeStopFns.push(() => src.stop());
      return src;
    };

    if (soundId === 'rain') {
      const src = addLoopSource('pink');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1850;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 320;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(master);

      // Soft random raindrop pings
      const dropInterval = window.setInterval(() => {
        if (!this.ctx || !this.masterAmbientGain) return;
        if (Math.random() > 0.65) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(900 + Math.random() * 1100, now);
        osc.frequency.exponentialRampToValueAtTime(350, now + 0.07);
        g.gain.setValueAtTime(0.03 * Math.random(), now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + 0.09);
      }, 190);
      this.activeIntervals.push(dropInterval);
    } else if (soundId === 'wind') {
      const src = addLoopSource('pink');
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 1.8;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 240;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);
      lfo.start();
      this.activeStopFns.push(() => lfo.stop());

      const windGain = ctx.createGain();
      windGain.gain.value = 0.9;
      const ampLfo = ctx.createOscillator();
      ampLfo.frequency.value = 0.09;
      const ampGain = ctx.createGain();
      ampGain.gain.value = 0.35;
      ampLfo.connect(ampGain);
      ampGain.connect(windGain.gain);
      ampLfo.start();
      this.activeStopFns.push(() => ampLfo.stop());

      src.connect(bp);
      bp.connect(windGain);
      windGain.connect(master);
    } else if (soundId === 'ocean') {
      const src = addLoopSource('brown');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 620;

      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.55;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11; // ~9s wave cycle
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.42;
      lfo.connect(lfoDepth);
      lfoDepth.connect(waveGain.gain);

      const filterLfoDepth = ctx.createGain();
      filterLfoDepth.gain.value = 420;
      lfo.connect(filterLfoDepth);
      filterLfoDepth.connect(lp.frequency);

      lfo.start();
      this.activeStopFns.push(() => lfo.stop());

      src.connect(lp);
      lp.connect(waveGain);
      waveGain.connect(master);
    } else if (soundId === 'stream') {
      const src = addLoopSource('pink');
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.value = 1150;
      bp1.Q.value = 1.1;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.45;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 280;
      lfo.connect(lfoDepth);
      lfoDepth.connect(bp1.frequency);
      lfo.start();
      this.activeStopFns.push(() => lfo.stop());

      src.connect(bp1);
      bp1.connect(master);
    } else if (soundId === 'fireplace') {
      const src = addLoopSource('brown');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 280;
      src.connect(lp);
      lp.connect(master);

      // Gentle crackle pops
      const crackleInterval = window.setInterval(() => {
        if (!this.ctx || !this.masterAmbientGain) return;
        if (Math.random() > 0.55) return;
        const now = ctx.currentTime;
        const crackleSrc = ctx.createBufferSource();
        crackleSrc.buffer = this.createNoiseBuffer(ctx, 'white', 0.05);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1800 + Math.random() * 1400;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.08 + Math.random() * 0.1, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
        crackleSrc.connect(hp);
        hp.connect(g);
        g.connect(master);
        crackleSrc.start(now);
      }, 240);
      this.activeIntervals.push(crackleInterval);
    } else if (soundId === 'brown_noise') {
      const src = addLoopSource('brown');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 390;
      src.connect(lp);
      lp.connect(master);
    }
  }

  stopAlert(): void {
    this.activeAlertTimers.forEach((id) => window.clearTimeout(id));
    this.activeAlertTimers = [];
  }

  /**
   * Plays a strong, unmistakable multi-pulse alert chime at the end of a focus session or break.
   */
  playStrongAlert(kind: 'focus_end' | 'break_end'): void {
    this.stopAlert();
    try {
      const ctx = this.ensureContext();
      const pattern =
        kind === 'focus_end'
          ? [
              { delayMs: 0, freqs: [523.25, 659.25, 783.99] },
              { delayMs: 520, freqs: [587.33, 739.99, 880.0] },
              { delayMs: 1050, freqs: [659.25, 783.99, 1046.5] },
              { delayMs: 1750, freqs: [523.25, 659.25, 1046.5] },
            ]
          : [
              { delayMs: 0, freqs: [659.25, 880.0] },
              { delayMs: 420, freqs: [783.99, 1046.5] },
              { delayMs: 860, freqs: [880.0, 1174.66] },
              { delayMs: 1450, freqs: [880.0, 1318.51] },
            ];

      pattern.forEach((step) => {
        const timerId = window.setTimeout(() => {
          const now = ctx.currentTime;
          step.freqs.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = idx === 0 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(freq, now);

            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(0.32, now + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.65);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.68);
          });
        }, step.delayMs);

        this.activeAlertTimers.push(timerId);
      });
    } catch {
      // Fallback safely if audio blocked
    }
  }
}

export const soundEngine = new StudySoundEngine();
