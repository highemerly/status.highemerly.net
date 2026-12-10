# お知らせ

ステータスページ上部の「お知らせ」欄の中身。1 件 1 ファイル。

## いちばん短い書き方

必須は `title` と `level`（`info` / `maintenance` / `incident`）だけ。
公開時刻はコミットした時刻になり、30 日後に自動で消える。英語は無くてよい。

```
---
title: メディアが表示されない
level: incident
---
原因を調べています。
```

## スマホから出す

1. ブラウザで <https://github.com/highemerly/status.highemerly.net/tree/main/announcements> を開く
2. **Add file → Create new file**。ファイル名は `2026-12-10-media.md` のように日付から始める
3. 上の形を貼って書き換え、**Commit changes**（main に直接でよい）

日本語入力のまま打つと `：` が全角になり、Deploy が止まる。キーと `:` は半角で。

## 雛形から出す（期間・カテゴリ・英語も書く場合）

1. [`_template.md`](_template.md) をコピーして `YYYY-MM-DD-<内容>.md` を作る
   （例: `2026-12-12-handon-db-maintenance.md`。ファイル名が id になる）
2. main にコミットする。GitHub の Web 画面（スマホ可）から直接コミットしてよい
3. Deploy ワークフロー（約 40 秒）のあと、1 分以内（CloudFront の `s-maxage`）にページに出る

## 直す・消す

- 直す: ファイルを編集してコミット
- 消す: ファイルを削除してコミット。**普通は消さなくてよい**。`expires` を過ぎると自動で出なくなる
- 障害が復旧したら `ends` を書き足すと「復旧」と表示され、24 時間後に消える

## 書き方を誤ったとき

Deploy が失敗し、Actions の画面に原因（ファイル名と行）が出る。
**失敗している間は他の変更も反映されない**ので、すぐ直すこと。
お知らせが黙って載らないことを防ぐため、意図的に失敗させている。

手元で確かめるには `node scripts/build-announcements.js`。

キーの一覧と時刻の書き方は [`scripts/build-announcements.js`](../scripts/build-announcements.js) の冒頭にある。
