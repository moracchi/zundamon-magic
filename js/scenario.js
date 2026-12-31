/**
 * ショーの台本・セリフ定義・間の取り方・スタイル設計
 *
 * VOICEVOX:ずんだもん の7スタイルを場面ごとに使い分ける：
 * - 3  : ノーマル
 * - 1  : あまあま
 * - 7  : ツンツン
 * - 22 : ささやき
 * - 38 : ヒソヒソ
 * - 75 : ヘロヘロ
 * - 76 : なみだめ
 */

export const STYLE_LABELS = {
  3: 'ノーマル',
  1: 'あまあま',
  7: 'ツンツン',
  22: 'ささやき',
  38: 'ヒソヒソ',
  75: 'ヘロヘロ',
  76: 'なみだめ',
};

export const LINES = {
  // === 第1幕：開演・導入 ===
  intro_welcome: {
    speaker: 3,
    sprite: 'confident',
    mood: 'warm',
    display: 'ようこそなのだ！ 天才マジシャン・ずんだもんの、読心マジックショーへ！',
  },
  intro_whisper: {
    speaker: 22,
    sprite: 'mysterious',
    mood: 'mystic',
    display: '……今夜、ボクはキミの心の中を、完璧に覗き見してみせるのだ。',
  },
  intro_think_number: {
    speaker: 3,
    sprite: 'confident',
    mood: 'warm',
    display: 'まずは、1から100までの数字の中から……好きな数字を、たった1つだけ思い浮かべるのだ。',
  },
  intro_chant: {
    speaker: 38,
    sprite: 'mysterious',
    mood: 'mystic',
    display: '決まったかな？ ……声に出しちゃダメなのだ。心の中で、その数字を3回だけ、そっと唱えてみて……',
  },
  intro_ready: {
    speaker: 3,
    sprite: 'eureka',
    mood: 'warm',
    display: 'よし、キミの心の声がすこーしだけ聞こえてきたのだ。それじゃあ……ショーの始まりなのだ！',
  },

  // === 第2幕：7枚の魔導アルカナカード ===
  card_1: {
    speaker: 3,
    sprite: 'confident',
    mood: 'warm',
    display: 'さあ、最初の魔法のカード『太陽の札』なのだ。この中に、キミの数字は隠れているかな？ じーっと見つめて答えるのだ。',
  },
  card_2: {
    speaker: 3,
    sprite: 'mysterious',
    mood: 'warm',
    display: 'なるほど、最初の輪郭が見えてきたのだ……。次は『月の札』。キミの数字は、この中に潜んでいるのだ？',
  },
  card_3: {
    speaker: 1,
    sprite: 'confident',
    mood: 'warm',
    display: 'いい感じなのだ〜♪ どんどんキミの思考とシンクロしてきたのだ！『星の札』はどうかな？ 優しく教えてほしいのだ。',
  },
  card_4: {
    speaker: 3,
    sprite: 'thinking',
    mood: 'warm',
    display: 'さあ、折り返しなのだ。ここからは少し難しくなるのだよ……この『鏡の札』に、キミの数字は映っているかな？',
  },
  card_5: {
    speaker: 7,
    sprite: 'smug',
    mood: 'warm',
    display: 'ふんっ、ポーカーフェイスを気取っても無駄なのだ！ ボクのずんだアイは騙せないのだ！『時の札』には……あるのかないのか、はっきりするのだ！',
  },
  card_6: {
    speaker: 38,
    sprite: 'mysterious',
    mood: 'mystic',
    display: '……あと少し……もうほとんど、キミの数字が霧の向こうに見えてきたのだ……。この『運命の札』の中を、よーく確かめて……',
  },
  card_7: {
    speaker: 22,
    sprite: 'thinking',
    mood: 'mystic',
    display: 'これが、最後の確認なのだ。深呼吸して……この最後のカード『深淵の札』に、キミの数字はあるかな？',
  },

  // === 反応速度コールドリーディング ===
  react_fast_1: {
    speaker: 3,
    sprite: 'smug',
    mood: 'warm',
    display: 'ふふっ、迷いがなかったのだ！ 今の反応、しっかり見抜いたのだ！',
  },
  react_fast_2: {
    speaker: 7,
    sprite: 'confident',
    mood: 'warm',
    display: '即答なのだ！？ なるほどね、キミの心、すごく素直なのだ！',
  },
  react_mid_1: {
    speaker: 3,
    sprite: 'thinking',
    mood: 'warm',
    display: 'ふむふむ、なるほどなのだ……。少しずつ霧が晴れてきたのだ。',
  },
  react_mid_2: {
    speaker: 22,
    sprite: 'mysterious',
    mood: 'mystic',
    display: 'ほう……そうきたか。キミの思考の波が、こっちに届いたのだ。',
  },
  react_slow_1: {
    speaker: 22,
    sprite: 'mysterious',
    mood: 'mystic',
    display: 'おや？ 少し目が泳いだのだ……ふふっ、その一瞬のためらいが、いいヒントになったのだ。',
  },
  react_slow_2: {
    speaker: 1,
    sprite: 'confident',
    mood: 'warm',
    display: 'じっくり探してくれたのだね、ありがとうなのだ。心の奥まで、しっかり受け止めたのだ！',
  },

  // === 心理フェイク①・② ===
  fake1_stop: {
    speaker: 22,
    sprite: 'mysterious',
    mood: 'mystic',
    display: '……ちょっとストップなのだ。カードの前に、1つだけ不思議な質問をさせてほしいのだ。',
  },
  fake1_ask: {
    speaker: 38,
    sprite: 'mysterious',
    mood: 'mystic',
    display: '今、キミの頭の中にあるその数字……どちらかといえば『温かい色』かな？ それとも『冷たい色』かな？ 直感で選ぶのだ。',
  },
  fake1_warm: {
    speaker: 3,
    sprite: 'eureka',
    mood: 'warm',
    display: 'やっぱり、温かい炎のようなイメージだったのだ！ その感覚、ボクにはお見通しだったのだ。',
  },
  fake1_cool: {
    speaker: 22,
    sprite: 'mysterious',
    mood: 'mystic',
    display: 'ふっ……やっぱりね。静かで澄んだ、冷たい光を感じていたのだ。これで確信に近づいたのだ。',
  },
  fake1_mono: {
    speaker: 3,
    sprite: 'eureka',
    mood: 'mystic',
    display: 'おおっ、光やモノクロのイメージ！ すごく研ぎ澄まされた直感なのだ。キミの心、くっきり見えてきたのだ！',
  },
  fake2_eyes: {
    speaker: 22,
    sprite: 'mysterious',
    mood: 'mystic',
    display: '待って……ボクの目を、3秒だけじっと見てほしいのだ。まばたきは、なるべく我慢して……',
  },
  fake2_saw: {
    speaker: 3,
    sprite: 'eureka',
    mood: 'warm',
    display: '……っ！ 見えた！ 今、キミの瞳の奥に、一瞬だけ数字がキラッと光ったのだ！',
  },

  // === 第3幕：クライマックス（逆転劇＆直球モード） ===
  climax_focus: {
    speaker: 38,
    sprite: 'thinking',
    mood: 'dark',
    display: '……静かにしてほしいのだ。今、キミの心から、最後の欠片を受け取っているのだ……',
  },
  climax_eureka: {
    speaker: 3,
    sprite: 'eureka',
    mood: 'warm',
    display: '……見えた！ 完全に、見えたのだ！！ 間違いないのだ！',
  },
  climax_fake_lead: {
    speaker: 1,
    sprite: 'smug',
    mood: 'warm',
    display: 'キミが思い浮かべた数字は……ずばり！',
  },
  climax_fake_boast: {
    speaker: 1,
    sprite: 'smug',
    mood: 'warm',
    display: 'どうだ、参ったかのだ〜！ 天才マジシャンに、不可能はないのだ！',
  },
  climax_panic_1: {
    speaker: 76,
    sprite: 'panic',
    mood: 'panic',
    display: 'えええええっ！？ ウソなのだ！？ 外れちゃったのだ！？ そ、そんなはずは……ボクのメンタリズムが……！',
  },
  climax_panic_2: {
    speaker: 75,
    sprite: 'panic',
    mood: 'panic',
    display: 'うぅ……もうマジシャン引退なのだ……おうち帰って、ずんだ餅食べて寝るのだ……',
  },
  climax_just_kidding: {
    speaker: 22,
    sprite: 'mysterious',
    mood: 'mystic',
    display: '……なーんてね♪',
  },
  climax_twist: {
    speaker: 7,
    sprite: 'smug',
    mood: 'warm',
    display: 'ちょっと驚かせてみただけなのだ！ ほら、そのカードを……よーく見てほしいのだ！！',
  },
  climax_true_lead: {
    speaker: 3,
    sprite: 'eureka',
    mood: 'finale',
    display: 'これが、本当の答えなのだ！ キミが最初に心の中で唱えた数字は……',
  },
  climax_direct_lead: {
    speaker: 22,
    sprite: 'mysterious',
    mood: 'dark',
    display: 'キミの心の奥に、はっきりと刻まれていた数字……それは……',
  },
  climax_victory: {
    speaker: 1,
    sprite: 'smug',
    mood: 'finale',
    display: 'えへへ、びっくりしたかな？ 天才マジシャン・ずんだもんに、隠し事はできないのだ〜♪',
  },
  climax_lucky_fake: {
    speaker: 3,
    sprite: 'eureka',
    mood: 'finale',
    display: 'えっ、ほんとに！？ わざと少しズラす予定だったのに、キミの記憶の方が先に書き換わったのだ！？ すごすぎるのだ！',
  },

  // === 救済＆フィナーレ ===
  recover_noise: {
    speaker: 38,
    sprite: 'thinking',
    mood: 'mystic',
    display: 'むむっ……！？ キミの心から、少しノイズが聞こえるのだ。もしかして1枚だけ見落としがあったかな？ でも大丈夫、ボクには候補が見えているのだ！',
  },
  recover_ask: {
    speaker: 3,
    sprite: 'confident',
    mood: 'warm',
    display: 'この候補の中に、キミの思い浮かべた数字があるはずなのだ！ 心の中で念じながら、そっと教えてほしいのだ！',
  },
  recover_invalid: {
    speaker: 76,
    sprite: 'panic',
    mood: 'panic',
    display: 'あれれっ、心の電波が混線しちゃったのだ！ 2枚以上見落としがあったかもなのだ。ごめんね、もう一回だけ最初からチャレンジしてほしいのだ！',
  },
  finale_applause: {
    speaker: 1,
    sprite: 'confident',
    mood: 'finale',
    display: 'わーい、たくさんの拍手、ありがとうなのだ〜！ またいつでも、ボクのショーに遊びに来てほしいのだ！',
  },
  finale_secret: {
    speaker: 7,
    sprite: 'smug',
    mood: 'warm',
    display: 'だーめなのだ！ マジシャンは絶対にタネを明かさないのだ！ ……でもヒントだけ。7枚のカードは、特別な『魔法の暗号』でつながっているのだよ！',
  },
  replay_start: {
    speaker: 3,
    sprite: 'confident',
    mood: 'warm',
    display: 'おかわりマジックなのだ！ 今度は別の数字を、1から100の中から思い浮かべるのだ。準備はいいかな？',
  },
};

export function formatNumId(n) {
  return String(n).padStart(3, '0');
}
