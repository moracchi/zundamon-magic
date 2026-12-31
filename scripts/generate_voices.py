"""
VOICEVOX Core (0.17.x) を使って「ずんだもん」の全セリフ(43本・7スタイル)＆
1〜100数字音声(100本)を一括生成し、FFmpeg で軽量MP3に変換して assets/audio/ へ出力するスクリプト。

高速化:
  - 既存ファイル(>500B)を自動スキップ
  - 2プロセス並列 (cpu_num_threads=2 × 2ワーカー) でマルチコアを最大活用
  - WAVをディスクに書かずFFmpeg stdinパイプ経由で直接MP3化
"""

import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path

from voicevox_core.blocking import Onnxruntime, OpenJtalk, Synthesizer, VoiceModelFile

# セリフ一覧: (id, speaker_id, speed, pitch, intonation, text)
LINES = [
    # 第1幕：導入
    ("intro_welcome", 3, 1.02, 0.0, 1.15, "ようこそなのだ！天才マジシャン、ずんだもんの、どくしんマジックショーへ！"),
    ("intro_whisper", 22, 0.90, 0.0, 1.10, "今夜、ぼくは、きみの心の中を、かんぺきにのぞきみしてみせるのだ。"),
    ("intro_think_number", 3, 0.96, 0.0, 1.08, "まずは、1から100までの数字の中から、好きな数字を、たった1つだけ思い浮かべるのだ。"),
    ("intro_chant", 38, 0.90, 0.0, 1.05, "決まったかな？ 声に出しちゃだめなのだ。心の中で、その数字を3回だけ、そっととなえてみて。"),
    ("intro_ready", 3, 1.02, 0.0, 1.15, "よし、きみの心の声が、すこーしだけ聞こえてきたのだ。それじゃあ、ショーのはじまりなのだ！"),

    # 第2幕：7枚のカード
    ("card_1", 3, 0.98, 0.0, 1.12, "さあ、最初の魔法のカード、太陽の札なのだ。この中に、きみの思い浮かべた数字はかくれているかな？ じーっと見つめて答えるのだ。"),
    ("card_2", 3, 0.96, 0.0, 1.10, "なるほど、最初のりんかくが見えてきたのだ。次は、月の札。きみの数字は、この中にひそんでいるのだ？"),
    ("card_3", 1, 0.96, 0.0, 1.15, "いい感じなのだー。どんどんきみのしこうとシンクロしてきたのだ！ 星の札はどうかな？ やさしく教えてほしいのだ。"),
    ("card_4", 3, 0.94, 0.0, 1.08, "さあ、おりかえしなのだ。ここからは少しむずかしくなるのだよ。この鏡の札に、きみの数字はうつっているかな？"),
    ("card_5", 7, 1.03, 0.0, 1.18, "ふんっ、ポーカーフェイスをきどってもむだなのだ！ ぼくのずんだアイはごまかせないのだ！ 時の札には、あるのかないのか、はっきりするのだ！"),
    ("card_6", 38, 0.90, 0.0, 1.08, "あと少し。もうほとんど、きみの数字が霧のむこうに見えてきたのだ。この運命の札の中を、よーくたしかめて。"),
    ("card_7", 22, 0.90, 0.0, 1.10, "これが、最後の確認なのだ。深呼吸して。この最後のカード、しんえんの札に、きみの数字はあるかな？"),

    # 反応速度コールドリーディング
    ("react_fast_1", 3, 1.04, 0.0, 1.18, "ふふっ、まよいがなかったのだ！ 今の反応、しっかり見抜いたのだ！"),
    ("react_fast_2", 7, 1.04, 0.0, 1.15, "即答なのだ！？ なるほどね、きみの心、すごく素直なのだ！"),
    ("react_mid_1", 3, 0.96, 0.0, 1.08, "ふむふむ、なるほどなのだ。少しずつ霧がはれてきたのだ。"),
    ("react_mid_2", 22, 0.92, 0.0, 1.05, "ほう、そうきたか。きみの思考の波が、こっちに届いたのだ。"),
    ("react_slow_1", 22, 0.90, 0.0, 1.10, "おや？ 少し目が泳いだのだ。ふふっ、その一瞬のためらいが、いいヒントになったのだ。"),
    ("react_slow_2", 1, 0.95, 0.0, 1.12, "じっくり探してくれたのだね、ありがとうなのだ。心の奥まで、しっかり受けとめたのだ！"),

    # 心理フェイク①・②
    ("fake1_stop", 22, 0.88, 0.0, 1.08, "ちょっとストップなのだ。カードのまえに、1つだけ不思議な質問をさせてほしいのだ。"),
    ("fake1_ask", 38, 0.92, 0.0, 1.08, "今、きみの頭の中にあるその数字。どちらかといえば、あたたかい色かな？ それとも、つめたい色かな？ 直感で選ぶのだ。"),
    ("fake1_warm", 3, 0.98, 0.0, 1.15, "やっぱり、あたたかい炎のようなイメージだったのだ！ その感覚、ぼくにはお見通しだったのだ。"),
    ("fake1_cool", 22, 0.92, 0.0, 1.10, "ふっ、やっぱりね。静かで澄んだ、つめたい光を感じていたのだ。これで確信に近づいたのだ。"),
    ("fake1_mono", 3, 0.96, 0.0, 1.12, "おおっ、光やモノクロのイメージ！ すごく研ぎ澄まされた直感なのだ。きみの心、くっきり見えてきたのだ！"),
    ("fake2_eyes", 22, 0.86, 0.0, 1.08, "待って。ぼくの目を、3秒だけ、じっと見てほしいのだ。まばたきは、なるべく我慢して。"),
    ("fake2_saw", 3, 1.05, 0.0, 1.22, "あっ、見えた！ 今、きみの瞳のおくに、一瞬だけ数字がきらっと光ったのだ！"),

    # 第3幕：クライマックス
    ("climax_focus", 38, 0.86, 0.0, 1.05, "静かにしてほしいのだ。今、きみの心から、最後のかけらを受け取っているのだ。"),
    ("climax_eureka", 3, 1.06, 0.0, 1.25, "見えた！ かんぜんに、見えたのだ！ まちがいないのだ！"),
    ("climax_fake_lead", 1, 0.98, 0.0, 1.15, "きみが思い浮かべた数字は、ずばり！"),
    ("climax_fake_boast", 1, 1.03, 0.0, 1.20, "どうだ、まいったかなのだー！ てんさいマジシャンに、不可能はないのだ！"),
    ("climax_panic_1", 76, 1.12, 0.0, 1.28, "えええええっ！？ うそなのだ！？ はずれちゃったのだ！？ そ、そんなはずは！ ぼくのメンタリズムが！"),
    ("climax_panic_2", 75, 0.88, 0.0, 1.15, "うぅ、もうマジシャン引退なのだ。おうち帰って、ずんだ餅たべて寝るのだ。"),
    ("climax_just_kidding", 22, 0.86, 0.0, 1.18, "なーんてね。"),
    ("climax_twist", 7, 1.04, 0.0, 1.20, "ちょっとおどろかせてみただけなのだ！ ほら、そのカードを、よーく見てほしいのだ！"),
    ("climax_true_lead", 3, 0.95, 0.0, 1.18, "これが、本当の答えなのだ！ きみが最初に心の中でとなえた数字は！"),
    ("climax_direct_lead", 22, 0.88, 0.0, 1.12, "きみの心の奥に、はっきりと刻まれていた数字。それは。"),
    ("climax_victory", 1, 1.00, 0.0, 1.18, "えへへ、びっくりしたかな？ てんさいマジシャン、ずんだもんに、隠し事はできないのだー！"),
    ("climax_lucky_fake", 3, 1.05, 0.0, 1.22, "えっ、ほんとに！？ わざとちょっとズラす予定だったのに、きみの心の方が先に書き換わっちゃったのだ！？ すごすぎるのだ！"),

    # 救済＆フィナーレ
    ("recover_noise", 38, 0.94, 0.0, 1.12, "むむっ？ きみの心から、すこしノイズが聞こえるのだ。もしかして、カードの見落としがあったかな？ でも大丈夫、ぼくには候補が見えているのだ！"),
    ("recover_ask", 3, 0.98, 0.0, 1.12, "この中に、きみの思い浮かべた数字があるはずなのだ！ 心の中でねんじながら、そっと教えてほしいのだ！"),
    ("recover_invalid", 76, 1.00, 0.0, 1.18, "あれれっ、心の電波がこんせんしちゃったのだ！ 2枚以上見落としがあったかもなのだ。ごめんね、もう一回だけ最初からチャレンジしてほしいのだ！"),
    ("finale_applause", 1, 1.02, 0.0, 1.22, "わーい、たくさんの拍手、ありがとうなのだー！ またいつでも、ぼくのショーに遊びにきてほしいのだ！"),
    ("finale_secret", 7, 1.02, 0.0, 1.18, "だーめなのだ！ マジシャンは絶対にタネを明かさないのだ！ でもヒントだけ。7枚のカードは、特別な魔法のあんごうでつながっているのだよ！"),
    ("replay_start", 3, 1.02, 0.0, 1.15, "おかわりマジックなのだ！ こんどは別の数字を、1から100の中から思い浮かべるのだ。準備はいいかな？"),
]


def find_onnxruntime_dll(env_dir: Path) -> Path:
    candidates = list(env_dir.rglob("voicevox_onnxruntime*.dll")) + list(env_dir.rglob("onnxruntime*.dll"))
    if not candidates:
        raise FileNotFoundError(f"ONNX Runtime DLL not found under {env_dir}")
    return candidates[0]


def find_dict_dir(env_dir: Path) -> Path:
    for p in env_dir.rglob("open_jtalk_dic_utf_8*"):
        if p.is_dir():
            return p
    raise FileNotFoundError(f"OpenJTalk dict dir not found under {env_dir}")


def wav_bytes_to_mp3(wav_bytes: bytes, out_mp3: Path):
    out_mp3.parent.mkdir(parents=True, exist_ok=True)
    tmp_mp3 = out_mp3.with_suffix(".tmp.mp3")
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "wav", "-i", "pipe:0",
        "-ac", "1", "-ar", "24000", "-b:a", "48k",
        str(tmp_mp3),
    ]
    subprocess.run(cmd, input=wav_bytes, check=True)
    tmp_mp3.replace(out_mp3)


def worker_process(worker_id: int, env_dir_str: str, tasks: list, vvm_names: list):
    env_dir = Path(env_dir_str)
    ort_dll = find_onnxruntime_dll(env_dir)
    dict_dir = find_dict_dir(env_dir)

    ort = Onnxruntime.load_once(filename=str(ort_dll))
    ojt = OpenJtalk(dict_dir)
    synth = Synthesizer(ort, ojt, cpu_num_threads=2)

    loaded_styles = set()
    for name in vvm_names:
        matches = list(env_dir.rglob(name))
        if not matches:
            continue
        with VoiceModelFile.open(matches[0]) as model:
            for meta in model.metas:
                for st in meta.styles:
                    loaded_styles.add(st.id)
            synth.load_voice_model(model)

    done = 0
    for item in tasks:
        out_mp3 = Path(item["out"])
        if out_mp3.exists() and out_mp3.stat().st_size > 500:
            done += 1
            continue
        spk = item["spk"] if item["spk"] in loaded_styles else 3
        q = synth.create_audio_query(item["text"], spk)
        q.speed_scale = item["speed"]
        q.pitch_scale = item["pitch"]
        q.intonation_scale = item["intonation"]
        q.volume_scale = 1.05
        q.pre_phoneme_length = 0.04
        q.post_phoneme_length = 0.06
        wav = synth.synthesis(q, spk)
        wav_bytes_to_mp3(wav, out_mp3)
        done += 1
        if done % 10 == 0 or done == len(tasks):
            print(f"[W{worker_id}] {done}/{len(tasks)} ({out_mp3.name})", flush=True)
    return done


def main():
    if len(sys.argv) < 3:
        print("Usage: python generate_voices.py <voicevox_env_dir> <audio_output_dir>")
        sys.exit(1)

    env_dir = Path(sys.argv[1])
    out_dir = Path(sys.argv[2])
    lines_dir = out_dir / "lines"
    reveal_dir = out_dir / "reveal"
    lines_dir.mkdir(parents=True, exist_ok=True)
    reveal_dir.mkdir(parents=True, exist_ok=True)

    # 未生成タスクを収集
    all_tasks = []
    for lid, spk, spd, pit, into, txt in LINES:
        out_mp3 = lines_dir / f"{lid}.mp3"
        if not (out_mp3.exists() and out_mp3.stat().st_size > 500):
            all_tasks.append({
                "out": str(out_mp3),
                "spk": spk,
                "speed": spd,
                "pitch": pit,
                "intonation": into,
                "text": txt,
            })

    for n in range(1, 101):
        out_mp3 = reveal_dir / f"reveal_{n:03d}.mp3"
        if not (out_mp3.exists() and out_mp3.stat().st_size > 500):
            all_tasks.append({
                "out": str(out_mp3),
                "spk": 3,
                "speed": 0.96,
                "pitch": 0.0,
                "intonation": 1.24,
                "text": f"{n}、なのだー！",
            })

    print(f"[INFO] Pending tasks: {len(all_tasks)} (skipping already generated)", flush=True)
    if all_tasks:
        # 2ワーカーに交互配分（負荷均等化）
        buckets = [all_tasks[0::2], all_tasks[1::2]]
        # lines が含まれるバケットは 0,5,15.vvm、数字だけなら 0.vvm のみで高速化
        with ProcessPoolExecutor(max_workers=2) as ex:
            futs = []
            for wid, b in enumerate(buckets, 1):
                if not b:
                    continue
                vvms = ["0.vvm", "5.vvm", "15.vvm"] if any(x["spk"] not in (1, 3, 5, 7) for x in b) else ["0.vvm"]
                futs.append(ex.submit(worker_process, wid, str(env_dir), b, vvms))
            for f in as_completed(futs):
                print(f"[INFO] Worker finished: {f.result()} files", flush=True)

    lines_cnt = len(list(lines_dir.glob("*.mp3")))
    reveal_cnt = len(list(reveal_dir.glob("*.mp3")))
    total_bytes = sum(p.stat().st_size for p in out_dir.rglob("*.mp3"))
    print(f"[DONE] lines={lines_cnt}/43, reveal={reveal_cnt}/100, Total MP3 size: {total_bytes / (1024*1024):.2f} MB", flush=True)


if __name__ == "__main__":
    main()
