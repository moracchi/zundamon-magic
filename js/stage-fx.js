/**
 * 舞台演出エフェクトエンジン（HTML5 Canvas）
 * - 浮かび上がる金色の魔法の星屑（常時）
 * - 読心中の神秘的な回転魔法陣＆パルスリング
 * - 「ハズしたフリ→大逆転」時の炎と光のバースト変身エフェクト
 * - 的中フィナーレの豪華な紙吹雪＆キラキラ演出
 * - 音声ボリューム連動オーラ（AnalyserNodeからリアルタイム連動）
 */

export class StageFX {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.stardust = [];
    this.bursts = [];
    this.confetti = [];
    this.pulses = [];

    this.magicCircleAlpha = 0;
    this.magicCircleTargetAlpha = 0;
    this.magicCircleAngle = 0;
    this.auraColor = '#fbbf24'; // gold default
    this.voiceLevel = 0; // 0..1
    this.spotlightMood = 'warm'; // 'warm' | 'mystic' | 'dark' | 'panic' | 'finale'

    this._resize = this.resize.bind(this);
    window.addEventListener('resize', this._resize);
    this.resize();
    this.initStardust();

    this.lastTime = performance.now();
    this.running = true;
    this.loop(this.lastTime);
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect() || {
      width: window.innerWidth,
      height: window.innerHeight,
    };
    this.width = Math.max(320, rect.width);
    this.height = Math.max(320, rect.height);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  initStardust() {
    this.stardust = [];
    const count = 48;
    for (let i = 0; i < count; i++) {
      this.stardust.push(this.createDust(true));
    }
  }

  createDust(randomY = false) {
    return {
      x: Math.random() * this.width,
      y: randomY ? Math.random() * this.height : this.height + 10,
      r: 1.0 + Math.random() * 2.4,
      vx: (Math.random() - 0.5) * 14,
      vy: -(10 + Math.random() * 22),
      alpha: 0.25 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
      twinkleSpeed: 1.5 + Math.random() * 3.0,
    };
  }

  setAuraTheme(theme) {
    const map = {
      warm: '#fb923c',
      cool: '#60a5fa',
      mono: '#e2e8f0',
      gold: '#fbbf24',
      emerald: '#4ade80',
    };
    this.auraColor = map[theme] || '#fbbf24';
  }

  setMagicCircle(visible) {
    this.magicCircleTargetAlpha = visible ? 0.72 : 0;
  }

  setMood(mood) {
    this.spotlightMood = mood;
  }

  setVoiceLevel(level) {
    this.voiceLevel = Math.max(0, Math.min(1, level));
  }

  /**
   * 心の鼓動・光の波紋リングを放つ
   */
  triggerPulse(color = null) {
    this.pulses.push({
      x: this.width * 0.5,
      y: this.height * 0.46,
      r: 30,
      maxR: Math.max(this.width, this.height) * 0.55,
      alpha: 0.75,
      color: color || this.auraColor,
      speed: 260,
    });
  }

  /**
   * 魔法の光のバースト（カード出現・ひらめき・大逆転変身時）
   */
  triggerBurst(xRatio = 0.5, yRatio = 0.5, count = 42, colors = null) {
    const cx = this.width * xRatio;
    const cy = this.height * yRatio;
    const palette = colors || ['#fde68a', '#fbbf24', '#4ade80', '#ffffff', this.auraColor];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = 90 + Math.random() * 320;
      this.bursts.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        r: 2 + Math.random() * 4.5,
        life: 0.7 + Math.random() * 0.7,
        maxLife: 1.4,
        color: palette[Math.floor(Math.random() * palette.length)],
        star: Math.random() > 0.45,
        rot: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * フィナーレ用の豪華な紙吹雪
   */
  triggerConfetti(amount = 110) {
    const palette = ['#fbbf24', '#4ade80', '#f43f5e', '#60a5fa', '#e879f9', '#fef08a', '#ffffff'];
    for (let i = 0; i < amount; i++) {
      this.confetti.push({
        x: Math.random() * this.width,
        y: -20 - Math.random() * (this.height * 0.45),
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 6,
        vx: (Math.random() - 0.5) * 90,
        vy: 110 + Math.random() * 170,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        sway: Math.random() * Math.PI * 2,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 1,
      });
    }
  }

  drawStar(ctx, x, y, r, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.lineTo(Math.cos(a) * r * 1.9, Math.sin(a) * r * 1.9);
      ctx.lineTo(Math.cos(a + Math.PI / 4) * r * 0.55, Math.sin(a + Math.PI / 4) * r * 0.55);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawMagicCircle(ctx, dt) {
    this.magicCircleAlpha += (this.magicCircleTargetAlpha - this.magicCircleAlpha) * Math.min(1, dt * 3.5);
    if (this.magicCircleAlpha < 0.01) return;

    this.magicCircleAngle += dt * 0.42;
    const cx = this.width * 0.5;
    const cy = this.height * 0.46;
    const baseR = Math.min(this.width, this.height) * 0.30 * (1 + this.voiceLevel * 0.06);

    ctx.save();
    ctx.globalAlpha = this.magicCircleAlpha;
    ctx.translate(cx, cy);
    ctx.strokeStyle = this.auraColor;
    ctx.shadowColor = this.auraColor;
    ctx.shadowBlur = 18;

    // 外輪
    ctx.save();
    ctx.rotate(this.magicCircleAngle);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, baseR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 7芒星（7枚の魔導カードを象徴）
    ctx.beginPath();
    const points = 7;
    for (let i = 0; i <= points; i++) {
      const idx = (i * 3) % points;
      const a = (idx * Math.PI * 2) / points - Math.PI / 2;
      const px = Math.cos(a) * baseR * 0.85;
      const py = Math.sin(a) * baseR * 0.85;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // 逆回転する内輪
    ctx.save();
    ctx.rotate(-this.magicCircleAngle * 1.35);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.52, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      ctx.fillStyle = this.auraColor;
      this.drawStar(ctx, Math.cos(a) * baseR * 0.94, Math.sin(a) * baseR * 0.94, 3.2, a);
    }
    ctx.restore();

    ctx.restore();
  }

  loop(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. 魔法陣
    this.drawMagicCircle(ctx, dt);

    // 2. 波紋パルス
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i];
      p.r += p.speed * dt;
      p.alpha = Math.max(0, 0.75 * (1 - p.r / p.maxR));
      if (p.alpha <= 0.01) {
        this.pulses.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = p.alpha;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. 常時星屑
    const dustColor =
      this.spotlightMood === 'mystic'
        ? '#93c5fd'
        : this.spotlightMood === 'panic'
        ? '#cbd5e1'
        : '#fde68a';
    for (let i = 0; i < this.stardust.length; i++) {
      const d = this.stardust[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt * (1 + this.voiceLevel * 0.8);
      d.phase += d.twinkleSpeed * dt;
      if (d.y < -10 || d.x < -10 || d.x > this.width + 10) {
        this.stardust[i] = this.createDust(false);
        continue;
      }
      const tw = 0.45 + 0.55 * Math.sin(d.phase);
      ctx.save();
      ctx.globalAlpha = d.alpha * tw;
      ctx.fillStyle = dustColor;
      ctx.shadowColor = dustColor;
      ctx.shadowBlur = 8;
      this.drawStar(ctx, d.x, d.y, d.r, d.phase * 0.3);
      ctx.restore();
    }

    // 4. バースト粒子
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.bursts.splice(i, 1);
        continue;
      }
      b.vx *= Math.pow(0.28, dt);
      b.vy = b.vy * Math.pow(0.32, dt) + 85 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += dt * 4;
      const a = Math.min(1, b.life / 0.45);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 10;
      if (b.star) {
        this.drawStar(ctx, b.x, b.y, b.r, b.rot);
      } else {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. 紙吹雪
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.sway += dt * 4;
      c.x += (c.vx + Math.sin(c.sway) * 45) * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
      if (c.y > this.height + 30) {
        this.confetti.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.scale(1, Math.cos(c.sway * 1.4));
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}
