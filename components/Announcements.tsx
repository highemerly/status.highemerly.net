'use client';

import { SectionHeading } from './SectionHeading';
import { AnnouncementCard } from './AnnouncementCard';
import { ARCHIVE_URL } from '@/lib/announcements';
import type { Dict } from '@/lib/i18n';
import type { Announcement, Category, Lang } from '@/lib/types';

/** トップページのお知らせ欄。表示期間中のものが無くても、過去のお知らせへのリンクは出す */
export function Announcements({
  items,
  categories,
  now,
  lang,
  dict,
}: {
  /** 表示するものだけを渡す（lib/announcements.ts の visibleAnnouncements） */
  items: Announcement[];
  categories: Category[];
  now: number;
  lang: Lang;
  dict: Dict;
}) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <SectionHeading>{dict.announcements}</SectionHeading>
        <a href={ARCHIVE_URL} className="text-xs text-accent hover:underline">
          {dict.archive}
        </a>
      </div>

      {items.length > 0 && (
        <div className="space-y-2">
          {items.map((item) => (
            <AnnouncementCard
              key={item.id}
              item={item}
              categories={categories}
              now={now}
              lang={lang}
              dict={dict}
              latestOnly
            />
          ))}
        </div>
      )}
    </section>
  );
}
