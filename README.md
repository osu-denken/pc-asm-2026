# パソコンを組み立てよう！
机に置いたパーツカードの QR をカメラにかざして、マザボにパーツを取り付けていくゲーム。
PWA なので、一度開けばインターネットがなくても動く。

## 開発
```sh
npm install
npm run dev      # 開発サーバー
npm run build    # dist/ に出力
npm run preview  # ビルド結果の確認
```

`main` に push すると GitHub Actions で GitHub Pages にデプロイされる
（リポジトリの Settings > Pages > Source を「GitHub Actions」にしておく）。

## 会場での使い方
1. ネットのある所で一度 Pages の URL を開く（オフライン用にキャッシュされる）
2. Chrome / Edge の「アプリをインストール」でインストールしておくと全画面で起動できる
3. QR カードはスタート画面右下の「QRカード印刷」から印刷

テスト用に、数字キー 1〜5 で QR を読み取ったのと同じ動きになる。

## データ
| ファイル | 内容 |
|---|---|
| `src/data/parts.json` | 制限時間、マザボ画像、パーツ（名前・説明・画像上の範囲 %） |
| `src/data/config.json` | 結果画面から戻るまでの秒数、ランキング表示件数 |
| `public/img/` | マザボ画像（空 / パーツ入り / SSD 入り） |

QR の中身は `PART:種類:ID`（例 `PART:CPU:001`）。種類は `parts.json` のキーで、入れる場所を表す。
ストレージは ID で中身を区別し、`PART:STORAGE:001` がハードディスク、`PART:STORAGE:002` が SSD。どちらを入れても正解。

## ランキング
- クリアした記録はブラウザ（localStorage）に保存される
- スタート画面右下の「ランキングを書き出す」で CSV に書き出せる
- `VITE_SYNC_URL` / `VITE_SYNC_TOKEN` を設定すると、ネットにつながっている時だけ Cloudflare D1 に同期する
  （ローカルは `.env`、Pages は リポジトリの Actions Variables に設定）

### 同期用 Worker のセットアップ
```sh
cd worker
npx wrangler d1 create pc-asm-ranking      # 出力の database_id を wrangler.toml に書く
npx wrangler d1 execute pc-asm-ranking --remote --file=schema.sql
npx wrangler secret put TOKEN              # VITE_SYNC_TOKEN と同じ値
npx wrangler deploy                        # 出た URL を VITE_SYNC_URL に設定
```
