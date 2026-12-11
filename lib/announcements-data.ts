import fs from 'node:fs';
import path from 'node:path';
import type { Announcement, AnnouncementsPayload, Category, ServicesConfig } from './types';

/*
 * 過去のお知らせ・個別ページをビルド時に作るためのデータ。サーバー（ビルド）専用。
 *
 * トップページはブラウザで /content/announcements.json を取りに行くが、
 * こちらは同じファイルをビルド時に読んで HTML に埋め込む。個別ページの <title> と
 * OGP をお知らせごとに出すため（Mastodon などに URL を貼ったときのカード）。
 */

const ROOT = process.cwd();

/** prebuild（scripts/build-announcements.js）が作る。npm run dev では scripts/dev-data.js が作る */
export function loadAnnouncements(): Announcement[] {
  const file = path.join(ROOT, 'public/content/announcements.json');
  if (!fs.existsSync(file)) return [];
  const payload: AnnouncementsPayload = JSON.parse(fs.readFileSync(file, 'utf-8'));
  return payload.announcements ?? [];
}

export function loadCategories(): Category[] {
  const config: ServicesConfig = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'config/services.json'), 'utf-8')
  );
  return config.categories;
}
