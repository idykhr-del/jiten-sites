# jiten-sites

2つの静的な解説サイトのソースです。各フォルダをそのまま配信します（配信側でのビルドは不要）。

- `naze-sekaishi/` … なぜで読む世界史
- `eigo-phrase/` … それ英語で何て言う？

各フォルダの中身:

- `app.html` … 画面のもと（1ファイルで動く版。`#q-記事ID` のようなアドレスで表示）
- `data.json` … 公開中の記事
- `queue.json` … まだ公開していない記事の作り置き
- `site.json` … サイトのアドレスと名前（Cloudflare で決まったアドレスに合わせて直す）
- `index.html`、`q/`・`p/`・`c/` などのフォルダ、`sitemap.xml`、`robots.txt` … `tools/build_static.js` が作る、検索エンジン向けのページ（手で直さない）

## 検索エンジン向けのページ

1ページずつ本文の入ったHTMLを作るので、Googleが記事ごとに見つけられます（タイトル・説明文・正規URL・記事の構造化データ・サイトマップつき）。

```
node tools/build_static.js naze-sekaishi
node tools/build_static.js eigo-phrase
```

`site.json` の `url` が実際のアドレスと違うと、サイトマップと正規URLがずれます。Cloudflare のプロジェクト名を変えた場合はここも直して、作り直してください。

## 動画の埋め込み（なぜで読む世界史）

記事の「動画で見る」欄は、`data.json` の記事に `video`（シリーズ名）と `yt`（`{"id": YouTubeの動画ID, "t": 動画タイトル}` の配列）の両方があるときだけ表示されます。動画がまだない記事は `yt` を入れなければ欄ごと出ません。

## 記事の追加

`queue.json` の先頭の記事を1本だけ `data.json` に移し、続けてページも作り直します。

```
python3 tools/publish_next.py naze-sekaishi 2026-12-15
python3 tools/publish_next.py eigo-phrase 2026-12-15
```

`.github/workflows/daily-publish.yml` が毎日 7:41（日本時間）に両サイトで1本ずつ公開して push します。作り置きが無くなったら何もしません。配信側（Cloudflare Pages）はコミットごとに更新します。
