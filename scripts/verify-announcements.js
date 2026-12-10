// お知らせのファイル形式の検証（scripts/build-announcements.js）
//
//   node scripts/verify-announcements.js

const fs = require('node:fs');
const path = require('node:path');
const { parseAnnouncement } = require('./build-announcements');

const CATEGORIES = ['handon-club', 'hiyoko-club'];
let ok = true;

function check(name, actual, expected) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  if (!pass) ok = false;
  console.log(`${pass ? '✓' : '✗'} ${name}`);
  if (!pass) console.log(`    expected ${JSON.stringify(expected)}\n    actual   ${JSON.stringify(actual)}`);
}

function fails(name, source, pattern) {
  try {
    parseAnnouncement('x', source, CATEGORIES);
    ok = false;
    console.log(`✗ ${name}（失敗するはずが通った）`);
  } catch (e) {
    const pass = pattern.test(e.message);
    if (!pass) ok = false;
    console.log(`${pass ? '✓' : '✗'} ${name}${pass ? '' : `: ${e.message}`}`);
  }
}

const doc = (header, body = '') => `---\n${header}\n---\n${body}`;

// --- 1. 基本形 -----------------------------------------------------------
const full = parseAnnouncement(
  '2026-12-12-db',
  doc(
    [
      '# コメント行は読み飛ばす',
      'title: データベースのメンテナンス',
      'title_en: Database maintenance',
      'level: maintenance',
      'published: 2026-12-10 18:00',
      'starts: 2026-12-12 02:00',
      'ends: 2026-12-12 04:00',
      'category: handon-club',
    ].join('\n'),
    '日本語の本文\n2 行目\n\n<!-- en -->\nEnglish body\n'
  ),
  CATEGORIES
);
check('id はファイル名', full.id, '2026-12-12-db');
check('日英の見出し', full.title, { ja: 'データベースのメンテナンス', en: 'Database maintenance' });
check('日英の本文', full.body, { ja: '日本語の本文\n2 行目', en: 'English body' });
check('タイムゾーン無しは日本時間', full.publishedAt, '2026-12-10T09:00:00.000Z');
check('starts', full.startsAt, '2026-12-11T17:00:00.000Z');
check('expires の既定は ends の 24 時間後', full.expiresAt, '2026-12-12T19:00:00.000Z');
check('カテゴリ', full.categoryId, 'handon-club');

// --- 2. 省略と既定値 -------------------------------------------------------
const minimal = parseAnnouncement('m', doc('title: 告知\nlevel: info\npublished: 2026-12-10'), CATEGORIES);
check('英語が無ければ文字列', minimal.title, '告知');
check('本文が無ければ持たない', minimal.body, undefined);
check('日付だけは 0 時（日本時間）', minimal.publishedAt, '2026-12-09T15:00:00.000Z');
check('ends が無ければ公開から 30 日', minimal.expiresAt, '2027-01-08T15:00:00.000Z');
check('期間が無ければ持たない', [minimal.startsAt, minimal.endsAt], [undefined, undefined]);

const quoted = parseAnnouncement(
  'q',
  doc('title: "障害 #2: 投稿の遅延"\nlevel: incident\npublished: 2026-12-10T09:00:00Z\nexpires: 2026-12-11T09:00:00+09:00'),
  CATEGORIES
);
check('引用符を外し、# や : を含む見出しを壊さない', quoted.title, '障害 #2: 投稿の遅延');
check('Z 付きはそのまま', quoted.publishedAt, '2026-12-10T09:00:00.000Z');
check(
  'T 区切り・秒付きでもタイムゾーンが無ければ日本時間',
  parseAnnouncement('t', doc('title: x\nlevel: info\npublished: 2026-12-10T18:00:30'), CATEGORIES).publishedAt,
  '2026-12-10T09:00:30.000Z'
);
check('expires の明示', quoted.expiresAt, '2026-12-11T00:00:00.000Z');

const crlf = parseAnnouncement('c', '---\r\ntitle: 告知\r\nlevel: info\r\npublished: 2026-12-10\r\n---\r\n本文\r\n', CATEGORIES);
check('CRLF でも読める', crlf.body, '本文');

// --- 2b. published の省略 ----------------------------------------------------
const committedAt = Date.parse('2026-12-10T23:40:00+09:00');
const noPublished = parseAnnouncement(
  'n',
  doc('title: メディアが表示されない\nlevel: incident'),
  CATEGORIES,
  () => committedAt
);
check('published を省くと既定値（コミット時刻）', noPublished.publishedAt, '2026-12-10T14:40:00.000Z');
check('その 30 日後に消える', noPublished.expiresAt, '2027-01-09T14:40:00.000Z');
check('英語が無くても通る（日本語の文字列だけ）', [noPublished.title, noPublished.body], ['メディアが表示されない', undefined]);
check(
  '書いてあれば既定値は使わない',
  parseAnnouncement('p', doc('title: x\nlevel: info\npublished: 2026-12-11'), CATEGORIES, () => committedAt).publishedAt,
  '2026-12-10T15:00:00.000Z'
);

// --- 3. 誤りはビルドを止める ------------------------------------------------
fails('ヘッダが無い', 'title: x', /ヘッダが無い/);
fails('既定値を渡さなければ published は必須', doc('title: x\nlevel: info'), /published が無い/);
fails('title が無い', doc('level: info\npublished: 2026-12-10'), /title/);
fails('level の綴り違い', doc('title: x\nlevel: maintenace\npublished: 2026-12-10'), /level/);
fails('知らないキー', doc('title: x\nlevel: info\npublished: 2026-12-10\nend: 2026-12-11'), /知らないキー: end/);
fails('キーの重複', doc('title: x\ntitle: y\nlevel: info\npublished: 2026-12-10'), /重複/);
fails('別の書き方でタイムゾーンが無い', doc('title: x\nlevel: info\npublished: 12/10 18:00'), /タイムゾーン/);
fails('読めない時刻', doc('title: x\nlevel: info\npublished: 2026-13-45 99:99'), /時刻として読めない/);
fails('ends が starts より前', doc('title: x\nlevel: info\npublished: 2026-12-10\nstarts: 2026-12-12 04:00\nends: 2026-12-12 02:00'), /ends/);
fails('expires が published 以前', doc('title: x\nlevel: info\npublished: 2026-12-10\nexpires: 2026-12-09'), /expires/);
fails('存在しないカテゴリ', doc('title: x\nlevel: info\npublished: 2026-12-10\ncategory: handon'), /category/);

// --- 4. 雛形がそのまま通る ------------------------------------------------
const templatePath = path.join(__dirname, '..', 'announcements', '_template.md');
const template = parseAnnouncement('_template', fs.readFileSync(templatePath, 'utf-8'), CATEGORIES, () => committedAt);
check('雛形を解析できる', template.level, 'maintenance');

console.log(ok ? '\nすべて OK' : '\n失敗あり');
process.exit(ok ? 0 : 1);
