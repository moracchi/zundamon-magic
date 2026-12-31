/**
 * マジシャン・ずんだもんの読心マジックショー メインコントローラー
 *
 * 5幕構成の劇場演出・手品の「間」制御・反応時間コールドリーディング・
 * 心理フェイク・ハズしたフリからの大逆転演出・見落とし救済を統合制御する。
 */

import { MagicEngine } from './magic-engine.js';
import { AudioManager } from './audio-manager.js';
import { StageFX } from './stage-fx.js';
import { LINES, STYLE_LABELS, formatNumId } from './scenario.js';

class CancelledError extends Error {
  constructor() {
    super('Show sequence cancelled');
  }
}

const SPRITE_PATHS = {
  confident: './assets/images/zunda_confident.png',
  mysterious: './assets/images/zunda_mysterious.png',
  thinking: './assets/images/zunda_thinking.png',
  eureka: './assets/images/zunda_eureka.png',
  panic: './assets/images/zunda_panic.png',
  smug: './assets/images/zunda_smug.png',
};

class MagicShowApp {
  constructor() {
    this.engine = new MagicEngine();
    this.audio = new AudioManager();
    this.fx = new StageFX(document.getElementById('fx-canvas'));

    this.showToken = 0;
    this.showMode = 'twist'; // 'twist' (ハズしたフリ大逆転) | 'direct' (クール直球)
    this.tempo = 'dramatic'; // 'dramatic' (1.0) | 'brisk' (0.55)
    this.isFirstPlay = true;

    // 反応速度リアクションの交互インデックス
    this.reactCounters = { fast: 0, mid: 0, slow: 0 };

    // DOM参照
    this.el = {
      theater: document.getElementById('theater'),
      curtain: document.getElementById('curtain-overlay'),
      stageMain: document.getElementById('stage-main'),
      sprite: document.getElementById('zunda-sprite'),
      charWrap: document.getElementById('character-wrap'),
      charAura: document.getElementById('character-aura'),
      ritualIndicator: document.getElementById('ritual-indicator'),
      magicPanel: document.getElementById('magic-panel'),
      centerCtaWrap: document.getElementById('center-cta-wrap'),

      // ヘッダー＆進行ドット
      progDots: Array.from(document.querySelectorAll('.prog-dot')),
      btnOpenShow: document.getElementById('btn-open-show'),
      btnTempo: document.getElementById('btn-tempo'),
      btnBgm: document.getElementById('btn-bgm'),
      btnMute: document.getElementById('btn-mute'),
      btnRestartTop: document.getElementById('btn-restart-top'),
      btnThinkDone: document.getElementById('btn-think-done'),

      // 各パネルビュー
      viewArcana: document.getElementById('view-arcana'),
      viewColorFake: document.getElementById('view-color-fake'),
      viewReveal: document.getElementById('view-reveal'),
      viewRecover: document.getElementById('view-recover'),

      // アルカナカード要素
      arcanaInner: document.getElementById('arcana-card-inner'),
      arcanaIcon: document.getElementById('arcana-icon'),
      arcanaEn: document.getElementById('arcana-en'),
      arcanaName: document.getElementById('arcana-name'),
      arcanaStepBadge: document.getElementById('arcana-step-badge'),
      arcanaBands: document.getElementById('arcana-bands'),
      btnAnsYes: document.getElementById('btn-ans-yes'),
      btnAnsNo: document.getElementById('btn-ans-no'),

      // クライマックス予言カード要素
      prophecyCard: document.getElementById('prophecy-card'),
      prophecyFront: document.getElementById('prophecy-front'),
      prophecyCornerTl: document.getElementById('prophecy-corner-tl'),
      prophecyCornerBr: document.getElementById('prophecy-corner-br'),
      prophecyLabel: document.getElementById('prophecy-label'),
      prophecyNumber: document.getElementById('prophecy-number'),
      prophecyFooter: document.getElementById('prophecy-footer'),
      prophecyFlash: document.getElementById('prophecy-flash'),
      fakeReactionActions: document.getElementById('fake-reaction-actions'),
      finaleActions: document.getElementById('finale-actions'),
      btnFakeWrong: document.getElementById('btn-fake-wrong'),
      btnFakeRight: document.getElementById('btn-fake-right'),
      btnApplause: document.getElementById('btn-applause'),
      btnReplay: document.getElementById('btn-replay'),
      btnSecret: document.getElementById('btn-secret'),
      btnToggleMode: document.getElementById('btn-toggle-mode'),

      // 救済ビュー
      recoverGrid: document.getElementById('recover-grid'),
      btnRecoverNone: document.getElementById('btn-recover-none'),

      // セリフ字幕
      styleBadge: document.getElementById('style-badge'),
      voiceWave: document.getElementById('voice-wave'),
      dialogueText: document.getElementById('dialogue-text'),
    };

    this.currentSpriteKey = 'confident';
    this.typingTimer = null;

    this.bindEvents();
    this.preloadSprites();
    this.startVoiceVisualLoop();
  }

  preloadSprites() {
    Object.values(SPRITE_PATHS).forEach((src) => {
      const img = new Image();
      img.src = src;
    });
  }

  bindEvents() {
    // タイトル画面：開演ボタン
    this.el.btnOpenShow.addEventListener('click', () => {
      const checked = document.querySelector('input[name="show-mode"]:checked');
      if (checked) this.showMode = checked.value;
      this.updateModeButtonText();

      this.audio.unlock();
      this.audio.playSparkle();
      this.el.curtain.classList.add('opened');
      setTimeout(() => {
        this.el.curtain.classList.add('hidden');
      }, 1300);

      this.startShow(true);
    });

    // ヘッダー操作
    this.el.btnTempo.addEventListener('click', () => {
      this.audio.playClick();
      this.tempo = this.tempo === 'dramatic' ? 'brisk' : 'dramatic';
      this.el.btnTempo.textContent = this.tempo === 'dramatic' ? '⏱ 間：じっくり' : '⏱ 間：テンポよく';
    });

    this.el.btnBgm.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      const next = !this.audio.bgmEnabled;
      this.audio.setBgmEnabled(next);
      this.el.btnBgm.textContent = next ? '🎵 BGM: ON' : '🎵 BGM: OFF';
      this.el.btnBgm.classList.toggle('off', !next);
    });

    this.el.btnMute.addEventListener('click', () => {
      this.audio.unlock();
      const next = !this.audio.muted;
      this.audio.setMuted(next);
      this.el.btnMute.textContent = next ? '🔇 音声: OFF' : '🔊 音声: ON';
      this.el.btnMute.classList.toggle('off', next);
    });

    this.el.btnRestartTop.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playClick();
      this.startShow(false);
    });

    // モード切替（フィナーレ画面）
    this.el.btnToggleMode.addEventListener('click', () => {
      this.audio.playClick();
      this.showMode = this.showMode === 'twist' ? 'direct' : 'twist';
      this.updateModeButtonText();
    });

    // 拍手ボタン・タネ明かしボタン・リプレイボタン
    this.el.btnApplause.addEventListener('click', async () => {
      const token = this.showToken;
      this.el.btnApplause.disabled = true;
      this.audio.playApplause(2600);
      this.fx.triggerConfetti(95);
      this.fx.triggerBurst(0.5, 0.42, 36);
      try {
        await this.speakLine('finale_applause', token);
      } catch (e) {
        if (!(e instanceof CancelledError)) console.error(e);
      } finally {
        if (token === this.showToken) this.el.btnApplause.disabled = false;
      }
    });

    this.el.btnSecret.addEventListener('click', async () => {
      const token = this.showToken;
      this.el.btnSecret.disabled = true;
      this.audio.playClick();
      try {
        await this.speakLine('finale_secret', token);
      } catch (e) {
        if (!(e instanceof CancelledError)) console.error(e);
      } finally {
        if (token === this.showToken) this.el.btnSecret.disabled = false;
      }
    });

    this.el.btnReplay.addEventListener('click', () => {
      this.audio.playSparkle();
      this.startShow(false);
    });

    this.el.btnRecoverNone.addEventListener('click', () => {
      this.audio.playClick();
      this.startShow(false);
    });
  }

  updateModeButtonText() {
    this.el.btnToggleMode.textContent =
      this.showMode === 'twist'
        ? '次回演出：🎭 ドラマチック逆転モード（クリックで切替）'
        : '次回演出：🔮 クール直球メンタリズム（クリックで切替）';
  }

  /**
   * 声のボリュームに連動した立ち絵リップシンク風揺れ＆オーラ脈動
   */
  startVoiceVisualLoop() {
    const tick = () => {
      const level = this.audio.getVoiceLevel();
      this.fx.setVoiceLevel(level);

      if (this.audio.isSpeaking && level > 0.03) {
        const lift = -(level * 8.5);
        const scaleY = 1 + level * 0.022;
        const scaleX = 1 - level * 0.01;
        this.el.sprite.style.transform = `translateY(${lift.toFixed(1)}px) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
        this.el.charAura.style.transform = `translateX(-50%) scale(${(1 + level * 0.25).toFixed(3)})`;
        this.el.charAura.style.opacity = String(0.55 + level * 0.45);
      } else {
        this.el.sprite.style.transform = 'translateY(0px) scale(1, 1)';
        this.el.charAura.style.transform = 'translateX(-50%) scale(1)';
        this.el.charAura.style.opacity = '0.5';
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // =========================================================
  // ユーティリティ（キャンセル安全な間・音声再生・演出切替）
  // =========================================================

  checkToken(token) {
    if (token !== this.showToken) {
      throw new CancelledError();
    }
  }

  async wait(ms, token) {
    this.checkToken(token);
    const scale = this.tempo === 'dramatic' ? 1.0 : 0.52;
    const actual = Math.max(80, Math.round(ms * scale));
    await new Promise((r) => setTimeout(r, actual));
    this.checkToken(token);
  }

  setMood(mood) {
    this.el.theater.className = `theater mood-${mood}`;
    this.fx.setMood(mood);
    this.audio.setBgmMood(mood);
  }

  setSprite(key, animClass = null) {
    if (SPRITE_PATHS[key] && this.currentSpriteKey !== key) {
      this.currentSpriteKey = key;
      this.el.sprite.src = SPRITE_PATHS[key];
    }
    this.el.charWrap.classList.remove('panic-shake', 'eureka-hop');
    if (animClass) {
      void this.el.charWrap.offsetWidth;
      this.el.charWrap.classList.add(animClass);
    }
  }

  setLayout(mode) {
    // 'center' | 'split'
    this.el.stageMain.classList.remove('layout-center', 'layout-split', 'eye-zoom');
    this.el.stageMain.classList.add(mode === 'split' ? 'layout-split' : 'layout-center');
    this.el.magicPanel.classList.toggle('hidden', mode !== 'split');
  }

  showOnlyView(viewEl) {
    [this.el.viewArcana, this.el.viewColorFake, this.el.viewReveal, this.el.viewRecover].forEach((v) => {
      v.classList.toggle('hidden', v !== viewEl);
    });
  }

  updateProgressDots(activeIdx, completedCount) {
    this.el.progDots.forEach((dot, idx) => {
      dot.classList.toggle('active', idx === activeIdx);
      dot.classList.toggle('done', idx < completedCount);
    });
  }

  setDialogue(text, speakerId = 3) {
    if (this.typingTimer) {
      clearInterval(this.typingTimer);
      this.typingTimer = null;
    }

    const label = STYLE_LABELS[speakerId] || 'ノーマル';
    this.el.styleBadge.textContent = label;
    this.el.styleBadge.className = `style-badge style-${speakerId}`;

    // 滑らかなタイプライター風表示
    this.el.dialogueText.textContent = '';
    const chars = Array.from(text);
    let i = 0;
    this.typingTimer = setInterval(() => {
      i += 2;
      this.el.dialogueText.textContent = chars.slice(0, i).join('');
      if (i >= chars.length) {
        clearInterval(this.typingTimer);
        this.typingTimer = null;
      }
    }, 24);
  }

  async speakLine(lineId, token, options = {}) {
    this.checkToken(token);
    const line = LINES[lineId];
    if (!line) return;

    if (options.sprite || line.sprite) {
      this.setSprite(options.sprite || line.sprite, options.anim || null);
    }
    if (options.mood !== false && (options.mood || line.mood)) {
      this.setMood(options.mood || line.mood);
    }

    this.setDialogue(options.overrideText || line.display, line.speaker);
    this.el.voiceWave.classList.add('active');
    this.el.charWrap.classList.add('talking');

    try {
      await this.audio.playVoice(`./assets/audio/lines/${lineId}.mp3`);
    } finally {
      this.el.voiceWave.classList.remove('active');
      this.el.charWrap.classList.remove('talking');
    }

    this.checkToken(token);
  }

  async speakNumberVoice(type, number, displayText, speakerId, token) {
    this.checkToken(token);
    this.setDialogue(displayText, speakerId);
    this.el.voiceWave.classList.add('active');
    this.el.charWrap.classList.add('talking');

    const numStr = formatNumId(number);
    const url = `./assets/audio/reveal/reveal_${numStr}.mp3`;

    try {
      await this.audio.playVoice(url);
    } finally {
      this.el.voiceWave.classList.remove('active');
      this.el.charWrap.classList.remove('talking');
    }

    this.checkToken(token);
  }

  waitButtonClick(buttonEl, token) {
    return new Promise((resolve, reject) => {
      const onClick = () => {
        cleanup();
        if (token !== this.showToken) {
          reject(new CancelledError());
          return;
        }
        resolve();
      };
      const poll = setInterval(() => {
        if (token !== this.showToken) {
          cleanup();
          reject(new CancelledError());
        }
      }, 120);

      const cleanup = () => {
        buttonEl.removeEventListener('click', onClick);
        clearInterval(poll);
      };
      buttonEl.addEventListener('click', onClick);
    });
  }

  // =========================================================
  // 第1幕〜第4幕：メインショー進行
  // =========================================================

  async startShow(isOpening) {
    this.showToken++;
    const token = this.showToken;

    this.audio.stopVoice();
    this.engine.reset();
    this.fx.setAuraTheme('gold');
    this.fx.setMagicCircle(false);
    this.el.ritualIndicator.classList.add('hidden');
    this.el.centerCtaWrap.classList.add('hidden');
    this.el.fakeReactionActions.classList.add('hidden');
    this.el.finaleActions.classList.add('hidden');
    this.el.stageMain.classList.remove('eye-zoom');
    this.updateProgressDots(-1, 0);
    this.setLayout('center');
    this.setSprite('confident');
    this.setMood('warm');

    // バックグラウンドで主要セリフを先読み
    this.audio.preload([
      './assets/audio/lines/intro_welcome.mp3',
      './assets/audio/lines/intro_whisper.mp3',
      './assets/audio/lines/intro_think_number.mp3',
      './assets/audio/lines/intro_chant.mp3',
      './assets/audio/lines/intro_ready.mp3',
      './assets/audio/lines/card_1.mp3',
    ]);

    try {
      // === 第1幕：導入＆数字を思い浮かべる儀式 ===
      if (isOpening && this.isFirstPlay) {
        this.isFirstPlay = false;
        await this.wait(650, token);
        this.fx.triggerBurst(0.5, 0.45, 32);
        await this.speakLine('intro_welcome', token);
        await this.wait(550, token);

        await this.speakLine('intro_whisper', token);
        await this.wait(700, token);

        await this.speakLine('intro_think_number', token);
        await this.wait(650, token);
      } else {
        await this.wait(300, token);
        await this.speakLine('replay_start', token);
        await this.wait(450, token);
      }

      // 読心の儀式（3回心の中で唱える間＋心拍パルス）
      this.fx.setMagicCircle(true);
      await this.speakLine('intro_chant', token);
      await this.wait(400, token);

      const chantSteps = ['心の中で…… 1回目', 'もう一度…… 2回目', '最後にそっと…… 3回目'];
      for (const label of chantSteps) {
        this.audio.playHeartbeat();
        this.fx.triggerPulse('#93c5fd');
        this.el.ritualIndicator.textContent = label;
        this.el.ritualIndicator.classList.remove('hidden');
        await this.wait(1050, token);
      }
      this.el.ritualIndicator.classList.add('hidden');

      // 「思い浮かべた！」ボタン表示
      this.el.centerCtaWrap.classList.remove('hidden');
      await this.waitButtonClick(this.el.btnThinkDone, token);
      this.audio.playSparkle();
      this.el.centerCtaWrap.classList.add('hidden');

      this.fx.setMagicCircle(false);
      await this.speakLine('intro_ready', token, { anim: 'eureka-hop' });
      await this.wait(450, token);

      // === 第2幕：7枚の魔導アルカナカード＋心理フェイク2回 ===
      await this.runArcanaAct(token);

      // === 第3幕：クライマックス（的中・大逆転演出） ===
      await this.runClimaxAct(token);
    } catch (err) {
      if (!(err instanceof CancelledError)) {
        console.error('[ShowError]', err);
      }
    }
  }

  async runArcanaAct(token) {
    // 後半の音声もバックグラウンド先読み
    this.audio.preload([
      './assets/audio/lines/card_2.mp3',
      './assets/audio/lines/card_3.mp3',
      './assets/audio/lines/card_4.mp3',
      './assets/audio/lines/card_5.mp3',
      './assets/audio/lines/card_6.mp3',
      './assets/audio/lines/card_7.mp3',
      './assets/audio/lines/fake1_stop.mp3',
      './assets/audio/lines/fake1_ask.mp3',
      './assets/audio/lines/fake2_eyes.mp3',
      './assets/audio/lines/fake2_saw.mp3',
    ]);

    for (let step = 0; step < 7; step++) {
      this.checkToken(token);

      // 3枚目の後に心理フェイク①（色のイメージ）
      if (step === 3) {
        await this.runColorFake(token);
      }
      // 6枚目の後に心理フェイク②（瞳を3秒見つめる）
      if (step === 6) {
        await this.runEyeContactFake(token);
      }

      const card = this.engine.getCard(step);
      this.updateProgressDots(step, step);
      this.setLayout('split');
      this.showOnlyView(this.el.viewArcana);

      // 一旦裏面にしてからデータ描画 → 表にフリップ
      this.el.btnAnsYes.disabled = true;
      this.el.btnAnsNo.disabled = true;
      this.el.arcanaInner.classList.add('flipped-back');
      await this.wait(220, token);

      this.renderArcanaCard(card, step);
      this.audio.playCardFlip();
      this.el.arcanaInner.classList.remove('flipped-back');
      this.fx.triggerBurst(0.65, 0.48, 22);

      // 質問セリフを再生しつつ、少しだけ経ったら回答ボタンを解放（待たせすぎない快適さ）
      const cardLineId = `card_${step + 1}`;
      const speakPromise = this.speakLine(cardLineId, token);

      // 少し間を置いてボタン有効化（ユーザーが話し終わる前に見つけても押せるよう、1.2秒後には押せる）
      const enableTimer = setTimeout(() => {
        if (token === this.showToken) {
          this.el.btnAnsYes.disabled = false;
          this.el.btnAnsNo.disabled = false;
        }
      }, 900);

      const shownAt = performance.now();
      const present = await this.waitYesNoAnswer(token);
      clearTimeout(enableTimer);

      const elapsedMs = performance.now() - shownAt;
      this.engine.recordAnswer(step, present, elapsedMs);
      this.audio.stopVoice(); // ユーザーが即決したら自然にリアクションへ移行
      await speakPromise.catch(() => {});

      this.audio.playCardFlip();
      this.el.btnAnsYes.disabled = true;
      this.el.btnAnsNo.disabled = true;
      this.el.arcanaInner.classList.add('flipped-back');
      this.updateProgressDots(-1, step + 1);

      // 1, 2, 4, 5枚目のあとは回答速度コールドリーディング・リアクション！
      if (step === 0 || step === 1 || step === 3 || step === 4) {
        await this.wait(260, token);
        const reactId = this.pickReactionLine(elapsedMs);
        await this.speakLine(reactId, token);
        await this.wait(360, token);
      } else {
        await this.wait(380, token);
      }
    }
  }

  renderArcanaCard(card, step) {
    const { arcana, bands } = card;
    this.el.arcanaIcon.textContent = arcana.icon;
    this.el.arcanaIcon.style.color = arcana.accent;
    this.el.arcanaEn.textContent = `${arcana.numeral} · ${arcana.en}`;
    this.el.arcanaName.textContent = arcana.name;
    this.el.arcanaStepBadge.textContent = `${step + 1} / 7`;

    this.el.arcanaBands.innerHTML = '';
    for (const band of bands) {
      const row = document.createElement('div');
      row.className = 'band-row';

      const lbl = document.createElement('div');
      lbl.className = 'band-label';
      lbl.textContent = band.label;

      const numsWrap = document.createElement('div');
      numsWrap.className = 'band-nums';
      for (const n of band.numbers) {
        const cell = document.createElement('span');
        cell.className = 'num-cell';
        cell.textContent = String(n);
        numsWrap.appendChild(cell);
      }

      row.appendChild(lbl);
      row.appendChild(numsWrap);
      this.el.arcanaBands.appendChild(row);
    }
  }

  waitYesNoAnswer(token) {
    return new Promise((resolve, reject) => {
      const onYes = () => finish(true);
      const onNo = () => finish(false);

      const finish = (val) => {
        cleanup();
        if (token !== this.showToken) {
          reject(new CancelledError());
          return;
        }
        resolve(val);
      };

      const poll = setInterval(() => {
        if (token !== this.showToken) {
          cleanup();
          reject(new CancelledError());
        }
      }, 120);

      const cleanup = () => {
        this.el.btnAnsYes.removeEventListener('click', onYes);
        this.el.btnAnsNo.removeEventListener('click', onNo);
        clearInterval(poll);
      };

      this.el.btnAnsYes.addEventListener('click', onYes);
      this.el.btnAnsNo.addEventListener('click', onNo);
    });
  }

  pickReactionLine(elapsedMs) {
    if (elapsedMs < 3200) {
      const id = this.reactCounters.fast % 2 === 0 ? 'react_fast_1' : 'react_fast_2';
      this.reactCounters.fast++;
      return id;
    }
    if (elapsedMs > 7200) {
      const id = this.reactCounters.slow % 2 === 0 ? 'react_slow_1' : 'react_slow_2';
      this.reactCounters.slow++;
      return id;
    }
    const id = this.reactCounters.mid % 2 === 0 ? 'react_mid_1' : 'react_mid_2';
    this.reactCounters.mid++;
    return id;
  }

  /**
   * 心理フェイク①：数字の色・温度のイメージ（バーナム効果＋フィナーレ演出への伏線）
   */
  async runColorFake(token) {
    this.setLayout('center');
    this.fx.setMagicCircle(true);
    await this.speakLine('fake1_stop', token);
    await this.wait(500, token);

    this.setLayout('split');
    this.showOnlyView(this.el.viewColorFake);
    const askPromise = this.speakLine('fake1_ask', token);

    const aura = await new Promise((resolve, reject) => {
      const btns = Array.from(document.querySelectorAll('.btn-color-choice'));
      const handlers = btns.map((btn) => {
        const fn = () => {
          cleanup();
          resolve(btn.dataset.aura);
        };
        btn.addEventListener('click', fn);
        return { btn, fn };
      });
      const poll = setInterval(() => {
        if (token !== this.showToken) {
          cleanup();
          reject(new CancelledError());
        }
      }, 120);
      const cleanup = () => {
        handlers.forEach(({ btn, fn }) => btn.removeEventListener('click', fn));
        clearInterval(poll);
      };
    });

    this.audio.stopVoice();
    await askPromise.catch(() => {});

    this.engine.auraColor = aura;
    this.fx.setAuraTheme(aura);
    this.audio.playSparkle();
    this.fx.triggerPulse();
    this.setLayout('center');

    const replyId = aura === 'warm' ? 'fake1_warm' : aura === 'cool' ? 'fake1_cool' : 'fake1_mono';
    await this.speakLine(replyId, token, { anim: 'eureka-hop' });
    this.fx.setMagicCircle(false);
    await this.wait(500, token);
  }

  /**
   * 心理フェイク②：ずんだもんがズームインして瞳を3秒見つめるドキドキ演出
   */
  async runEyeContactFake(token) {
    this.setLayout('center');
    this.fx.setMagicCircle(true);
    await this.speakLine('fake2_eyes', token);
    await this.wait(280, token);

    // ズームイン＋3秒の心拍カウントダウン
    this.el.stageMain.classList.add('eye-zoom');
    for (const sec of ['3…', '2…', '1…']) {
      this.audio.playHeartbeat();
      this.fx.triggerPulse('#fbbf24');
      this.el.ritualIndicator.textContent = `👁 瞳をじっと見つめて… ${sec}`;
      this.el.ritualIndicator.classList.remove('hidden');
      await this.wait(960, token);
    }

    this.el.ritualIndicator.classList.add('hidden');
    this.el.stageMain.classList.remove('eye-zoom');
    this.audio.playEureka();
    this.fx.triggerBurst(0.5, 0.36, 48);

    await this.speakLine('fake2_saw', token, { anim: 'eureka-hop' });
    this.fx.setMagicCircle(false);
    await this.wait(520, token);
  }

  // =========================================================
  // 第3幕：クライマックス（集中→ハズしたフリ→大逆転→的中！）
  // =========================================================

  async runClimaxAct(token) {
    const result = this.engine.resolve();

    // クライマックス共通の溜め＆集中
    this.setLayout('center');
    this.fx.setMagicCircle(true);
    await this.speakLine('climax_focus', token);

    // 決定した数字の音声をこの静寂の間にピンポイント先読み！
    if (result.status === 'exact') {
      const realN = result.number;
      const fakeN = this.engine.pickFakeNumber(realN);
      this.audio.preload([
        './assets/audio/lines/climax_eureka.mp3',
        './assets/audio/lines/climax_fake_lead.mp3',
        './assets/audio/lines/climax_fake_boast.mp3',
        './assets/audio/lines/climax_panic_1.mp3',
        './assets/audio/lines/climax_panic_2.mp3',
        './assets/audio/lines/climax_just_kidding.mp3',
        './assets/audio/lines/climax_twist.mp3',
        './assets/audio/lines/climax_true_lead.mp3',
        './assets/audio/lines/climax_victory.mp3',
        `./assets/audio/reveal/reveal_${formatNumId(fakeN)}.mp3`,
        `./assets/audio/reveal/reveal_${formatNumId(realN)}.mp3`,
      ]);
      // 息を呑む集中タイム
      this.audio.playHeartbeat();
      this.fx.triggerPulse('#fbbf24');
      await this.wait(1350, token);

      await this.performReveal(realN, fakeN, token);
      return;
    }

    // 見落とし救済（ハミング距離1の候補がある場合）
    if (result.status === 'recover') {
      await this.wait(900, token);
      await this.runRecoveryShow(result.candidates, token);
      return;
    }

    // 2枚以上見落とし等で完全範囲外の場合
    await this.wait(800, token);
    this.fx.setMagicCircle(false);
    this.audio.playFail();
    await this.speakLine('recover_invalid', token, { anim: 'panic-shake' });
    await this.wait(500, token);
    this.setLayout('split');
    this.showOnlyView(this.el.viewReveal);
    this.el.prophecyCard.classList.remove('is-revealed', 'tilted-fail', 'transforming');
    this.el.fakeReactionActions.classList.add('hidden');
    this.el.finaleActions.classList.remove('hidden');
    this.el.btnApplause.classList.add('hidden');
    this.el.btnSecret.classList.add('hidden');
  }

  /**
   * 1枚見落とし時のメンタリズム救済ショー
   */
  async runRecoveryShow(candidates, token) {
    await this.speakLine('recover_noise', token);
    await this.wait(450, token);

    this.setLayout('split');
    this.showOnlyView(this.el.viewRecover);
    this.el.recoverGrid.innerHTML = '';

    const chosenPromise = new Promise((resolve, reject) => {
      candidates.forEach((num) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-recover-num';
        btn.textContent = String(num);
        btn.addEventListener('click', () => {
          clearInterval(poll);
          resolve(num);
        });
        this.el.recoverGrid.appendChild(btn);
      });
      const poll = setInterval(() => {
        if (token !== this.showToken) {
          clearInterval(poll);
          reject(new CancelledError());
        }
      }, 120);
    });

    const askP = this.speakLine('recover_ask', token);
    const chosenNum = await chosenPromise;
    this.audio.stopVoice();
    await askP.catch(() => {});

    this.audio.playEureka();
    const fakeN = this.engine.pickFakeNumber(chosenNum);
    await this.performReveal(chosenNum, fakeN, token);
  }

  /**
   * 本番の予言カード発表（ドラマチック逆転モード／クール直球モード）
   */
  async performReveal(realNumber, fakeNumber, token) {
    this.el.btnApplause.classList.remove('hidden');
    this.el.btnSecret.classList.remove('hidden');

    // ひらめき！
    this.audio.playEureka();
    this.fx.triggerBurst(0.5, 0.4, 52);
    await this.speakLine('climax_eureka', token, { anim: 'eureka-hop' });
    await this.wait(600, token);

    // 予言カード（裏面）を舞台に表示
    this.setLayout('split');
    this.showOnlyView(this.el.viewReveal);
    this.el.fakeReactionActions.classList.add('hidden');
    this.el.finaleActions.classList.add('hidden');
    this.el.prophecyCard.classList.remove('is-revealed', 'tilted-fail', 'transforming');
    this.el.prophecyFront.classList.remove('is-true-gold');

    if (this.showMode === 'direct') {
      // === クール直球メンタリズムモード ===
      await this.speakLine('climax_direct_lead', token);
      this.audio.playDrumroll(1400);
      await this.wait(1450, token);

      this.setProphecyCardContent(realNumber, true);
      this.el.prophecyCard.classList.add('is-revealed');
      this.triggerCardFlash();
      this.audio.playFanfare();
      this.fx.triggerBurst(0.65, 0.45, 70);
      this.fx.triggerConfetti(120);
      this.setMood('finale');
      this.setSprite('smug', 'eureka-hop');

      await this.speakNumberVoice('reveal', realNumber, `『${realNumber}』……なのだー！！`, 3, token);
      await this.wait(650, token);
      this.audio.playApplause(2200);
      await this.speakLine('climax_victory', token);
      this.fx.setMagicCircle(false);
      this.el.finaleActions.classList.remove('hidden');
      return;
    }

    // === ドラマチック逆転モード（ハズしたフリ → 大逆転！） ===
    await this.speakLine('climax_fake_lead', token);
    this.audio.playDrumroll(1350);
    await this.wait(1400, token);

    // わざと偽の数字を表返す！
    this.setProphecyCardContent(fakeNumber, false);
    this.audio.playCardFlip();
    this.el.prophecyCard.classList.add('is-revealed');
    this.fx.triggerBurst(0.65, 0.45, 28);

    await this.speakNumberVoice('fake', fakeNumber, `ずばり……『${fakeNumber}』なのだ！`, 1, token);
    await this.wait(360, token);
    await this.speakLine('climax_fake_boast', token);

    // 観客のリアクション待ち（「ちがうよ！」「えっ、当たってる！」）
    this.el.fakeReactionActions.classList.remove('hidden');
    const isLuckyHit = await new Promise((resolve, reject) => {
      const onWrong = () => { cleanup(); resolve(false); };
      const onRight = () => { cleanup(); resolve(true); };
      const poll = setInterval(() => {
        if (token !== this.showToken) {
          cleanup();
          reject(new CancelledError());
        }
      }, 120);
      const cleanup = () => {
        this.el.btnFakeWrong.removeEventListener('click', onWrong);
        this.el.btnFakeRight.removeEventListener('click', onRight);
        clearInterval(poll);
      };
      this.el.btnFakeWrong.addEventListener('click', onWrong);
      this.el.btnFakeRight.addEventListener('click', onRight);
    });

    this.el.fakeReactionActions.classList.add('hidden');

    if (isLuckyHit) {
      // 万が一本当に偽数字を押した場合もユーモア満点でフィナーレ！
      this.audio.playFanfare();
      this.fx.triggerConfetti(100);
      this.setProphecyCardContent(fakeNumber, true);
      await this.speakLine('climax_lucky_fake', token, { anim: 'eureka-hop' });
      this.fx.setMagicCircle(false);
      this.el.finaleActions.classList.remove('hidden');
      return;
    }

    // ★ ここからが真骨頂：大慌て（なみだめ→ヘロヘロ）→ 静寂の間 → 大逆転！！
    this.audio.playFail();
    this.el.prophecyCard.classList.add('tilted-fail');
    this.fx.setMagicCircle(false);
    await this.speakLine('climax_panic_1', token, { anim: 'panic-shake' });
    await this.wait(500, token);

    await this.speakLine('climax_panic_2', token);

    // ★ 絶妙な完全静寂の「間」（1.55秒）
    await this.wait(1550, token);

    // ★ 暗転からキラッ！ささやき「……なーんてね♪」
    this.audio.playSparkle();
    this.fx.triggerPulse('#fbbf24');
    await this.speakLine('climax_just_kidding', token);
    await this.wait(650, token);

    // ★ ツンツン「ちょっと驚かせてみただけなのだ！ほら、そのカードをよーく見て！」
    await this.speakLine('climax_twist', token);
    await this.wait(360, token);

    // ★ 偽数字カードが光の渦とともに空中3D回転 → 本物の黄金カードへ変身！！
    this.el.prophecyCard.classList.remove('tilted-fail');
    this.el.prophecyCard.classList.add('transforming');
    this.audio.playMagicTransform();
    this.fx.triggerBurst(0.65, 0.45, 75);

    // 回転のちょうど折り返し地点で数字を本物に差し替える！
    await this.wait(480, token);
    this.setProphecyCardContent(realNumber, true);
    this.triggerCardFlash();
    await this.wait(520, token);
    this.el.prophecyCard.classList.remove('transforming');

    // ★ 本当の答えを声高らかに宣言！！
    this.fx.setMagicCircle(true);
    await this.speakLine('climax_true_lead', token);
    this.audio.playDrumroll(850);
    await this.wait(900, token);

    this.audio.playFanfare();
    this.triggerCardFlash();
    this.fx.triggerBurst(0.5, 0.42, 85);
    this.fx.triggerConfetti(140);
    this.setSprite('smug', 'eureka-hop');
    this.setMood('finale');

    await this.speakNumberVoice(
      'reveal',
      realNumber,
      `本当の答えは……『${realNumber}』なのだー！！`,
      3,
      token
    );

    await this.wait(700, token);
    this.audio.playApplause(2500);
    await this.speakLine('climax_victory', token);

    this.fx.setMagicCircle(false);
    this.el.finaleActions.classList.remove('hidden');
  }

  setProphecyCardContent(num, isTrueGold) {
    const s = String(num);
    this.el.prophecyNumber.textContent = s;
    this.el.prophecyCornerTl.textContent = s;
    this.el.prophecyCornerBr.textContent = s;
    this.el.prophecyLabel.textContent = isTrueGold ? 'TRUE PROPHECY' : 'PROPHECY';
    this.el.prophecyFooter.textContent = isTrueGold ? '★ GRAND FINALE ★' : '✦ ZUNDAMON MAGIC ✦';
    this.el.prophecyFront.classList.toggle('is-true-gold', isTrueGold);
  }

  triggerCardFlash() {
    this.el.prophecyFlash.classList.remove('bang');
    void this.el.prophecyFlash.offsetWidth;
    this.el.prophecyFlash.classList.add('bang');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__magicShow = new MagicShowApp();
});
