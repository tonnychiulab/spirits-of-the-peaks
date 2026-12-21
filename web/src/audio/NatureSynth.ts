/**
 * 純原生 Web Audio API 程序化台灣高山自然音效引擎（零外部音檔）：
 * - 隨海拔高度動態變化的高山風聲（帶通濾波噪訊）
 * - 太魯閣立霧溪雄偉奔騰溪流聲（隨距離峽谷河床動態衰減）
 * - 復古山林檔車溫潤低頻單缸引擎聲（僅於騎車模式啟動，隨車速變化音調）
 * - 台灣五色鳥木魚聲、高山飛羽清脆鳥鳴、山澗莫氏樹蛙/斯文豪氏赤蛙蛙鳴
 * - 拾取石印與凝印共鳴的溫潤五聲（宮商角徵羽）鐘磬泛音
 */
export class NatureSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;
  private started = false;
  private nextAmbientCallAt = 3.5;

  unlock(): void {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;
    this.masterGain.connect(this.ctx.destination);

    this.setupMountainWindAndRiver();
    this.setupMotorcycleEngine();
    this.started = true;
  }

  private setupMountainWindAndRiver(): void {
    if (!this.ctx || !this.masterGain) return;

    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate * 4, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 0.7;
    }

    // 1. 高山風聲
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 1.6;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.14;

    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    // 2. 太魯閣立霧溪奔騰溪流聲（低通濾波營造雄偉水瀑共振）
    const riverSrc = this.ctx.createBufferSource();
    riverSrc.buffer = buffer;
    riverSrc.loop = true;

    const riverFilter = this.ctx.createBiquadFilter();
    riverFilter.type = 'lowpass';
    riverFilter.frequency.value = 780;

    this.riverGain = this.ctx.createGain();
    this.riverGain.gain.value = 0.0;

    riverSrc.connect(riverFilter);
    riverFilter.connect(this.riverGain);
    this.riverGain.connect(this.masterGain);
    riverSrc.start();
  }

  private setupMotorcycleEngine(): void {
    if (!this.ctx || !this.masterGain) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 54;

    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 175;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.08);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * 依海拔高度、立霧溪靠近程度與騎車速度動態混音高山風聲、溪水聲與復古檔車引擎聲。
   */
  update(
    elapsed: number,
    altitudeRatio: number,
    riverProximity = 0,
    isMotorcycle = false,
    speed = 0,
  ): void {
    if (!this.started || !this.ctx || !this.windFilter || !this.windGain || this.muted) return;

    const now = this.ctx.currentTime;
    const gust = Math.sin(elapsed * 0.42) * 0.5 + 0.5;
    const speedBoost = isMotorcycle ? Math.min(1, speed / 35) : 0;

    // 高山風聲隨海拔與騎乘迎風速度動態放大
    const freq = 230 + altitudeRatio * 520 + speedBoost * 280 + gust * 160;
    const vol = 0.07 + altitudeRatio * 0.16 + speedBoost * 0.1 + gust * 0.04;
    this.windFilter.frequency.setTargetAtTime(freq, now, 0.2);
    this.windGain.gain.setTargetAtTime(vol, now, 0.2);

    // 太魯閣立霧溪奔騰水聲
    if (this.riverGain) {
      const targetRiverVol = Math.max(0, Math.min(1, riverProximity)) * 0.22;
      this.riverGain.gain.setTargetAtTime(targetRiverVol, now, 0.25);
    }

    // 復古山林檔車溫潤低頻引擎聲
    if (this.engineOsc && this.engineGain) {
      if (isMotorcycle) {
        const rpmFreq = 48 + Math.min(44, speed) * 2.05;
        const rpmGain = 0.032 + Math.min(1, speed / 32) * 0.045;
        this.engineOsc.frequency.setTargetAtTime(rpmFreq, now, 0.12);
        this.engineGain.gain.setTargetAtTime(rpmGain, now, 0.12);
      } else {
        this.engineGain.gain.setTargetAtTime(0.0, now, 0.12);
      }
    }

    if (elapsed >= this.nextAmbientCallAt) {
      this.nextAmbientCallAt = elapsed + 6.5 + Math.random() * 7.5;
      if (riverProximity > 0.25 || altitudeRatio < 0.45) {
        if (Math.random() < 0.55) {
          this.playMountainFrogCall();
        } else {
          this.playBarbetCall();
        }
      } else if (altitudeRatio < 0.85) {
        this.playAlpineBirdCall();
      }
    }
  }

  playBarbetCall(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const baseTime = this.ctx.currentTime + 0.05;
    for (let i = 0; i < 5; i += 1) {
      const t = baseTime + i * 0.17;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, t);
      osc.frequency.exponentialRampToValueAtTime(510, t + 0.09);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.14);
    }
  }

  playAlpineBirdCall(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const baseTime = this.ctx.currentTime + 0.05;
    const pitches = [2150, 2680, 2420];
    pitches.forEach((p, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = baseTime + idx * 0.22;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p, t);
      osc.frequency.exponentialRampToValueAtTime(p * 1.18, t + 0.11);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.055, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  playMountainFrogCall(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const baseTime = this.ctx.currentTime + 0.04;
    for (let i = 0; i < 2; i += 1) {
      const t = baseTime + i * 0.32;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1450, t);
      osc.frequency.exponentialRampToValueAtTime(2280, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(1620, t + 0.13);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }

  playRunePickup(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 880.0].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  playResonanceChord(actionCode: string): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord =
      actionCode === 'AWAKEN_JADE_PEAK'
        ? [293.66, 440.0, 587.33, 659.25, 880.0, 1174.66]
        : [329.63, 440.0, 587.33, 783.99];

    chord.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 1.7);
    });

    if (actionCode.includes('FROG') || actionCode.includes('SALAMANDER')) {
      setTimeout(() => this.playMountainFrogCall(), 450);
    } else if (actionCode.includes('BARBET')) {
      setTimeout(() => this.playBarbetCall(), 450);
    } else if (actionCode.includes('BIRD')) {
      setTimeout(() => this.playAlpineBirdCall(), 450);
    }
  }

  playInvalidTone(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.linearRampToValueAtTime(165, now + 0.18);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}
