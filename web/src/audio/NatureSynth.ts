/**
 * 純原生 Web Audio API 程序化台灣高山自然音效引擎（零外部音檔依賴）：
 * - 隨海拔高度動態變化的高山風聲（帶通濾波噪訊）
 * - 台灣五色鳥標誌性木魚聲（「嘓、嘓、嘓」低頻脈衝）
 * - 高山飛羽清脆鳥鳴（帝雉 / 金翼白眉）
 * - 山澗兩棲蛙鳴（莫氏樹蛙清亮合聲 / 斯文豪氏赤蛙鳥鳴般「啾！」）
 * - 拾取石印與凝印共鳴的溫潤五聲（宮商角徵羽）鐘磬泛音
 */
export class NatureSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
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
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;
    this.masterGain.connect(this.ctx.destination);

    this.setupMountainWind();
    this.started = true;
  }

  private setupMountainWind(): void {
    if (!this.ctx || !this.masterGain) return;

    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate * 4, sampleRate);
    const data = buffer.getChannelData(0);
    // 簡易粉紅噪訊平滑濾波，營造柔和山風底噪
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

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = buffer;
    noiseSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 1.6;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.14;

    noiseSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    noiseSrc.start();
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

  /** 依海拔高度 (0~1) 動態調變山風呼嘯頻率與音量，並於林帶間偶發觸發五色鳥/鳥鳴/蛙鳴 */
  update(elapsed: number, altitudeRatio: number): void {
    if (!this.started || !this.ctx || !this.windFilter || !this.windGain || this.muted) return;

    const now = this.ctx.currentTime;
    const gust = Math.sin(elapsed * 0.42) * 0.5 + 0.5;
    const freq = 240 + altitudeRatio * 540 + gust * 180;
    const vol = 0.08 + altitudeRatio * 0.18 + gust * 0.05;
    this.windFilter.frequency.setTargetAtTime(freq, now, 0.25);
    this.windGain.gain.setTargetAtTime(vol, now, 0.25);

    if (elapsed >= this.nextAmbientCallAt) {
      this.nextAmbientCallAt = elapsed + 6.5 + Math.random() * 7.5;
      if (altitudeRatio < 0.52) {
        if (Math.random() < 0.55) {
          this.playBarbetCall();
        } else {
          this.playMountainFrogCall();
        }
      } else if (altitudeRatio < 0.85) {
        this.playAlpineBirdCall();
      }
    }
  }

  /** 台灣五色鳥木魚聲：「嘓、嘓、嘓、嘓」 */
  playBarbetCall(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const baseTime = this.ctx.currentTime + 0.05;
    const notes = 5;
    for (let i = 0; i < notes; i += 1) {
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

  /** 玉山高山飛羽清脆鳴唱（金翼白眉 / 帝雉） */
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

  /** 山澗兩棲蛙鳴（斯文豪氏赤蛙鳥鳴般「啾！」或莫氏樹蛙清亮合鳴） */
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

  /** 拾取立體注音石印時的清脆玉石泛音 */
  playRunePickup(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [587.33, 880.0]; // D5 -> A5 五聲清音
    freqs.forEach((f, idx) => {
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

  /** 凝印共鳴成功時的溫潤五聲音階和弦（依共鳴類型附帶生態彩蛋音） */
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

  /** 音韻未合時的輕微木石低沉提示音 */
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
