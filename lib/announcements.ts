import type { Announcement } from './types';

/**
 * 表示するお知らせを選ぶ。
 *
 * 予約投稿と期限切れの判定はブラウザで行う。ビルド時に判定すると、
 * 公開や期限の時刻ちょうどにデプロイしない限り反映されないため。
 */
export function visibleAnnouncements(items: Announcement[], now: number): Announcement[] {
  return items
    .filter((a) => Date.parse(a.publishedAt) <= now && now < Date.parse(a.expiresAt))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export type AnnouncementPhase = 'scheduled' | 'ongoing' | 'ended';

/** 期間を持つお知らせの段階。期間が無ければ null */
export function announcementPhase(item: Announcement, now: number): AnnouncementPhase | null {
  if (!item.startsAt && !item.endsAt) return null;
  if (item.startsAt && now < Date.parse(item.startsAt)) return 'scheduled';
  if (item.endsAt && now >= Date.parse(item.endsAt)) return 'ended';
  return 'ongoing';
}
