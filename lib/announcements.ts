import type { Announcement, ServiceStatus, StatusPayload } from './types';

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

/**
 * お知らせのパーマリンク。ディレクトリ形式（/announcements/<id>/）にしないのは、
 * S3（REST エンドポイント）がサブディレクトリの index.html を返さないため。
 */
export function announcementUrl(id: string): string {
  return `/announcements/${id}.html`;
}

export const ARCHIVE_URL = '/announcements.html';

/** 公開済みのお知らせ（過去のお知らせ一覧用）。期限切れも含める */
export function publishedAnnouncements(items: Announcement[], now: number): Announcement[] {
  return items
    .filter((a) => Date.parse(a.publishedAt) <= now)
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export type AnnouncementPhase = 'scheduled' | 'ongoing' | 'monitoring' | 'ended';

/** 期間を持つお知らせの段階。期間が無ければ null */
export function announcementPhase(item: Announcement, now: number): AnnouncementPhase | null {
  if (!item.startsAt && !item.endsAt) return null;
  if (item.startsAt && now < Date.parse(item.startsAt)) return 'scheduled';
  if (item.endsAt && now >= Date.parse(item.endsAt)) return 'ended';
  if (item.monitoringAt && now >= Date.parse(item.monitoringAt)) return 'monitoring';
  return 'ongoing';
}

/** トップのお知らせのカードの id。サービスのカードからここへ移動する */
export function announcementAnchor(id: string): string {
  return `announcement-${id}`;
}

/**
 * サービス（カテゴリ）に関係する、いま対応中・実施中のお知らせ。
 * category がそのカテゴリか、affects がその中のコンポーネントを含むもの。
 * 予定のものは含めない（平常時もカードに出続けて、かえって目立たなくなる）
 */
export function ongoingFor(
  items: Announcement[],
  categoryId: string,
  serviceIds: string[],
  now: number
): Announcement[] {
  return items.filter(
    (a) =>
      announcementPhase(a, now) === 'ongoing' &&
      (a.categoryId === categoryId || (a.affects ?? []).some((id) => serviceIds.includes(id)))
  );
}

/** 最後に投稿された時刻（続報があればその最新） */
export function lastPostedAt(item: Announcement): string {
  return item.updates?.length ? item.updates[item.updates.length - 1].at : item.publishedAt;
}

/**
 * affects の上書きが効いているか。starts（無ければ published）から ends（無ければ expires）まで。
 * モニタリング中は直っているので、観測をそのまま出す
 */
export function overrideActive(item: Announcement, now: number): boolean {
  if (!item.affects?.length || announcementPhase(item, now) === 'monitoring') return false;
  const from = Date.parse(item.startsAt ?? item.publishedAt);
  const to = Date.parse(item.endsAt ?? item.expiresAt);
  return from <= now && now < to;
}

/** 悪さの順。不明は「正常」と同じ扱いにし、上書きがあればそちらを出す */
const SEVERITY: Record<ServiceStatus, number> = { up: 0, unknown: 0, degraded: 1, down: 2 };

/**
 * お知らせの affects で、現在の状態を上書きした payload を返す。
 * 観測のほうが悪ければ観測を残す。履歴（h）は観測値のまま触らない。
 */
export function applyOverrides(
  payload: StatusPayload,
  items: Announcement[],
  now: number
): StatusPayload {
  const active = items.filter((a) => overrideActive(a, now));
  if (active.length === 0) return payload;

  const services = { ...payload.services };
  for (const item of active) {
    const impact = item.impact ?? 'degraded';
    for (const id of item.affects ?? []) {
      const entry = services[id];
      if (!entry) continue;
      if (SEVERITY[impact] > SEVERITY[entry.status]) {
        services[id] = { ...entry, status: impact };
      }
    }
  }
  return { ...payload, services };
}
