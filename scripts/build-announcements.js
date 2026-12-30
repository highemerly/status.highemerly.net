#!/usr/bin/env node
/**
 * announcements/*.md を読み、public/content/announcements.json を作る。
 * `npm run build` の prebuild で自動的に走り、Next の静的エクスポートで
 * out/content/announcements.json として S3 に載る。
 *
 *   node scripts/build-announcements.js
 *
 * 1 件 1 ファイル。ファイル名（拡張子を除く）が id で、パーマリンク
 * /announcements/<id>.html になる。URL に使うので英小文字・数字・ハイフンだけにする。
 * 名前を変えるとリンクが切れる。
 * `_` で始まるファイルと README.md は読まない（雛形と説明用）。
 * 書き方の見本は announcements/_sample-*.md（掲載されないが、scripts/verify-announcements.js が毎回検証する）。
 *
 *   ---
 *   title: メディアが表示されない
 *   level: incident
 *   affects: handon-media
 *   ---
 *   原因を調べています。
 *
 *   ---
 *   ストレージの障害でした。切り替えています。
 *
 *   --- 復旧
 *   復旧しました。
 *
 * | キー | 必須 | 意味 |
 * |---|---|---|
 * | title | ○ | 見出し |
 * | title_en | | 英語の見出し |
 * | level | ○ | info / maintenance / incident |
 * | published | | この時刻から表示する（未来にすれば予約投稿）。省略するとファイルを最初にコミットした時刻 |
 * | starts / ends | | 作業・障害の期間。あれば「予定・実施中・終了」を出し分ける。incident は starts を省くと published |
 * | expires | | 表示をやめる時刻 |
 * | category | | config/services.json のカテゴリ id |
 * | affects | | 状態を上書きするサービス id かカテゴリ id（カンマ区切り）。期間中だけ効く |
 * | impact | | affects の状態。degraded（一部で問題、既定）か down（停止） |
 *
 * ヘッダの中で `#` から始まる行はコメントとして読み飛ばす（行末のコメントは書けない）。
 *
 * ■ 続報（スレッド）
 * 本文の途中に `---` だけの行を書くと、そこから先が続報になる。
 * 続報の時刻は、その `---` の行を書き足したコミットの時刻（git blame）。
 * `--- 2026-12-10 23:40` と書けば、その時刻を使う。
 * `--- 復旧`（`完了` `終了` も可）と書くと、その時刻が ends になる。ヘッダの ends より優先する
 * （予定より早く・遅く終わった実績を書くため）。
 * `--- 監視中` と書くと、直ったが再発を警戒している段階として「モニタリング中」と表示する。
 * その時刻で affects の上書きも終わる。再発したら `--- 対応中` で戻す（上書きも戻る）。
 * 英語は各続報の中で `<!-- en -->` から先に書く。
 *
 * ■ 状態の上書き（affects）
 * 観測は正常でも、期間中は affects のサービスを impact の状態として表示する。
 * 期間は starts（無ければ published）から ends（無ければ expires）まで。`--- 監視中` の間は効かない。
 * 観測のほうが悪ければ観測を優先する。履歴のバー（観測値）は書き換えない。
 *
 * ■ 時刻
 * `YYYY-MM-DD HH:MM`（`T` 区切りや秒付きも可）か `YYYY-MM-DD` なら日本時間として読む。
 * 他の書き方をするときはタイムゾーン（`Z` や `+09:00`）を必ず付ける。
 * Actions のランナーは UTC なので、暗黙の解釈に任せると 9 時間ずれる。
 *
 * published や続報の時刻を省いたときは git の履歴を読む。
 * 浅いクローンでは分からないので、Deploy は fetch-depth: 0 で取得する。
 * まだコミットしていないファイル・行（手元での確認）は、今の時刻を使う。
 *
 * expires を省略すると、ends があればその 24 時間後、無ければ最後の投稿から 30 日後になる。
 * 表示期間の判定はブラウザが行うので、期限切れを消すためのデプロイは要らない。
 *
 * ■ 過去のお知らせ
 * expires はトップページに出す期限で、過ぎても JSON には残す。過去のお知らせの一覧
 * （/announcements.html）と各お知らせのページ（/announcements/<id>.html）が同じ JSON を
 * ビルド時に読んで作られる。ファイルは消さない（消すとページも消え、リンクが切れる）。
 *
 * 書き方の誤りはビルドを失敗させる。黙って載らないのがいちばん困るため。
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const SOURCE_DIR = path.join(ROOT, 'announcements');
const OUTPUT = path.join(ROOT, 'public/content/announcements.json');
const SERVICES = path.join(ROOT, 'config/services.json');

const LEVELS = ['info', 'maintenance', 'incident'];
const IMPACTS = ['degraded', 'down'];
const KEYS = [
  'title', 'title_en', 'level', 'published', 'starts', 'ends', 'expires', 'category', 'affects', 'impact',
];
const CLOSING_WORDS = ['復旧', '完了', '終了'];
const MONITORING_WORD = '監視中';
const REOPENING_WORD = '対応中';
const STATE_WORDS = [...CLOSING_WORDS, MONITORING_WORD, REOPENING_WORD];
const HOUR = 3600 * 1000;
const DEFAULT_AFTER_ENDS = 24 * HOUR;
const DEFAULT_AFTER_LAST_POST = 30 * 24 * HOUR;
const EN_SEPARATOR = /^<!--\s*en\s*-->\s*$/m;
const UPDATE_SEPARATOR = /^---(?:[ \t]+(.*?))?[ \t]*$/;

/** ファイル名（id）は URL になる。大文字や日本語・空白はエンコードされて読めないので断る */
const ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;
function checkId(id) {
  if (!ID_PATTERN.test(id)) {
    throw new Error(`ファイル名は英小文字・数字・ハイフンだけにする（URL になるため）。例: 2026-12-10-media.md`);
  }
}

/** 時刻をミリ秒にする。タイムゾーンの無い書き方は日本時間とみなす */
function parseTime(value, key) {
  let text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    text += 'T00:00:00+09:00';
  } else if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(text)) {
    text = text.replace(' ', 'T') + (text.length === 16 ? ':00' : '') + '+09:00';
  } else if (!/(Z|[+-]\d{2}:\d{2})$/.test(text)) {
    throw new Error(`${key}: タイムゾーンが無い（"YYYY-MM-DD HH:MM" か、末尾に +09:00 を付ける）: ${value}`);
  }
  const ms = Date.parse(text);
  if (Number.isNaN(ms)) throw new Error(`${key}: 時刻として読めない: ${value}`);
  return ms;
}

/** 前後の引用符を外す。GitHub のプレビューで YAML として崩れないよう引用符で囲んでもよい */
function unquote(value) {
  const v = value.trim();
  if (v.length >= 2 && (v[0] === '"' || v[0] === "'") && v[v.length - 1] === v[0]) {
    return v.slice(1, -1);
  }
  return v;
}

/** `ja` だけなら文字列、`en` もあればオブジェクト（lib/types.ts の Localized） */
function localized(ja, en) {
  if (!ja) return undefined;
  return en ? { ja, en } : ja;
}

/** 本文 1 区画を日英に分ける */
function splitBody(lines) {
  const [ja, en = ''] = lines.join('\n').split(EN_SEPARATOR);
  return localized(ja.trim(), en.trim());
}

/** `affects` を、カテゴリ id を展開したサービス id の一覧にする */
function resolveAffects(value, config) {
  const tokens = value.split(/[,、\s]+/).filter(Boolean);
  if (tokens.length === 0) throw new Error('affects が空');
  if (!config) return tokens;
  const result = new Set();
  for (const token of tokens) {
    const inCategory = config.services.filter((s) => s.categoryId === token).map((s) => s.id);
    if (inCategory.length > 0) inCategory.forEach((id) => result.add(id));
    else if (config.services.some((s) => s.id === token)) result.add(token);
    else throw new Error(`affects のサービス・カテゴリが config/services.json に無い: ${token}`);
  }
  return [...result];
}

/**
 * 1 ファイルぶんを解析する。戻り値は lib/types.ts の Announcement。
 *
 * ctx（すべて省略可）:
 *   config            config/services.json の中身。あればカテゴリと affects の存在を確かめる
 *   defaultPublished  published を省いたときに呼ぶ関数（ミリ秒）。無ければ published は必須
 *   lineTime          行番号（1 始まり）→ その行を書いたコミットの時刻（ミリ秒）。
 *                     無ければ続報の時刻は必須
 */
function parseAnnouncement(id, source, ctx = {}) {
  const lines = source.replace(/^﻿/, '').replace(/\r\n/g, '\n').split('\n');
  if (lines[0].trimEnd() !== '---') throw new Error('先頭に --- で囲んだヘッダが無い');
  const close = lines.findIndex((l, i) => i > 0 && l.trimEnd() === '---');
  if (close < 0) throw new Error('先頭に --- で囲んだヘッダが無い（閉じる --- が無い）');

  const meta = {};
  for (const line of lines.slice(1, close)) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    const sep = line.indexOf(':');
    if (sep < 0) throw new Error(`ヘッダの行が "キー: 値" になっていない: ${line}`);
    const key = line.slice(0, sep).trim();
    if (!KEYS.includes(key)) throw new Error(`知らないキー: ${key}（使えるのは ${KEYS.join(', ')}）`);
    if (key in meta) throw new Error(`キーが重複している: ${key}`);
    meta[key] = unquote(line.slice(sep + 1));
  }

  if (!meta.title) throw new Error('title が無い');
  if (!LEVELS.includes(meta.level)) {
    throw new Error(`level は ${LEVELS.join(' / ')} のどれか: ${meta.level ?? '（無い）'}`);
  }
  if (!meta.published && !ctx.defaultPublished) throw new Error('published が無い');
  const categoryIds = ctx.config?.categories.map((c) => c.id);
  if (meta.category && categoryIds && !categoryIds.includes(meta.category)) {
    throw new Error(`category が config/services.json に無い: ${meta.category}（あるのは ${categoryIds.join(', ')}）`);
  }
  if (meta.impact && !meta.affects) throw new Error('impact は affects と一緒に書く');
  if (meta.impact && !IMPACTS.includes(meta.impact)) {
    throw new Error(`impact は ${IMPACTS.join(' / ')} のどちらか: ${meta.impact}`);
  }
  const affects = meta.affects ? resolveAffects(meta.affects, ctx.config) : undefined;

  const published = meta.published ? parseTime(meta.published, 'published') : ctx.defaultPublished();

  // 本文を `---` の行で区切る。先頭の区画が最初の投稿、以降が続報
  const sections = [{ lineNo: null, label: '', lines: [] }];
  lines.slice(close + 1).forEach((line, i) => {
    const m = line.match(UPDATE_SEPARATOR);
    if (m) sections.push({ lineNo: close + 2 + i, label: (m[1] ?? '').trim(), lines: [] });
    else sections[sections.length - 1].lines.push(line);
  });

  let closedAt;
  const updates = sections.slice(1).map((section) => {
    let label = section.label;
    const word = STATE_WORDS.find((w) => label === w || label.endsWith(` ${w}`));
    if (word) label = label.slice(0, -word.length).trim();

    let at;
    if (label) {
      at = parseTime(label, `${section.lineNo} 行目の続報`);
    } else if (ctx.lineTime) {
      at = ctx.lineTime(section.lineNo);
    } else {
      throw new Error(`${section.lineNo} 行目の続報に時刻が無い`);
    }
    if (at < published) throw new Error(`${section.lineNo} 行目の続報が published より前になっている`);

    const body = splitBody(section.lines);
    if (!body && !word) throw new Error(`${section.lineNo} 行目の続報に本文が無い`);
    const closes = CLOSING_WORDS.includes(word);
    if (closes) {
      if (closedAt !== undefined) throw new Error(`${CLOSING_WORDS.join('・')} は 1 回だけ書ける`);
      closedAt = at;
    }
    return { at, body, word, closes: closes || undefined };
  });
  updates.sort((a, b) => a.at - b.at);
  // 監視中と対応中は何度でも行き来できる。最後に書いたほうが今の段階
  const lastState = updates.filter((u) => u.word && !u.closes).at(-1);
  const monitoringAt = lastState?.word === MONITORING_WORD ? lastState.at : undefined;

  const starts = meta.starts
    ? parseTime(meta.starts, 'starts')
    : meta.level === 'incident'
      ? published // 障害は出した時点で起きている
      : undefined;
  // 続報の「復旧」は実績なので、ヘッダの予定より優先する
  const ends = closedAt ?? (meta.ends ? parseTime(meta.ends, 'ends') : undefined);
  if (starts !== undefined && ends !== undefined && ends < starts) {
    throw new Error('ends が starts より前になっている');
  }
  const lastPost = updates.length > 0 ? updates[updates.length - 1].at : published;
  const expires = meta.expires
    ? parseTime(meta.expires, 'expires')
    : ends !== undefined
      ? Math.max(ends, lastPost) + DEFAULT_AFTER_ENDS
      : lastPost + DEFAULT_AFTER_LAST_POST;
  if (expires <= published) throw new Error('expires が published 以前になっている');

  const iso = (ms) => (ms === undefined ? undefined : new Date(ms).toISOString());

  // undefined のキーは JSON.stringify で落ちる
  return {
    id,
    categoryId: meta.category || undefined,
    level: meta.level,
    title: localized(meta.title, meta.title_en),
    body: splitBody(sections[0].lines),
    updates: updates.length > 0
      ? updates.map((u) => ({ at: iso(u.at), body: u.body, closes: u.closes }))
      : undefined,
    publishedAt: iso(published),
    startsAt: iso(starts),
    monitoringAt: iso(monitoringAt),
    endsAt: iso(ends),
    expiresAt: iso(expires),
    affects,
    impact: affects ? meta.impact || 'degraded' : undefined,
  };
}

/* ------------------------------------------------------------------ *
 * git の履歴
 * ------------------------------------------------------------------ */

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
}

let shallowChecked = false;
/** 浅いクローンでは、最古のコミットで全ファイル・全行が書かれたように見える */
function ensureFullHistory() {
  if (shallowChecked) return;
  if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') {
    throw new Error('時刻を省くには git の履歴が要る（actions/checkout に fetch-depth: 0 を付ける）');
  }
  shallowChecked = true;
}

/** ファイルを追加したコミットの時刻。未コミットなら null */
function firstCommitTime(relative) {
  ensureFullHistory();
  const out = git(['log', '--diff-filter=A', '--format=%cI', '--', relative]).trim();
  if (!out) return null;
  // 消して作り直したファイルは追加が複数回ある。いちばん新しい（先頭）を使う
  return Date.parse(out.split('\n')[0]);
}

/** 行番号 → その行を書いたコミットの時刻。未コミットの行は null */
function blameTimes(relative) {
  ensureFullHistory();
  let out;
  try {
    out = git(['blame', '--porcelain', '--', relative]);
  } catch {
    return () => null; // 未追跡のファイル
  }
  const shaOfLine = new Map();
  const timeOfSha = new Map();
  let current = null;
  for (const line of out.split('\n')) {
    const header = line.match(/^([0-9a-f]{40}) \d+ (\d+)/);
    if (header) {
      current = header[1];
      shaOfLine.set(Number(header[2]), current);
    } else if (current && line.startsWith('committer-time ')) {
      timeOfSha.set(current, Number(line.slice('committer-time '.length)) * 1000);
    }
  }
  return (lineNo) => {
    const sha = shaOfLine.get(lineNo);
    if (!sha || /^0+$/.test(sha)) return null;
    return timeOfSha.get(sha) ?? null;
  };
}

function main() {
  const config = JSON.parse(fs.readFileSync(SERVICES, 'utf-8'));
  const list = (dir) =>
    fs.existsSync(dir)
      ? fs.readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('_') && f !== 'README.md').sort()
      : [];
  // 手元の確認（scripts/preview.js）だけが、ダミーの置き場所をここに渡す。CI では使わない
  const previewDir = process.env.ANNOUNCEMENTS_PREVIEW_DIR;
  const files = [
    ...list(SOURCE_DIR).map((file) => ({ file, dir: SOURCE_DIR })),
    ...(previewDir ? list(previewDir).map((file) => ({ file, dir: previewDir })) : []),
  ];

  const now = Date.now();
  const errors = [];
  const announcements = [];
  const seen = new Set();
  for (const { file, dir } of files) {
    const id = file.slice(0, -'.md'.length);
    const relative = path.relative(ROOT, path.join(dir, file));
    const orNow = (ms, what) => {
      if (ms !== null) return ms;
      console.log(`  ${relative}: ${what}は未コミットなので、今の時刻にします（手元での確認用）`);
      return now;
    };
    let blame;
    try {
      checkId(id);
      if (seen.has(id)) throw new Error(`同じファイル名が 2 つある: ${id}`);
      seen.add(id);
      const item = parseAnnouncement(id, fs.readFileSync(path.join(dir, file), 'utf-8'), {
        config,
        defaultPublished: () => orNow(firstCommitTime(relative), 'ファイル'),
        lineTime: (lineNo) => {
          blame ??= blameTimes(relative);
          return orNow(blame(lineNo), `${lineNo} 行目`);
        },
      });
      // 期限切れも載せる。トップには出ないが、過去のお知らせとして残す
      announcements.push(item);
    } catch (e) {
      errors.push(`${relative}: ${e.message}`);
    }
  }

  if (errors.length > 0) {
    for (const e of errors) console.error(`::error::${e}`);
    process.exit(1);
  }

  announcements.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, JSON.stringify({ announcements }));

  const current = announcements.filter((a) => Date.parse(a.expiresAt) > now);
  console.log(`お知らせ: ${announcements.length} 件（うちトップに出る期間のもの ${current.length} 件）`);
  for (const a of current) {
    const extra = [a.updates && `続報 ${a.updates.length} 件`, a.affects && `${a.impact}: ${a.affects.join(', ')}`]
      .filter(Boolean)
      .join(' / ');
    console.log(`  ${a.id}  ${a.publishedAt} 〜 ${a.expiresAt}${extra ? `  (${extra})` : ''}`);
  }
}

if (require.main === module) main();

module.exports = { parseAnnouncement, parseTime, checkId };
