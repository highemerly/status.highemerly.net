#!/usr/bin/env node
/**
 * announcements/*.md を読み、public/content/announcements.json を作る。
 * `npm run build` の prebuild で自動的に走り、Next の静的エクスポートで
 * out/content/announcements.json として S3 に載る。
 *
 *   node scripts/build-announcements.js
 *
 * 1 件 1 ファイル。ファイル名（拡張子を除く）が id になる。
 * `_` で始まるファイルと README.md は読まない（雛形と説明用）。
 *
 *   ---
 *   title: データベースのメンテナンス
 *   title_en: Database maintenance
 *   level: maintenance
 *   starts: 2026-12-12 02:00
 *   ends: 2026-12-12 04:00
 *   category: handon-club
 *   ---
 *   日本語の本文（Markdown は解釈せず、改行だけ活かして表示する）
 *
 *   <!-- en -->
 *   English body
 *
 * | キー | 必須 | 意味 |
 * |---|---|---|
 * | title | ○ | 見出し |
 * | title_en | | 英語の見出し |
 * | level | ○ | info / maintenance / incident |
 * | published | | この時刻から表示する（未来にすれば予約投稿）。省略するとファイルを最初にコミットした時刻 |
 * | starts / ends | | 作業・障害の期間。あれば「予定・実施中・終了」を出し分ける |
 * | expires | | 表示をやめる時刻 |
 * | category | | config/services.json のカテゴリ id |
 *
 * ヘッダの中で `#` から始まる行はコメントとして読み飛ばす（行末のコメントは書けない）。
 *
 * 時刻は `YYYY-MM-DD HH:MM`（`T` 区切りや秒付きも可）か `YYYY-MM-DD` なら日本時間として読む。
 * 他の書き方をするときはタイムゾーン（`Z` や `+09:00`）を必ず付ける。
 * Actions のランナーは UTC なので、暗黙の解釈に任せると 9 時間ずれる。
 *
 * published を省略したときは、そのファイルを追加したコミットの時刻を使う（git の履歴を読む）。
 * スマホから「今すぐ出す」ときに時刻を打たずに済むようにするため。
 * 浅いクローンでは追加のコミットが分からないので、Deploy は fetch-depth: 0 で取得する。
 * まだコミットしていないファイル（手元での確認）は、今の時刻を使う。
 *
 * expires を省略すると、ends があればその 24 時間後、無ければ公開から 30 日後になる。
 * 表示期間の判定はブラウザが行うので、期限切れを消すためのデプロイは要らない。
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
const KEYS = ['title', 'title_en', 'level', 'published', 'starts', 'ends', 'expires', 'category'];
const HOUR = 3600 * 1000;
const DEFAULT_AFTER_ENDS = 24 * HOUR;
const DEFAULT_AFTER_PUBLISHED = 30 * 24 * HOUR;
const EN_SEPARATOR = /^<!--\s*en\s*-->\s*$/m;

/** 時刻を ISO 8601（UTC）にする。タイムゾーンの無い書き方は日本時間とみなす */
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

/**
 * 1 ファイルぶんを解析する。categoryIds を渡すとカテゴリの存在も確かめる。
 * defaultPublished は published を省いたときに呼ぶ関数（ミリ秒を返す）。
 * 渡さなければ published は必須になる。
 * 戻り値は lib/types.ts の Announcement。
 */
function parseAnnouncement(id, source, categoryIds, defaultPublished) {
  const text = source.replace(/\r\n/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) throw new Error('先頭に --- で囲んだヘッダが無い');

  const meta = {};
  for (const line of match[1].split('\n')) {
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
  if (!meta.published && !defaultPublished) throw new Error('published が無い');
  if (meta.category && categoryIds && !categoryIds.includes(meta.category)) {
    throw new Error(`category が config/services.json に無い: ${meta.category}（あるのは ${categoryIds.join(', ')}）`);
  }

  const published = meta.published ? parseTime(meta.published, 'published') : defaultPublished();
  const starts = meta.starts ? parseTime(meta.starts, 'starts') : undefined;
  const ends = meta.ends ? parseTime(meta.ends, 'ends') : undefined;
  if (starts !== undefined && ends !== undefined && ends < starts) {
    throw new Error('ends が starts より前になっている');
  }
  const expires = meta.expires
    ? parseTime(meta.expires, 'expires')
    : ends !== undefined
      ? ends + DEFAULT_AFTER_ENDS
      : published + DEFAULT_AFTER_PUBLISHED;
  if (expires <= published) throw new Error('expires が published 以前になっている');

  const [jaBody, enBody = ''] = match[2].split(EN_SEPARATOR);
  const iso = (ms) => (ms === undefined ? undefined : new Date(ms).toISOString());

  // undefined のキーは JSON.stringify で落ちる
  return {
    id,
    categoryId: meta.category || undefined,
    level: meta.level,
    title: localized(meta.title, meta.title_en),
    body: localized(jaBody.trim(), enBody.trim()),
    publishedAt: iso(published),
    startsAt: iso(starts),
    endsAt: iso(ends),
    expiresAt: iso(expires),
  };
}

/** git が浅いクローンか。浅いと、最古のコミットで全ファイルが「追加された」ように見える */
function isShallowRepository() {
  return execFileSync('git', ['rev-parse', '--is-shallow-repository'], { cwd: ROOT, encoding: 'utf-8' }).trim() === 'true';
}

/** ファイルを追加したコミットの時刻。未コミットなら null */
function firstCommitTime(relative) {
  const out = execFileSync('git', ['log', '--diff-filter=A', '--format=%cI', '--', relative], {
    cwd: ROOT,
    encoding: 'utf-8',
  }).trim();
  if (!out) return null;
  // 消して作り直したファイルは追加が複数回ある。いちばん新しい（先頭）を使う
  return Date.parse(out.split('\n')[0]);
}

function main() {
  const categoryIds = JSON.parse(fs.readFileSync(SERVICES, 'utf-8')).categories.map((c) => c.id);
  const files = fs.existsSync(SOURCE_DIR)
    ? fs.readdirSync(SOURCE_DIR).filter((f) => f.endsWith('.md') && !f.startsWith('_') && f !== 'README.md')
    : [];

  const now = Date.now();
  const errors = [];
  const announcements = [];
  let shallowChecked = false;
  for (const file of files.sort()) {
    const id = file.slice(0, -'.md'.length);
    const relative = `announcements/${file}`;
    const defaultPublished = () => {
      if (!shallowChecked) {
        if (isShallowRepository()) {
          throw new Error('published を省くには git の履歴が要る（actions/checkout に fetch-depth: 0 を付ける）');
        }
        shallowChecked = true;
      }
      const committed = firstCommitTime(relative);
      if (committed !== null) return committed;
      console.log(`  ${relative} は未コミットなので、公開時刻を今にします（手元での確認用）`);
      return now;
    };
    try {
      const item = parseAnnouncement(id, fs.readFileSync(path.join(SOURCE_DIR, file), 'utf-8'), categoryIds, defaultPublished);
      // 期限切れは載せない（ファイルは残してよい。履歴として git にも残る）
      if (Date.parse(item.expiresAt) > now) announcements.push(item);
    } catch (e) {
      errors.push(`announcements/${file}: ${e.message}`);
    }
  }

  if (errors.length > 0) {
    for (const e of errors) console.error(`::error::${e}`);
    process.exit(1);
  }

  announcements.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, JSON.stringify({ announcements }));

  console.log(`お知らせ: ${files.length} ファイル中 ${announcements.length} 件を掲載対象にしました`);
  for (const a of announcements) {
    console.log(`  ${a.id}  ${a.publishedAt} 〜 ${a.expiresAt}`);
  }
}

if (require.main === module) main();

module.exports = { parseAnnouncement, parseTime };
