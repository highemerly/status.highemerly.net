// お知らせのファイル形式の検証（scripts/build-announcements.js）
//
//   node scripts/verify-announcements.js            # 全部表示
//   node scripts/verify-announcements.js --quiet    # 失敗だけ表示（npm run build の prebuild で使う）

const fs = require('node:fs');
const path = require('node:path');
const { parseAnnouncement, checkId } = require('./build-announcements');

// config/services.json の一部
const CONFIG = {
  categories: [{ id: 'handon-club' }, { id: 'hiyoko-club' }],
  services: [
    { id: 'handon-web', categoryId: 'handon-club' },
    { id: 'handon-media', categoryId: 'handon-club' },
    { id: 'hiyoko-web', categoryId: 'hiyoko-club' },
  ],
};
const CTX = { config: CONFIG };
let ok = true;
const QUIET = process.argv.includes('--quiet');

function check(name, actual, expected) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  if (!pass) ok = false;
  if (pass && QUIET) return;
  console.log(`${pass ? '✓' : '✗'} ${name}`);
  if (!pass) console.log(`    expected ${JSON.stringify(expected)}\n    actual   ${JSON.stringify(actual)}`);
}

function fails(name, source, pattern) {
  try {
    parseAnnouncement('x', source, CTX);
    ok = false;
    console.log(`✗ ${name}（失敗するはずが通った）`);
  } catch (e) {
    const pass = pattern.test(e.message);
    if (!pass) ok = false;
    if (pass && QUIET) return;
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
  CTX
);
check('id はファイル名', full.id, '2026-12-12-db');
check('日英の見出し', full.title, { ja: 'データベースのメンテナンス', en: 'Database maintenance' });
check('日英の本文', full.body, { ja: '日本語の本文\n2 行目', en: 'English body' });
check('タイムゾーン無しは日本時間', full.publishedAt, '2026-12-10T09:00:00.000Z');
check('starts', full.startsAt, '2026-12-11T17:00:00.000Z');
check('expires の既定は ends の 24 時間後', full.expiresAt, '2026-12-12T19:00:00.000Z');
check('カテゴリ', full.categoryId, 'handon-club');

// --- 2. 省略と既定値 -------------------------------------------------------
const minimal = parseAnnouncement('m', doc('title: 告知\nlevel: info\npublished: 2026-12-10'), CTX);
check('英語が無ければ文字列', minimal.title, '告知');
check('本文が無ければ持たない', minimal.body, undefined);
check('日付だけは 0 時（日本時間）', minimal.publishedAt, '2026-12-09T15:00:00.000Z');
check('ends が無ければ公開から 30 日', minimal.expiresAt, '2027-01-08T15:00:00.000Z');
check('期間が無ければ持たない', [minimal.startsAt, minimal.endsAt], [undefined, undefined]);

const quoted = parseAnnouncement(
  'q',
  doc('title: "障害 #2: 投稿の遅延"\nlevel: incident\npublished: 2026-12-10T09:00:00Z\nexpires: 2026-12-11T09:00:00+09:00'),
  CTX
);
check('引用符を外し、# や : を含む見出しを壊さない', quoted.title, '障害 #2: 投稿の遅延');
check('Z 付きはそのまま', quoted.publishedAt, '2026-12-10T09:00:00.000Z');
check(
  'T 区切り・秒付きでもタイムゾーンが無ければ日本時間',
  parseAnnouncement('t', doc('title: x\nlevel: info\npublished: 2026-12-10T18:00:30'), CTX).publishedAt,
  '2026-12-10T09:00:30.000Z'
);
check('expires の明示', quoted.expiresAt, '2026-12-11T00:00:00.000Z');

const crlf = parseAnnouncement('c', '---\r\ntitle: 告知\r\nlevel: info\r\npublished: 2026-12-10\r\n---\r\n本文\r\n', CTX);
check('CRLF でも読める', crlf.body, '本文');

// --- 2b. published の省略 ----------------------------------------------------
const committedAt = Date.parse('2026-12-10T23:40:00+09:00');
const noPublished = parseAnnouncement(
  'n',
  doc('title: メディアが表示されない\nlevel: incident'),
  { ...CTX, defaultPublished: () => committedAt }
);
check('published を省くと既定値（コミット時刻）', noPublished.publishedAt, '2026-12-10T14:40:00.000Z');
check('その 30 日後に消える', noPublished.expiresAt, '2027-01-09T14:40:00.000Z');
check('英語が無くても通る（日本語の文字列だけ）', [noPublished.title, noPublished.body], ['メディアが表示されない', undefined]);
check(
  '書いてあれば既定値は使わない',
  parseAnnouncement('p', doc('title: x\nlevel: info\npublished: 2026-12-11'), { ...CTX, defaultPublished: () => committedAt }).publishedAt,
  '2026-12-10T15:00:00.000Z'
);

check('incident は starts を省くと published から（「対応中」になる）', noPublished.startsAt, noPublished.publishedAt);

// --- 2c. 続報（スレッド）と復旧 -------------------------------------------------
// 行番号 → コミット時刻。--- の行だけ時刻を返す偽物
const blame = { 7: '2026-12-10T23:40:00+09:00', 10: '2026-12-10T23:55:00+09:00' };
const threadCtx = {
  ...CTX,
  defaultPublished: () => Date.parse('2026-12-10T23:15:00+09:00'),
  lineTime: (n) => {
    if (!blame[n]) throw new Error(`想定外の行番号 ${n}`);
    return Date.parse(blame[n]);
  },
};
const thread = parseAnnouncement(
  'th',
  [
    '---',                                   // 1
    'title: メディアが表示されない',          // 2
    'level: incident',                       // 3
    'affects: handon-media',                 // 4
    '---',                                   // 5
    '原因を調べています。',                  // 6
    '---',                                   // 7
    'ストレージの障害でした。',              // 8
    '',                                      // 9
    '--- 復旧',                              // 10
    '復旧しました。',                        // 11
    '<!-- en -->',                           // 12
    'Resolved.',                             // 13
  ].join('\n'),
  threadCtx
);
check('最初の投稿', thread.body, '原因を調べています。');
check('続報の時刻はその行のコミット時刻', thread.updates.map((u) => u.at), [
  '2026-12-10T14:40:00.000Z',
  '2026-12-10T14:55:00.000Z',
]);
check('続報の本文（日英）', thread.updates.map((u) => u.body), ['ストレージの障害でした。', { ja: '復旧しました。', en: 'Resolved.' }]);
check('--- 復旧 で期間が閉じる', [thread.updates[1].closes, thread.endsAt], [true, '2026-12-10T14:55:00.000Z']);
check('incident の starts は published', thread.startsAt, '2026-12-10T14:15:00.000Z');
check('復旧の 24 時間後に消える', thread.expiresAt, '2026-12-11T14:55:00.000Z');
check('affects と impact の既定', [thread.affects, thread.impact], [['handon-media'], 'degraded']);

const explicit = parseAnnouncement(
  'ex',
  doc(
    'title: DB メンテナンス\nlevel: maintenance\npublished: 2026-12-10 18:00\nstarts: 2026-12-12 02:00\nends: 2026-12-12 04:00\naffects: handon-club\nimpact: down',
    '作業します。\n--- 2026-12-12 02:00\n始めました。\n--- 2026-12-12 03:10 完了\n終わりました。'
  ),
  CTX
);
check('時刻を書いた続報（blame を使わない）', explicit.updates.map((u) => u.at), [
  '2026-12-11T17:00:00.000Z',
  '2026-12-11T18:10:00.000Z',
]);
check('完了の実績がヘッダの ends より優先', explicit.endsAt, '2026-12-11T18:10:00.000Z');
check('カテゴリはサービスに展開する', explicit.affects, ['handon-web', 'handon-media']);
check('impact: down', explicit.impact, 'down');

// --- 2d. 監視中（モニタリング中） ------------------------------------------------
const states = (body) =>
  parseAnnouncement('mo', doc('title: x\nlevel: incident\npublished: 2026-12-10 18:00\naffects: handon-web', body), CTX);
const monitoring = states('a\n--- 2026-12-10 19:00 監視中\nb');
check('--- 監視中 の時刻。期間は閉じない', [monitoring.monitoringAt, monitoring.endsAt], ['2026-12-10T10:00:00.000Z', undefined]);
check('監視中の続報は closes を持たない', monitoring.updates[0].closes, undefined);
check('--- 対応中 で監視中を取り消す', states('a\n--- 2026-12-10 19:00 監視中\nb\n--- 2026-12-10 20:00 対応中\nc').monitoringAt, undefined);
check('監視中のあと復旧で閉じる', states('a\n--- 2026-12-10 19:00 監視中\nb\n--- 2026-12-10 20:00 復旧\nc').endsAt, '2026-12-10T11:00:00.000Z');
check('監視中のあとの普通の続報では監視中のまま', states('a\n--- 2026-12-10 19:00 監視中\nb\n--- 2026-12-10 20:00\nc').monitoringAt, '2026-12-10T10:00:00.000Z');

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
fails('続報に時刻も履歴も無い', doc('title: x\nlevel: info\npublished: 2026-12-10', 'a\n---\nb'), /時刻が無い/);
fails('続報が published より前', doc('title: x\nlevel: info\npublished: 2026-12-10', 'a\n--- 2026-12-09 10:00\nb'), /published より前/);
fails('続報の本文が空', doc('title: x\nlevel: info\npublished: 2026-12-10', 'a\n--- 2026-12-10 10:00\n'), /本文が無い/);
fails('復旧が 2 回', doc('title: x\nlevel: incident\npublished: 2026-12-10', 'a\n--- 2026-12-10 10:00 復旧\nb\n--- 2026-12-10 11:00 復旧\nc'), /1 回だけ/);
fails('存在しないサービス', doc('title: x\nlevel: info\npublished: 2026-12-10\naffects: handon-wbe'), /affects/);
fails('impact の綴り違い', doc('title: x\nlevel: info\npublished: 2026-12-10\naffects: handon-web\nimpact: partial'), /impact/);
fails('affects 無しの impact', doc('title: x\nlevel: info\npublished: 2026-12-10\nimpact: down'), /affects と一緒/);
fails('存在しないカテゴリ', doc('title: x\nlevel: info\npublished: 2026-12-10\ncategory: handon'), /category/);

// --- 3b. ファイル名は URL になる -------------------------------------------------
const idError = (id) => {
  try {
    checkId(id);
    return null;
  } catch (e) {
    return e.message.includes('ファイル名') ? 'NG' : e.message;
  }
};
check('ファイル名: 日付とハイフン', idError('2026-12-10-media'), null);
check('ファイル名: 大文字は断る', idError('2026-12-10-Media'), 'NG');
check('ファイル名: 日本語は断る', idError('2026-12-10-障害'), 'NG');
check('ファイル名: 空白は断る', idError('2026-12-10 media'), 'NG');

// --- 4. 見本（_sample-*.md）が本物の services.json で通る ------------------------
// 見本は掲載されないので、ここで検証しないと形式が古くなっても気づけない。
// 時刻を省いた続報には、過去の日付を行番号から作って渡す
const realConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'services.json'), 'utf-8'));
const sampleBase = Date.parse('2026-01-15T21:00:00+09:00');
const sampleCtx = {
  config: realConfig,
  defaultPublished: () => sampleBase,
  lineTime: (n) => sampleBase + n * 5 * 60 * 1000,
};
function sample(name) {
  const file = path.join(__dirname, '..', 'announcements', `${name}.md`);
  try {
    return parseAnnouncement(name, fs.readFileSync(file, 'utf-8'), sampleCtx);
  } catch (e) {
    ok = false;
    console.log(`::error::announcements/${name}.md: ${e.message}`);
    return null;
  }
}

const incident = sample('_sample-incident');
if (incident) {
  check('見本（障害）: 続報 2 件・復旧で閉じる', [incident.updates?.length, Boolean(incident.endsAt)], [2, true]);
  check('見本（障害）: affects', [incident.affects, incident.impact], [['handon-media'], 'degraded']);
}
const maintenance = sample('_sample-maintenance');
if (maintenance) {
  check('見本（メンテ）: 完了の実績が ends になる', maintenance.endsAt, '2026-01-24T18:20:00.000Z');
  check('見本（メンテ）: カテゴリを展開して停止', [maintenance.affects?.length > 1, maintenance.impact], [true, 'down']);
}

console.log(ok ? `お知らせの形式の検証: すべて OK` : '\nお知らせの形式の検証: 失敗あり');
process.exit(ok ? 0 : 1);
