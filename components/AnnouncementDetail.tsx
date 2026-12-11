'use client';

import { SubPage } from './SubPage';
import { SectionHeading } from './SectionHeading';
import { AnnouncementCard } from './AnnouncementCard';
import { ARCHIVE_URL } from '@/lib/announcements';
import type { Announcement, Category } from '@/lib/types';

/** お知らせ 1 件のページ（/announcements/<id>.html）。障害の連絡で貼る URL */
export function AnnouncementDetail({
  item,
  categories,
}: {
  item: Announcement;
  categories: Category[];
}) {
  return (
    <SubPage>
      {({ lang, dict, now }) => (
        <section>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <SectionHeading>{dict.announcements}</SectionHeading>
            <a href={ARCHIVE_URL} className="text-xs text-accent hover:underline">
              {dict.archive}
            </a>
          </div>
          <AnnouncementCard item={item} categories={categories} now={now} lang={lang} dict={dict} />
        </section>
      )}
    </SubPage>
  );
}
