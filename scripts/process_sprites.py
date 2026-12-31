"""
生成したマジシャン・ずんだもん立ち絵の純白背景(#FFFFFF)を
外周フラッドフィル＋アンチエイリアス（エッジフェザー）で綺麗に透過PNG化し、
Web配信向けにサイズ最適化するスクリプト。
あわせてステージ背景・カード裏面も最適化して assets/images/ へ配置する。
"""

import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image


def remove_white_background(img_path: Path, out_path: Path, max_height: int = 960):
    img = Image.open(img_path).convert("RGBA")
    arr = np.array(img, dtype=np.uint8)
    h, w, _ = arr.shape

    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)

    # 純白に近い背景候補マスク（輝度が高く、彩度が低いピクセル）
    # キャラクターの白いシャツ・手袋は濃い輪郭線(線画)に囲まれているため、
    # 画像の四辺外周からのフラッドフィルなら内側の白には侵入しない！
    max_c = np.maximum(np.maximum(r, g), b)
    min_c = np.minimum(np.minimum(r, g), b)
    chroma = max_c - min_c
    is_near_white = (min_c >= 232) & (chroma <= 22)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()

    # 外周4辺の白ピクセルをシードにする
    for x in range(w):
        if is_near_white[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_near_white[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_near_white[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_near_white[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    # 腕の隙間やマントと体の間の「閉じた白い背景領域」も検出（明るさ>=246かつ面積がある程度大きい外周寄りでない純白領域）
    # ※白いシャツや手袋は影や色味があるため純白(>=250)の大面積にはなりにくいが、安全のため四辺からフラッドフィル＋
    #   さらに境界のアンチエイリアス縁の白かぶりをソフトに除去する
    dirs = [(-1, 0), (1, 0), (0, -1), (0, 1)]
    while q:
        cy, cx = q.popleft()
        for dy, dx in dirs:
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_near_white[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # 追加：完全に純白（R,G,B >= 248）で、かつ周囲に線画で囲まれた「腕と体の間の抜け穴」候補を小チェック
    # （シャツのハイライト等を消さないよう、幅・高さ15px以上の連続領域かつ平均RGB>=251の領域だけ透過）
    pure_white = (min_c >= 248) & (chroma <= 6) & (~visited)
    checked = np.zeros((h, w), dtype=bool)
    ys, xs = np.where(pure_white)
    for sy, sx in zip(ys, xs):
        if checked[sy, sx]:
            continue
        comp = []
        cq = deque([(sy, sx)])
        checked[sy, sx] = True
        while cq:
            cy, cx = cq.popleft()
            comp.append((cy, cx))
            for dy, dx in dirs:
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < h and 0 <= nx < w and not checked[ny, nx] and pure_white[ny, nx]:
                    checked[ny, nx] = True
                    cq.append((ny, nx))
        if len(comp) >= 400:
            # この領域の平均輝度と位置を確認（顔やシャツのど真ん中を避けつつ、完全に253以上の純白穴を抜く）
            cys = [p[0] for p in comp]
            cxs = [p[1] for p in comp]
            mean_min = float(np.mean(min_c[cys, cxs]))
            if mean_min >= 252.0:
                for cy, cx in comp:
                    visited[cy, cx] = True
                    # 周囲の232以上も少しだけ広げる
                    for dy, dx in dirs:
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and is_near_white[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True

    alpha = np.where(visited, 0, 255).astype(np.uint8)

    # エッジの白フリンジ軽減（透過領域に隣接する1〜2pxの明るいピクセルを半透明化）
    padded = np.pad(visited, 1, mode="constant", constant_values=True)
    adj1 = (
        padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]
        | padded[:-2, :-2] | padded[:-2, 2:] | padded[2:, :-2] | padded[2:, 2:]
    )
    edge1 = adj1 & (~visited)
    # 明るい白エッジほど透過度を上げる
    luma = (0.299 * r + 0.587 * g + 0.114 * b)
    edge_soft = edge1 & (luma >= 200) & (chroma <= 35)
    alpha[edge_soft] = np.clip((255 - luma[edge_soft]) * 4.2, 0, 255).astype(np.uint8)

    arr[:, :, 3] = alpha
    out_img = Image.fromarray(arr, mode="RGBA")

    # 下端はキャラが切れている位置なのでそのまま保ち、左右・上端の余白を適度にトリミングしつつ統一感維持
    bbox = out_img.getbbox()
    if bbox:
        # キャラクター位置が表情差分でガタつかないよう、元の画像比率を活かしつつリサイズのみ行う
        pass

    if h > max_height:
        new_w = int(w * (max_height / h))
        out_img = out_img.resize((new_w, max_height), Image.Resampling.LANCZOS)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_img.save(out_path, format="PNG", optimize=True)
    print(f"[SPRITE] {img_path.name} -> {out_path} ({out_img.size}, {out_path.stat().st_size // 1024} KB)")


def optimize_jpeg_or_png(src: Path, dst: Path, max_dim: int, fmt: str = "WEBP"):
    img = Image.open(src).convert("RGB")
    w, h = img.size
    if max(w, h) > max_dim:
        scale = max_dim / max(w, h)
        img = img.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)
    dst.parent.mkdir(parents=True, exist_ok=True)
    if fmt == "JPEG":
        img.save(dst, format="JPEG", quality=88, optimize=True)
    elif fmt == "PNG":
        img.save(dst, format="PNG", optimize=True)
    else:
        img.save(dst, format="WEBP", quality=88)
    print(f"[ASSET] {src.name} -> {dst} ({img.size}, {dst.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    # コマンドライン引数でバッチ処理
    # 例: python process_sprites.py sprite <in> <out>
    #     python process_sprites.py bg <in> <out>
    #     python process_sprites.py card <in> <out>
    mode = sys.argv[1]
    src = Path(sys.argv[2])
    dst = Path(sys.argv[3])
    if mode == "sprite":
        remove_white_background(src, dst, max_height=920)
    elif mode == "bg":
        optimize_jpeg_or_png(src, dst, max_dim=1600, fmt="JPEG")
    elif mode == "card":
        optimize_jpeg_or_png(src, dst, max_dim=720, fmt="JPEG")
