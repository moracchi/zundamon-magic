/**
 * マジシャン・ずんだもん 読心マジックエンジン
 *
 * 【秘密のアルゴリズム】
 * 通常の2進数カード（1, 2, 4, 8, 16, 32, 64始まり）は規則性が見破られやすいため、
 * ハミング重み 2〜5 の補集合ペア 50組（計100個の一意な7ビット符号）を用いた
 * 「完全均等・全単射マッピング」をプレイごとに動的生成する。
 *
 * これにより以下の4つの性質を同時に満たす：
 * 1. 全7枚のカードすべてに、ちょうど50個の数字が配置される
 * 2. 各カード内の5つの帯（1-20, 21-40, 41-60, 61-80, 81-100）すべてに、厳密に10個ずつ数字が配置される
 * 3. どの数字(1〜100)も2〜5枚のカードに均等に現れ、100%一意に特定できる
 * 4. 各カードの5つの帯の表示順もシャッフルするため、左上の数字からタネを見破れない
 */

export const ARCANA_CARDS = [
  { id: 0, numeral: 'Ⅰ', name: '太陽の札', en: 'THE SUN', icon: '☀', accent: '#f59e0b' },
  { id: 1, numeral: 'Ⅱ', name: '月の札', en: 'THE MOON', icon: '☾', accent: '#60a5fa' },
  { id: 2, numeral: 'Ⅲ', name: '星の札', en: 'THE STAR', icon: '✦', accent: '#c084fc' },
  { id: 3, numeral: 'Ⅳ', name: '鏡の札', en: 'THE MIRROR', icon: '◈', accent: '#38bdf8' },
  { id: 4, numeral: 'Ⅴ', name: '時の札', en: 'THE HOURGLASS', icon: '⏳', accent: '#fb7185' },
  { id: 5, numeral: 'Ⅵ', name: '運命の札', en: 'THE WHEEL', icon: '☸', accent: '#34d399' },
  { id: 6, numeral: 'Ⅶ', name: '深淵の札', en: 'THE ABYSS', icon: '❖', accent: '#a78bfa' },
];

const BANDS = [
  { id: 0, label: '01 – 20', min: 1, max: 20 },
  { id: 1, label: '21 – 40', min: 21, max: 40 },
  { id: 2, label: '41 – 60', min: 41, max: 60 },
  { id: 3, label: '61 – 80', min: 61, max: 80 },
  { id: 4, label: '81 – 100', min: 81, max: 100 },
];

function popcount7(x) {
  let c = 0;
  for (let i = 0; i < 7; i++) {
    if ((x >> i) & 1) c++;
  }
  return c;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 補集合ペア 50組（計100個の相異なる7ビット符号）を生成する
 */
function generateBalancedCodePairs() {
  const weight3Pairs = []; // (w=3, w=4) の35組
  const weight2Pairs = []; // (w=2, w=5) の21組

  for (let code = 0; code < 128; code++) {
    const w = popcount7(code);
    if (w === 3) {
      weight3Pairs.push([code, code ^ 0x7f]);
    } else if (w === 2) {
      weight2Pairs.push([code, code ^ 0x7f]);
    }
  }

  // 重み3-4の35組すべて + 重み2-5からランダムに15組 = 計50組（100符号）
  const selectedWeight2 = shuffle(weight2Pairs).slice(0, 15);
  return shuffle([...weight3Pairs, ...selectedWeight2]);
}

export class MagicEngine {
  constructor() {
    this.reset();
  }

  reset() {
    // 各数字(1..100) -> 7ビット符号、および逆引き表
    this.numToCode = new Map();
    this.codeToNum = new Map();

    const pairs = generateBalancedCodePairs(); // 50組

    // 5つの帯（各20個）に10組（20符号）ずつ均等配分
    for (let b = 0; b < 5; b++) {
      const bandPairs = pairs.slice(b * 10, (b + 1) * 10);
      const bandCodes = shuffle(bandPairs.flat());
      const start = BANDS[b].min;
      for (let i = 0; i < 20; i++) {
        const num = start + i;
        const code = bandCodes[i];
        this.numToCode.set(num, code);
        this.codeToNum.set(code, num);
      }
    }

    // 7ビットの提示順も毎回シャッフル
    this.bitOrder = shuffle([0, 1, 2, 3, 4, 5, 6]);

    // 各カードの表示データ（5帯の縦順をカードごとにシャッフル）
    this.cards = this.bitOrder.map((bitIndex, stepIndex) => {
      const arcana = ARCANA_CARDS[stepIndex];
      const bandsData = BANDS.map((band) => {
        const numbers = [];
        for (let n = band.min; n <= band.max; n++) {
          if ((this.numToCode.get(n) >> bitIndex) & 1) {
            numbers.push(n);
          }
        }
        return {
          ...band,
          numbers, // 昇順で常に10個
        };
      });

      return {
        stepIndex,
        bitIndex,
        arcana,
        bands: shuffle(bandsData), // 帯の縦順をシャッフルしてタネを隠蔽
      };
    });

    this.answers = []; // { stepIndex, bitIndex, present: boolean, elapsedMs: number }
    this.auraColor = 'gold'; // 心理フェイク①の選択結果
  }

  getCard(stepIndex) {
    return this.cards[stepIndex];
  }

  recordAnswer(stepIndex, present, elapsedMs) {
    const card = this.cards[stepIndex];
    this.answers[stepIndex] = {
      stepIndex,
      bitIndex: card.bitIndex,
      present: Boolean(present),
      elapsedMs: elapsedMs || 0,
    };
  }

  getAnswerCode() {
    let code = 0;
    for (const ans of this.answers) {
      if (ans && ans.present) {
        code |= (1 << ans.bitIndex);
      }
    }
    return code;
  }

  /**
   * 回答から思い浮かべた数字を判定する
   * @returns {{ status: 'exact'|'recover'|'invalid', number?: number, candidates?: number[] }}
   */
  resolve() {
    const code = this.getAnswerCode();
    if (this.codeToNum.has(code)) {
      return {
        status: 'exact',
        number: this.codeToNum.get(code),
      };
    }

    // 1枚見落とし（ハミング距離1）の候補を探す
    const candidates = [];
    for (let bit = 0; bit < 7; bit++) {
      const flipped = code ^ (1 << bit);
      if (this.codeToNum.has(flipped)) {
        candidates.push(this.codeToNum.get(flipped));
      }
    }
    candidates.sort((a, b) => a - b);

    if (candidates.length > 0) {
      return {
        status: 'recover',
        candidates,
      };
    }

    return {
      status: 'invalid',
      candidates: [],
    };
  }

  /**
   * 「ハズしたフリ」演出用の、絶妙に惜しい偽の数字を選ぶ
   */
  pickFakeNumber(realNumber) {
    const offsets = shuffle([-2, -1, 1, 2, -3, 3]);
    for (const d of offsets) {
      const candidate = realNumber + d;
      if (candidate >= 1 && candidate <= 100 && candidate !== realNumber) {
        return candidate;
      }
    }
    return realNumber === 100 ? 99 : realNumber + 1;
  }
}
