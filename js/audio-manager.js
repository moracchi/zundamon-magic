/**
 * 音響マネージャー（VOICEVOXずんだもん音声 + Web Audio API 劇場BGM・効果音）
 *
 * - VOICEVOXで事前生成されたMP3を AudioContext でデコード＆キャッシュ再生（低遅延・正確な「間」制御）
 * - AnalyserNode で声のエネルギーをリアルタイム計測し、立ち絵の動き・魔法陣の脈動と同期
 * - ずんだもん発話中はBGMを自動でダッキング（音量低下）し、声の聞き取りやすさを確保
 * - 著作権クリア＆超軽量なプロシージャル劇場BGM＆手品効果音（ドラムロール・拍手・鼓動・ズコー等）
 */

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.voiceGain = null;
    this.bgmGain = null;
    this.seGain = null;
    this.analyser = null;
    this.freqData = null;

    this.bufferCache = new Map();
    this.currentVoiceSource = null;
    this.currentVoiceResolve = null;

    this.muted = false;
    this.bgmEnabled = true;
    this.voiceVolume = 1.0;
    this.bgmVolume = 0.24;
    this.seVolume = 0.55;

    this.bgmMood = 'idle'; // 'idle' | 'warm' | 'mystic' | 'dark' | 'panic' | 'finale'
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.isSpeaking = false;
  }

  /**
   * 最初のユーザー操作（開演ボタン等）でAudioContextを解放
   */
  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);

      this.voiceGain = this.ctx.createGain();
      this.voiceGain.gain.value = this.voiceVolume;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.72;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.voiceGain.connect(this.analyser);
      this.analyser.connect(this.masterGain);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmEnabled ? this.bgmVolume : 0;
      this.bgmGain.connect(this.masterGain);

      this.seGain = this.ctx.createGain();
      this.seGain.gain.value = this.seVolume;
      this.seGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.04);
    }
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = enabled;
    this._updateBgmGain();
  }

  _updateBgmGain() {
    if (!this.bgmGain || !this.ctx) return;
    if (!this.bgmEnabled || this.bgmMood === 'panic' || this.bgmMood === 'idle') {
      this.bgmGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.18);
      return;
    }
    const duckFactor = this.isSpeaking ? 0.45 : 1.0;
    const moodFactor = this.bgmMood === 'dark' ? 0.55 : this.bgmMood === 'mystic' ? 0.72 : 1.0;
    this.bgmGain.gain.setTargetAtTime(this.bgmVolume * duckFactor * moodFactor, this.ctx.currentTime, 0.18);
  }

  /**
   * 現在の音声出力レベル (0..1) を取得（リップシンク・オーラ連動用）
   */
  getVoiceLevel() {
    if (!this.analyser || !this.isSpeaking || this.muted) return 0;
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    const len = Math.min(36, this.freqData.length);
    for (let i = 2; i < len; i++) {
      sum += this.freqData[i];
    }
    return Math.min(1, sum / (len * 115));
  }

  async preload(urls) {
    this.unlock();
    const tasks = urls.map((u) => this._loadBuffer(u).catch(() => null));
    await Promise.all(tasks);
  }

  async _loadBuffer(url) {
    if (this.bufferCache.has(url)) {
      return this.bufferCache.get(url);
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
    const arr = await res.arrayBuffer();
    const buf = await this.ctx.decodeAudioData(arr);
    this.bufferCache.set(url, buf);
    return buf;
  }

  stopVoice() {
    if (this.currentVoiceSource) {
      try {
        this.currentVoiceSource.onended = null;
        this.currentVoiceSource.stop();
      } catch (_) {
        // ignore
      }
      this.currentVoiceSource = null;
    }
    if (this.currentVoiceResolve) {
      const r = this.currentVoiceResolve;
      this.currentVoiceResolve = null;
      r(false);
    }
    this.isSpeaking = false;
    this._updateBgmGain();
  }

  /**
   * VOICEVOX音声ファイルを再生し、再生終了までPromiseで待つ
   */
  async playVoice(url) {
    this.unlock();
    this.stopVoice();

    let buf;
    try {
      buf = await this._loadBuffer(url);
    } catch (err) {
      console.warn('[Audio] Failed to load voice:', url, err);
      // 音声がロードできない場合も進行を止めない
      await new Promise((r) => setTimeout(r, 1400));
      return false;
    }

    return new Promise((resolve) => {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.voiceGain);

      this.currentVoiceSource = src;
      this.currentVoiceResolve = resolve;
      this.isSpeaking = true;
      this._updateBgmGain();

      src.onended = () => {
        if (this.currentVoiceSource === src) {
          this.currentVoiceSource = null;
          this.currentVoiceResolve = null;
          this.isSpeaking = false;
          this._updateBgmGain();
        }
        resolve(true);
      };

      try {
        src.start(0);
      } catch (_) {
        this.isSpeaking = false;
        this._updateBgmGain();
        resolve(false);
      }
    });
  }

  // =========================================================
  // プロシージャル劇場BGM（神秘的なマジック・ワルツ）
  // =========================================================

  setBgmMood(mood) {
    if (this.bgmMood === mood) return;
    this.bgmMood = mood;
    this._updateBgmGain();

    if (mood === 'idle' || mood === 'panic') {
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      return;
    }

    if (!this.bgmTimer) {
      this.bgmStep = 0;
      // 3/4拍子ワルツ テンポ感：1ステップ 430ms
      this.bgmTimer = setInterval(() => this._bgmTick(), 430);
    }
  }

  _bgmTick() {
    if (!this.ctx || !this.bgmEnabled || this.muted) return;
    if (this.bgmMood === 'idle' || this.bgmMood === 'panic') return;

    const now = this.ctx.currentTime;
    const step = this.bgmStep++;

    // 4小節×3拍 = 12拍ループ
    const bar = Math.floor(step / 3) % 4;
    const beat = step % 3;

    if (this.bgmMood === 'dark') {
      // クライマックス集中：低い神秘ドローン
      if (beat === 0) {
        this._tone(110, now, 1.25, 'sine', 0.28, this.bgmGain);
        this._tone(164.81, now, 1.1, 'triangle', 0.10, this.bgmGain);
      }
      return;
    }

    if (this.bgmMood === 'finale') {
      // 華やかなメジャーワルツ (C - G - Am - F)
      const roots = [130.81, 196.0, 220.0, 174.61];
      const chords = [
        [261.63, 329.63, 392.0],
        [246.94, 293.66, 392.0],
        [261.63, 329.63, 440.0],
        [261.63, 349.23, 440.0],
      ];
      const mel = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 440.0, 523.25, 698.46, 659.25, 587.33];
      if (beat === 0) {
        this._tone(roots[bar], now, 0.42, 'triangle', 0.28, this.bgmGain);
      } else {
        chords[bar].forEach((f) => this._tone(f, now, 0.26, 'sine', 0.08, this.bgmGain));
      }
      this._tone(mel[step % mel.length], now, 0.36, 'triangle', 0.14, this.bgmGain);
      return;
    }

    // warm / mystic: ミステリアス・マジックワルツ (Am - Dm - E7 - Am)
    const roots = [110.0, 146.83, 164.81, 110.0];
    const chords = [
      [220.0, 261.63, 329.63],
      [220.0, 293.66, 349.23],
      [207.65, 246.94, 329.63],
      [220.0, 261.63, 329.63],
    ];
    const melody = [
      440.0, 523.25, 659.25,
      587.33, 523.25, 440.0,
      493.88, 659.25, 415.30,
      440.0, 329.63, 523.25,
    ];

    if (this.bgmMood === 'mystic') {
      // 高音のチェレスタ風オルゴールのみ
      if (beat === 0) {
        this._tone(roots[bar], now, 1.15, 'sine', 0.16, this.bgmGain);
      }
      if (step % 2 === 0) {
        this._tone(melody[step % melody.length] * 2, now, 0.65, 'sine', 0.07, this.bgmGain);
      }
      return;
    }

    // warm (通常劇場ワルツ)
    if (beat === 0) {
      this._tone(roots[bar], now, 0.40, 'triangle', 0.25, this.bgmGain);
    } else {
      chords[bar].forEach((f) => this._tone(f, now, 0.24, 'sine', 0.075, this.bgmGain));
    }
    this._tone(melody[step % melody.length], now, 0.34, 'sine', 0.11, this.bgmGain);
  }

  _tone(freq, startTime, duration, type, volume, dest) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  // =========================================================
  // 手品＆劇場効果音（SE）
  // =========================================================

  playClick() {
    this.unlock();
    const now = this.ctx.currentTime;
    this._tone(680, now, 0.07, 'sine', 0.22, this.seGain);
    this._tone(1020, now + 0.02, 0.08, 'triangle', 0.14, this.seGain);
  }

  playCardFlip() {
    this.unlock();
    const now = this.ctx.currentTime;
    // シュッ！という紙の擦過音（ハイパスノイズ）
    const len = Math.floor(this.ctx.sampleRate * 0.14);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.12);
    filter.Q.value = 1.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.seGain);
    noise.start(now);
  }

  playSparkle() {
    this.unlock();
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, idx) => {
      this._tone(f, now + idx * 0.055, 0.45, 'sine', 0.16, this.seGain);
    });
  }

  playHeartbeat() {
    this.unlock();
    const now = this.ctx.currentTime;
    // ドクン（2連低音）
    [0, 0.22].forEach((offset, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 78 : 66, now + offset);
      osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.18);
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.55 : 0.42, now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.22);
      osc.connect(g);
      g.connect(this.seGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.24);
    });
  }

  playEureka() {
    this.unlock();
    const now = this.ctx.currentTime;
    this._tone(880, now, 0.12, 'triangle', 0.26, this.seGain);
    this._tone(1318.5, now + 0.09, 0.42, 'sine', 0.30, this.seGain);
    this._tone(1760, now + 0.14, 0.50, 'sine', 0.18, this.seGain);
  }

  playDrumroll(durationMs = 1500) {
    this.unlock();
    const now = this.ctx.currentTime;
    const durSec = durationMs / 1000;
    const hits = Math.max(12, Math.floor(durSec * 22));

    for (let i = 0; i < hits; i++) {
      const t = now + (i / hits) * durSec;
      const progress = i / hits;
      const vol = 0.08 + progress * 0.34;
      const len = Math.floor(this.ctx.sampleRate * 0.045);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < len; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (len * 0.35));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900 + progress * 600;
      bp.Q.value = 1.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.seGain);
      src.start(t);
    }

    // 締めのシンバル・ジャン！
    this._tone(196, now + durSec, 0.35, 'triangle', 0.30, this.seGain);
  }

  playFail() {
    this.unlock();
    const now = this.ctx.currentTime;
    // コミカルなズコー音（下降トロンボーン風）
    const notes = [
      { f1: 311.13, f2: 293.66, t: 0.0, d: 0.24 },
      { f1: 293.66, f2: 277.18, t: 0.26, d: 0.24 },
      { f1: 277.18, f2: 207.65, t: 0.52, d: 0.60 },
    ];
    notes.forEach(({ f1, f2, t, d }) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f1, now + t);
      osc.frequency.exponentialRampToValueAtTime(f2, now + t + d);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;

      g.gain.setValueAtTime(0.001, now + t);
      g.gain.linearRampToValueAtTime(0.22, now + t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + d);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.seGain);
      osc.start(now + t);
      osc.stop(now + t + d + 0.02);
    });
  }

  playMagicTransform() {
    this.unlock();
    const now = this.ctx.currentTime;
    // 神秘上昇スウィープ + 魔法の爆発キラッ！
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(1760, now + 0.55);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(g);
    g.connect(this.seGain);
    osc.start(now);
    osc.stop(now + 0.65);

    this.playSparkle();
  }

  playFanfare() {
    this.unlock();
    const now = this.ctx.currentTime;
    // ジャジャジャジャーン！！（Cメジャー華やかファンファーレ）
    const hits = [
      { t: 0.0, d: 0.14, freqs: [523.25, 659.25] },
      { t: 0.16, d: 0.14, freqs: [523.25, 659.25] },
      { t: 0.32, d: 0.14, freqs: [523.25, 783.99] },
      { t: 0.48, d: 0.95, freqs: [523.25, 659.25, 783.99, 1046.5] },
    ];
    hits.forEach(({ t, d, freqs }) => {
      freqs.forEach((f) => {
        this._tone(f, now + t, d, 'triangle', 0.18, this.seGain);
        this._tone(f * 0.5, now + t, d, 'sine', 0.12, this.seGain);
      });
    });
    setTimeout(() => this.playSparkle(), 360);
  }

  playApplause(durationMs = 2400) {
    this.unlock();
    const now = this.ctx.currentTime;
    const durSec = durationMs / 1000;
    // 多数の小さな拍手パルスをランダム時刻に重ねて自然な拍手喝采を作る
    const claps = 65;
    for (let i = 0; i < claps; i++) {
      const t = now + Math.random() * (durSec - 0.15);
      const env = Math.sin((t - now) / durSec * Math.PI);
      const len = Math.floor(this.ctx.sampleRate * 0.055);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let j = 0; j < len; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (len * 0.25));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1100 + Math.random() * 1400;
      bp.Q.value = 1.4;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime((0.06 + Math.random() * 0.09) * Math.max(0.25, env), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.seGain);
      src.start(t);
    }
  }
}
