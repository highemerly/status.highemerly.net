#!/usr/bin/env node
/**
 * お知らせを手元で確かめる。本番と同じ変換とビルドを通し、S3 と同じ振る舞いのサーバーで開く。
 *
 *   npm run preview                  # 本物（announcements/*.md）＋ダミー
 *   npm run preview -- --no-dummies  # 本物だけ（書きかけのお知らせを確かめる）
 *   npm run preview -- --port 4001
 *
 * ダミーは、今の時刻から逆算した時刻を書いた md を tmp/preview-announcements/ に作る
 * （予定・対応中・モニタリング中・復旧・期限切れ・去年・予約投稿）。本物と同じ build-announcements.js を通るので、
 * 書き方の誤りもここで分かる。tmp/ は .gitignore 済みで、コミットされることはない。
 *
 * まだコミットしていない announcements/*.md も読む（時刻は今になる）。
 * 出す前にここで見た目を確かめてから、コミットするとよい。
 *
 * npm run dev では確かめられない。お知らせのページへのリンクは /announcements/<id>.html だが、
 * next dev は .html の付かない URL でしか返さないため。
 */

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const DUMMY_DIR = path.join(ROOT, 'tmp/preview-announcements');
const OUT = path.join(ROOT, 'out');

const args = process.argv.slice(2);
const withDummies = !args.includes('--no-dummies');
const portArg = args.indexOf('--port');
const PORT = portArg >= 0 ? Number(args[portArg + 1]) : 4000;

/* ------------------------------------------------------------------ *
 * 1. ダミーのお知らせ
 * ------------------------------------------------------------------ */

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
// 10 分単位に丸める。見た目が実際の投稿に近くなる
const base = Math.floor(Date.now() / (10 * MIN)) * 10 * MIN;
/** 日本時間の `YYYY-MM-DD HH:MM`（build-announcements.js が日本時間として読む形） */
const at = (offset) => new Date(base + offset + 9 * HOUR).toISOString().slice(0, 16).replace('T', ' ');

const DUMMIES = {
  // 対応中。affects で「一部で問題」になり、続報が 1 件ある
  'preview-ongoing': `---
title: （ダミー）メディアが表示されない
title_en: (Dummy) Media not loading
level: incident
published: ${at(-40 * MIN)}
category: handon-club
affects: handon-media
---
画像や動画が表示されにくくなっています。原因を調べています。
<!-- en -->
Images and videos may fail to load. We are investigating.

--- ${at(-15 * MIN)}
ストレージの障害でした。切り替えています。
<!-- en -->
A storage failure. We are switching over.
`,

  // モニタリング中。affects は効かず、本文の URL はリンクになる
  'preview-monitoring': `---
title: （ダミー）検索が使えない
level: incident
published: ${at(-3 * HOUR)}
category: handon-club
affects: handon-search
impact: down
---
検索が使えません。

--- ${at(-20 * MIN)} 監視中
検索は使えるようになりました。詳しくは https://status.vultr.com/#NRT をご覧ください。
`,

  // 予定。始まると「実施中」になり、期間中は停止と表示される
  'preview-scheduled': `---
title: （ダミー）データベースのメンテナンス
title_en: (Dummy) Database maintenance
level: maintenance
published: ${at(-1 * HOUR)}
starts: ${at(30 * HOUR)}
ends: ${at(32 * HOUR)}
category: hiyoko-club
affects: hiyoko-club
impact: down
---
作業中はひよこスキーが使えなくなります。
`,

  // 復旧済み。復旧の 24 時間後までトップに残る。affects はもう効かない
  'preview-resolved': `---
title: （ダミー）投稿の反映が遅れている
level: incident
published: ${at(-6 * HOUR)}
category: hosteka
affects: hosteka-web
impact: down
---
投稿の反映が遅れています。

--- ${at(-5 * HOUR)} 復旧
復旧しました。
`,

  // 期間の無いお知らせ
  'preview-info': `---
title: （ダミー）ステータスページを新しくしました
title_en: (Dummy) New status page
level: info
published: ${at(-2 * DAY)}
---
過去のお知らせも見られるようになりました。
`,

  // 期限切れ。トップには出ず、過去のお知らせにだけ出る
  'preview-expired': `---
title: （ダミー）サーバーの移設
level: maintenance
published: ${at(-40 * DAY)}
starts: ${at(-38 * DAY)}
ends: ${at(-38 * DAY + 2 * HOUR)}
category: shamezo
---
サーバーを移設します。

--- ${at(-38 * DAY + 90 * MIN)} 完了
予定より早く終わりました。
`,

  // 去年。一覧では年の見出しが分かれ、個別ページの時刻に年が付く
  'preview-last-year': `---
title: （ダミー）去年の障害
level: incident
published: ${at(-400 * DAY)}
---
全サービスが停止しています。

--- ${at(-400 * DAY + 3 * HOUR)} 復旧
復旧しました。
`,

  // 予約投稿。トップにも一覧にも出ない（個別ページの URL を直接開けば見える）
  'preview-future': `---
title: （ダミー）予約投稿
level: info
published: ${at(3 * HOUR)}
---
3 時間後に出るお知らせです。
`,
};

fs.rmSync(DUMMY_DIR, { recursive: true, force: true });
if (withDummies) {
  fs.mkdirSync(DUMMY_DIR, { recursive: true });
  for (const [id, source] of Object.entries(DUMMIES)) {
    fs.writeFileSync(path.join(DUMMY_DIR, `${id}.md`), source);
  }
}

/* ------------------------------------------------------------------ *
 * 2. ビルド（本番と同じ npm run build）
 * ------------------------------------------------------------------ */

const run = (cmd, cmdArgs, env = {}) =>
  execFileSync(cmd, cmdArgs, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } });

try {
  // トップの稼働状況はダミー（本番は Lambda が書く data/status.v1.json）
  run('node', ['scripts/dev-data.js']);
  run('npm', ['run', 'build'], withDummies ? { ANNOUNCEMENTS_PREVIEW_DIR: DUMMY_DIR } : {});
} catch {
  console.error('\nビルドに失敗しました。上のエラーを見てください（本番の Deploy でも同じように失敗します）');
  process.exit(1);
}

/* ------------------------------------------------------------------ *
 * 3. out/ を S3 と同じように配る
 * ------------------------------------------------------------------ */

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

http
  .createServer((req, res) => {
    let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    // CloudFront の既定ルートオブジェクトは / だけ。/foo/ に index.html は返さない（本番と同じ）
    if (pathname === '/') pathname = '/index.html';
    const file = path.join(OUT, path.normalize(pathname));
    if (!file.startsWith(OUT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      // 本番の S3（REST エンドポイント）も、無いファイルには 403 を返す
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(`403: ${pathname} は無い（本番でも開けない）\n`);
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, '127.0.0.1', () => {
    const url = `http://localhost:${PORT}`;
    const ids = JSON.parse(fs.readFileSync(path.join(OUT, 'content/announcements.json'), 'utf-8'))
      .announcements.map((a) => a.id);
    console.log(`\nプレビュー: ${url}/`);
    console.log(`  過去のお知らせ: ${url}/announcements.html`);
    for (const id of ids) console.log(`  ${url}/announcements/${id}.html`);
    console.log('\n止めるときは Ctrl+C');
  });
